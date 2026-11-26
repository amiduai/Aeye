import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { AgentInfo, AgentSession } from '@aeye/protocol';
import {
  buildImagePrompt,
  buildSpawnEnv,
  extractTextFromJsonLine,
  findBinary,
  type AgentAdapter,
  type InjectParams,
  type InjectResult,
} from './types.js';

function collectRecentCodexJsonlFiles(rootDir: string, maxFiles: number): string[] {
  if (!fs.existsSync(rootDir)) return [];
  const results: Array<{ file: string; mtimeMs: number }> = [];

  const listDirsDesc = (dir: string): string[] => {
    try {
      return fs
        .readdirSync(dir, { withFileTypes: true })
        .filter((d) => d.isDirectory())
        .map((d) => d.name)
        .sort()
        .reverse();
    } catch {
      return [];
    }
  };

  for (const year of listDirsDesc(rootDir)) {
    const yearDir = path.join(rootDir, year);
    for (const month of listDirsDesc(yearDir)) {
      const monthDir = path.join(yearDir, month);
      for (const day of listDirsDesc(monthDir)) {
        const dayDir = path.join(monthDir, day);
        try {
          const files = fs.readdirSync(dayDir).filter((f) => f.endsWith('.jsonl'));
          for (const f of files) {
            const full = path.join(dayDir, f);
            const st = fs.statSync(full);
            results.push({ file: full, mtimeMs: st.mtimeMs });
          }
        } catch {
          // ignore unreadable dir
        }
        if (results.length >= maxFiles * 2) break;
      }
      if (results.length >= maxFiles * 2) break;
    }
    if (results.length >= maxFiles * 2) break;
  }

  return results
    .sort((a, b) => b.mtimeMs - a.mtimeMs)
    .slice(0, maxFiles)
    .map((r) => r.file);
}

function parseCodexSessionHeader(filePath: string): AgentSession | null {
  try {
    const stat = fs.statSync(filePath);
    const fd = fs.openSync(filePath, 'r');
    let chunk = '';
    try {
      const buf = Buffer.alloc(65536);
      const bytes = fs.readSync(fd, buf, 0, buf.length, 0);
      if (bytes <= 0) return null;
      chunk = buf.toString('utf8', 0, bytes);
    } finally {
      fs.closeSync(fd);
    }

    const lines = chunk.split('\n').filter((l) => l.trim().length > 0);
    if (!lines.length) return null;

    let id = '';
    let cwd: string | undefined;
    let title = '';

    for (const line of lines.slice(0, 40)) {
      let obj: Record<string, unknown>;
      try {
        obj = JSON.parse(line) as Record<string, unknown>;
      } catch {
        continue;
      }

      if (obj.type === 'session_meta' && obj.payload && typeof obj.payload === 'object') {
        const p = obj.payload as Record<string, unknown>;
        if (typeof p.id === 'string') id = p.id;
        if (typeof p.cwd === 'string') cwd = p.cwd;
      }

      if (!title && obj.type === 'event_msg' && obj.payload && typeof obj.payload === 'object') {
        const p = obj.payload as Record<string, unknown>;
        if (p.type === 'user_message' && typeof p.message === 'string') {
          const clean = p.message.replace(/\s+/g, ' ').trim();
          if (clean && !clean.startsWith('<')) {
            title = clean;
          }
        }
      }

      if (!title && obj.type === 'response_item' && obj.payload && typeof obj.payload === 'object') {
        const p = obj.payload as Record<string, unknown>;
        if (p.type === 'message' && p.role === 'user' && Array.isArray(p.content)) {
          for (const block of p.content) {
            if (block && typeof block === 'object') {
              const b = block as Record<string, unknown>;
              const txt = typeof b.text === 'string' ? b.text.replace(/\s+/g, ' ').trim() : '';
              if (
                txt &&
                !txt.startsWith('<environment_context') &&
                !txt.startsWith('<permissions') &&
                !txt.startsWith('# AGENTS.md')
              ) {
                title = txt;
                break;
              }
            }
          }
        }
      }

      if (id && title) break;
    }

    if (!id) return null;
    if (!title) {
      title = cwd ? `Codex · ${path.basename(cwd)}` : `Codex ${id.slice(0, 8)}`;
    } else if (title.length > 64) {
      title = `${title.slice(0, 64)}…`;
    }

    return {
      id,
      agentId: 'codex',
      title,
      cwd,
      updatedAt: Math.floor(stat.mtimeMs),
    };
  } catch {
    return null;
  }
}

export class CodexAdapter implements AgentAdapter {
  readonly id = 'codex' as const;
  readonly name = 'Codex';
  readonly cliName = 'codex';

  private get sessionsRoot(): string {
    return path.join(os.homedir(), '.codex', 'sessions');
  }

  async detect(): Promise<AgentInfo> {
    const binaryPath = findBinary(['codex']);
    const sessions = binaryPath ? await this.listSessions(20) : [];
    return {
      id: this.id,
      name: this.name,
      cliName: this.cliName,
      available: Boolean(binaryPath),
      binaryPath,
      sessionCount: sessions.length,
      reason: binaryPath ? undefined : '未在本机找到 codex 命令',
    };
  }

  async listSessions(limit = 20): Promise<AgentSession[]> {
    const files = collectRecentCodexJsonlFiles(this.sessionsRoot, limit);
    const sessions: AgentSession[] = [];
    const seen = new Set<string>();

    for (const file of files) {
      const parsed = parseCodexSessionHeader(file);
      if (parsed && !seen.has(parsed.id)) {
        seen.add(parsed.id);
        sessions.push(parsed);
      }
      if (sessions.length >= limit) break;
    }

    return sessions;
  }

  async inject(params: InjectParams): Promise<InjectResult> {
    const bin = findBinary(['codex']);
    if (!bin) {
      throw new Error('本机未安装或未找到 codex CLI');
    }

    const isNew = !params.sessionId || params.sessionId === 'new';
    const args: string[] = ['exec'];
    if (!isNew) {
      args.push('resume');
    }

    args.push('--json', '--skip-git-repo-check');
    for (const imgPath of params.imagePaths) {
      args.push('-i', imgPath);
    }

    if (!isNew) {
      args.push(params.sessionId);
    }

    const fullPrompt = buildImagePrompt(params.imagePaths, params.prompt);
    args.push(fullPrompt);

    return await new Promise<InjectResult>((resolve, reject) => {
      const child = spawn(bin, args, {
        cwd: params.cwd && fs.existsSync(params.cwd) ? params.cwd : params.inboxDir,
        env: buildSpawnEnv(),
        stdio: ['ignore', 'pipe', 'pipe'],
      });

      let stdoutBuf = '';
      let stderrBuf = '';
      let accumulated = '';
      let finalText = '';
      let resolvedSessionId = params.sessionId;

      const handleLine = (line: string) => {
        const extracted = extractTextFromJsonLine(line);
        if (extracted.sessionId) resolvedSessionId = extracted.sessionId;
        if (extracted.text) {
          if (extracted.isFinal) {
            finalText = extracted.text;
          } else {
            accumulated += extracted.text;
          }
          params.onDelta(extracted.text);
        }
      };

      child.stdout.on('data', (chunk: Buffer) => {
        stdoutBuf += chunk.toString('utf8');
        let idx: number;
        while ((idx = stdoutBuf.indexOf('\n')) !== -1) {
          const line = stdoutBuf.slice(0, idx);
          stdoutBuf = stdoutBuf.slice(idx + 1);
          handleLine(line);
        }
      });

      child.stderr.on('data', (chunk: Buffer) => {
        stderrBuf += chunk.toString('utf8');
      });

      child.on('error', (err) => reject(err));
      child.on('close', (code) => {
        if (stdoutBuf.trim()) handleLine(stdoutBuf);
        const resultText = (finalText || accumulated).trim();
        if (code === 0) {
          resolve({
            sessionId: resolvedSessionId,
            finalText: resultText || 'Codex 已执行完成。',
          });
        } else {
          reject(
            new Error(
              stderrBuf.trim() || resultText || `codex 进程异常退出（code=${code ?? 'unknown'}）`
            )
          );
        }
      });
    });
  }
}
