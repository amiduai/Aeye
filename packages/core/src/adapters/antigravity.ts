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

function readFirstLine(filePath: string): string | null {
  try {
    const fd = fs.openSync(filePath, 'r');
    try {
      const buf = Buffer.alloc(16384);
      const bytes = fs.readSync(fd, buf, 0, buf.length, 0);
      if (bytes <= 0) return null;
      const chunk = buf.toString('utf8', 0, bytes);
      const nl = chunk.indexOf('\n');
      return nl === -1 ? chunk : chunk.slice(0, nl);
    } finally {
      fs.closeSync(fd);
    }
  } catch {
    return null;
  }
}

function parseAntigravityTitle(rawContent: string): string {
  const match = rawContent.match(/<USER_REQUEST>\s*([\s\S]*?)\s*<\/USER_REQUEST>/i);
  const inner = (match ? match[1] : rawContent).replace(/\s+/g, ' ').trim();
  if (!inner) return 'Antigravity 会话';
  return inner.length > 64 ? `${inner.slice(0, 64)}…` : inner;
}

export class AntigravityAdapter implements AgentAdapter {
  readonly id = 'antigravity' as const;
  readonly name = 'Antigravity';
  readonly cliName = 'agy';

  private get brainRoot(): string {
    return path.join(os.homedir(), '.gemini', 'antigravity', 'brain');
  }

  async detect(): Promise<AgentInfo> {
    const binaryPath = findBinary(['agy']);
    const sessions = binaryPath ? await this.listSessions(20) : [];
    return {
      id: this.id,
      name: this.name,
      cliName: this.cliName,
      available: Boolean(binaryPath),
      binaryPath,
      sessionCount: sessions.length,
      reason: binaryPath ? undefined : '未在本机找到 agy 命令',
    };
  }

  async listSessions(limit = 20): Promise<AgentSession[]> {
    if (!fs.existsSync(this.brainRoot)) return [];

    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(this.brainRoot, { withFileTypes: true });
    } catch {
      return [];
    }

    const candidates: Array<{ id: string; transcriptPath: string; mtimeMs: number }> = [];
    for (const entry of entries) {
      if (!entry.isDirectory()) continue;
      // UUID-like conversation folders only (skip tempmediaStorage etc.)
      if (!/^[0-9a-f-]{16,}$/i.test(entry.name)) continue;
      const transcriptPath = path.join(
        this.brainRoot,
        entry.name,
        '.system_generated',
        'logs',
        'transcript.jsonl'
      );
      try {
        const stat = fs.statSync(transcriptPath);
        if (stat.isFile()) {
          candidates.push({ id: entry.name, transcriptPath, mtimeMs: stat.mtimeMs });
        }
      } catch {
        // skip folders without transcript
      }
    }

    candidates.sort((a, b) => b.mtimeMs - a.mtimeMs);
    const sessions: AgentSession[] = [];

    for (const item of candidates.slice(0, limit)) {
      let title = `会话 ${item.id.slice(0, 8)}`;
      const firstLine = readFirstLine(item.transcriptPath);
      if (firstLine) {
        try {
          const parsed = JSON.parse(firstLine) as { content?: string };
          if (typeof parsed.content === 'string') {
            title = parseAntigravityTitle(parsed.content);
          }
        } catch {
          // keep fallback title
        }
      }

      sessions.push({
        id: item.id,
        agentId: this.id,
        title,
        updatedAt: Math.floor(item.mtimeMs),
      });
    }

    return sessions;
  }

  async inject(params: InjectParams): Promise<InjectResult> {
    const bin = findBinary(['agy']);
    if (!bin) {
      throw new Error('本机未安装或未找到 agy CLI');
    }

    const fullPrompt = buildImagePrompt(params.imagePaths, params.prompt);
    const args: string[] = [
      '--output-format=stream-json',
      `--add-dir=${params.inboxDir}`,
    ];

    if (params.sessionId && params.sessionId !== 'new') {
      args.push(`--conversation=${params.sessionId}`);
    }

    args.push(`--print=${fullPrompt}`);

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
            finalText: resultText || 'Antigravity 已执行完成。',
          });
        } else {
          reject(
            new Error(
              stderrBuf.trim() || resultText || `agy 进程异常退出（code=${code ?? 'unknown'}）`
            )
          );
        }
      });
    });
  }
}
