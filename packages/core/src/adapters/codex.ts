import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { AgentInfo, AgentSession, AgentSessionMessage } from '@aeye/protocol';
import {
  buildImagePrompt,
  findBinary,
  runAgentCliStream,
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
      projectName: cwd ? path.basename(cwd) || cwd : undefined,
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

  private findCodexSessionFile(sessionId: string): string | null {
    if (!sessionId || sessionId === 'new' || !/^[0-9a-zA-Z_-]{8,}$/.test(sessionId)) {
      return null;
    }
    const recent = collectRecentCodexJsonlFiles(this.sessionsRoot, 80);
    for (const f of recent) {
      if (path.basename(f).includes(sessionId)) return f;
    }
    for (const f of recent) {
      const parsed = parseCodexSessionHeader(f);
      if (parsed?.id === sessionId) return f;
    }
    return null;
  }

  async getSessionMessages(sessionId: string, limit = 60): Promise<AgentSessionMessage[]> {
    const filePath = this.findCodexSessionFile(sessionId);
    if (!filePath) return [];

    let raw: string;
    try {
      raw = fs.readFileSync(filePath, 'utf8');
    } catch {
      return [];
    }

    const messages: AgentSessionMessage[] = [];
    for (const line of raw.split('\n')) {
      if (!line.trim()) continue;
      let obj: Record<string, unknown>;
      try {
        obj = JSON.parse(line) as Record<string, unknown>;
      } catch {
        continue;
      }

      const payload =
        obj.payload && typeof obj.payload === 'object'
          ? (obj.payload as Record<string, unknown>)
          : null;
      if (!payload) continue;

      const createdAt =
        typeof obj.timestamp === 'string' ? Date.parse(obj.timestamp) || undefined : undefined;

      if (
        obj.type === 'response_item' &&
        payload.type === 'message' &&
        (payload.role === 'user' || payload.role === 'assistant') &&
        Array.isArray(payload.content)
      ) {
        const parts: string[] = [];
        for (const block of payload.content) {
          if (!block || typeof block !== 'object') continue;
          const b = block as Record<string, unknown>;
          const txt = typeof b.text === 'string' ? b.text.trim() : '';
          if (!txt) continue;
          if (
            payload.role === 'user' &&
            (txt.startsWith('<environment_context') ||
              txt.startsWith('<permissions') ||
              txt.startsWith('# AGENTS.md') ||
              txt.startsWith('<turn_aborted>'))
          ) {
            continue;
          }
          if (
            payload.role === 'assistant' &&
            (txt.startsWith('[external_agent_tool_call') ||
              txt.startsWith('[external_agent_tool_result]'))
          ) {
            continue;
          }
          parts.push(txt);
        }
        const combined = parts.join('\n').trim();
        if (combined) {
          messages.push({
            id: `cx_${messages.length}`,
            role: payload.role,
            text: combined,
            createdAt,
          });
        }
      } else if (
        obj.type === 'event_msg' &&
        payload.type === 'agent_message' &&
        typeof payload.message === 'string' &&
        payload.message.trim()
      ) {
        const text = payload.message.trim();
        const prev = messages[messages.length - 1];
        if (!prev || prev.role !== 'assistant' || prev.text !== text) {
          messages.push({
            id: `cx_${messages.length}`,
            role: 'assistant',
            text,
            createdAt,
          });
        }
      }
    }

    const safeLimit = Math.min(Math.max(Math.floor(limit), 1), 200);
    return messages.slice(-safeLimit);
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
    const cwd = params.cwd && fs.existsSync(params.cwd) ? params.cwd : params.inboxDir;

    return await runAgentCliStream({
      agentId: this.id,
      bin,
      args,
      cwd,
      sessionId: params.sessionId,
      fallbackResultText: 'Codex 已执行完成。',
      exitLabel: 'codex',
      onDelta: params.onDelta,
      signal: params.signal,
    });
  }
}
