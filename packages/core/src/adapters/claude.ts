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

function extractUserText(content: unknown): string {
  if (typeof content === 'string') {
    return content;
  }
  if (Array.isArray(content)) {
    const parts: string[] = [];
    for (const item of content) {
      if (item && typeof item === 'object') {
        const obj = item as Record<string, unknown>;
        if (obj.type === 'text' && typeof obj.text === 'string') {
          parts.push(obj.text);
        }
      }
    }
    return parts.join(' ');
  }
  return '';
}

function cleanClaudeTitle(raw: string): string {
  const cleaned = raw
    .replace(/<[^>]+>[\s\S]*?<\/[^>]+>/g, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) return '';
  return cleaned.length > 64 ? `${cleaned.slice(0, 64)}…` : cleaned;
}

function collectRecentClaudeJsonlFiles(projectsRoot: string, maxFiles: number): string[] {
  if (!fs.existsSync(projectsRoot)) return [];
  const candidates: Array<{ file: string; mtimeMs: number }> = [];

  let projectDirs: fs.Dirent[];
  try {
    projectDirs = fs.readdirSync(projectsRoot, { withFileTypes: true });
  } catch {
    return [];
  }

  for (const dir of projectDirs) {
    if (!dir.isDirectory()) continue;
    const dirPath = path.join(projectsRoot, dir.name);
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(dirPath, { withFileTypes: true });
    } catch {
      continue;
    }

    for (const entry of entries) {
      if (!entry.isFile() || !entry.name.endsWith('.jsonl')) continue;
      if (entry.name.startsWith('agent-')) continue;
      const fullPath = path.join(dirPath, entry.name);
      try {
        const stat = fs.statSync(fullPath);
        if (stat.size > 0) {
          candidates.push({ file: fullPath, mtimeMs: stat.mtimeMs });
        }
      } catch {
        // skip unreadable file
      }
    }
  }

  return candidates
    .sort((a, b) => b.mtimeMs - a.mtimeMs)
    .slice(0, maxFiles * 2)
    .map((c) => c.file);
}

function parseClaudeSessionFile(filePath: string): AgentSession | null {
  try {
    const stat = fs.statSync(filePath);
    const id = path.basename(filePath, '.jsonl');
    if (!id) return null;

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
    let cwd: string | undefined;
    let customTitle = '';
    let summaryTitle = '';
    let userTitle = '';

    for (const line of lines.slice(0, 60)) {
      let obj: Record<string, unknown>;
      try {
        obj = JSON.parse(line) as Record<string, unknown>;
      } catch {
        continue;
      }

      if (!cwd && typeof obj.cwd === 'string' && obj.cwd.trim()) {
        cwd = obj.cwd.trim();
      }

      if (obj.type === 'custom-title' && typeof obj.customTitle === 'string') {
        const t = cleanClaudeTitle(obj.customTitle);
        if (t) customTitle = t;
      } else if (obj.type === 'summary' && typeof obj.summary === 'string') {
        const t = cleanClaudeTitle(obj.summary);
        if (t) summaryTitle = t;
      } else if (!userTitle && obj.type === 'user' && obj.message && typeof obj.message === 'object') {
        const msg = obj.message as Record<string, unknown>;
        const raw = extractUserText(msg.content);
        const t = cleanClaudeTitle(raw);
        if (t) userTitle = t;
      }
    }

    const title = customTitle || summaryTitle || userTitle || `Claude 会话 ${id.slice(0, 8)}`;

    return {
      id,
      agentId: 'claude',
      title,
      cwd,
      updatedAt: Math.floor(stat.mtimeMs),
    };
  } catch {
    return null;
  }
}

export class ClaudeAdapter implements AgentAdapter {
  readonly id = 'claude' as const;
  readonly name = 'Claude';
  readonly cliName = 'claude';

  private get projectsRoot(): string {
    return path.join(os.homedir(), '.claude', 'projects');
  }

  private hasDesktopApp(): boolean {
    if (process.platform === 'darwin') {
      return fs.existsSync('/Applications/Claude.app');
    }
    return false;
  }

  async detect(): Promise<AgentInfo> {
    const binaryPath = findBinary(['claude']);
    const hasApp = this.hasDesktopApp();
    const available = Boolean(binaryPath) || hasApp;
    const sessions = available ? await this.listSessions(20) : [];
    return {
      id: this.id,
      name: this.name,
      cliName: this.cliName,
      available,
      binaryPath,
      sessionCount: sessions.length,
      reason: available ? undefined : '未在本机找到 claude 命令或 Claude 客户端',
    };
  }

  async listSessions(limit = 20): Promise<AgentSession[]> {
    const files = collectRecentClaudeJsonlFiles(this.projectsRoot, limit);
    const sessions: AgentSession[] = [];
    const seen = new Set<string>();

    for (const file of files) {
      const parsed = parseClaudeSessionFile(file);
      if (parsed && !seen.has(parsed.id)) {
        seen.add(parsed.id);
        sessions.push(parsed);
        if (sessions.length >= limit) break;
      }
    }

    return sessions;
  }

  async inject(params: InjectParams): Promise<InjectResult> {
    const bin = findBinary(['claude']);
    if (!bin) {
      throw new Error('本机未安装或未找到 claude CLI');
    }

    const fullPrompt = buildImagePrompt(params.imagePaths, params.prompt);
    const args: string[] = [
      '--print',
      '--output-format',
      'stream-json',
      '--verbose',
      '--add-dir',
      params.inboxDir,
    ];

    if (params.sessionId && params.sessionId !== 'new') {
      args.push('--resume', params.sessionId);
    }

    args.push('--', fullPrompt);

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
            finalText: resultText || 'Claude 已执行完成。',
          });
        } else {
          reject(
            new Error(
              stderrBuf.trim() || resultText || `claude 进程异常退出（code=${code ?? 'unknown'}）`
            )
          );
        }
      });
    });
  }
}
