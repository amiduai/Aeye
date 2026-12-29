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
      projectName: cwd ? path.basename(cwd) || cwd : undefined,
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

  private findClaudeSessionFile(sessionId: string): string | null {
    if (!sessionId || sessionId === 'new' || !/^[0-9a-zA-Z_-]{8,}$/.test(sessionId)) {
      return null;
    }
    if (!fs.existsSync(this.projectsRoot)) return null;
    try {
      for (const dir of fs.readdirSync(this.projectsRoot, { withFileTypes: true })) {
        if (!dir.isDirectory()) continue;
        const candidate = path.join(this.projectsRoot, dir.name, `${sessionId}.jsonl`);
        if (fs.existsSync(candidate)) return candidate;
      }
    } catch {
      return null;
    }
    return null;
  }

  async getSessionMessages(sessionId: string, limit = 60): Promise<AgentSessionMessage[]> {
    const filePath = this.findClaudeSessionFile(sessionId);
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

      if (obj.isMeta === true) continue;
      const msg = obj.message as Record<string, unknown> | undefined;
      if (!msg || typeof msg !== 'object') continue;

      const createdAt =
        typeof obj.timestamp === 'string' ? Date.parse(obj.timestamp) || undefined : undefined;
      const msgId = typeof obj.uuid === 'string' ? obj.uuid : `cl_${messages.length}`;

      if (obj.type === 'user') {
        const text = cleanClaudeTitle(extractUserText(msg.content));
        if (text) {
          messages.push({ id: msgId, role: 'user', text, createdAt });
        }
      } else if (obj.type === 'assistant') {
        const text = extractUserText(msg.content).trim();
        if (text) {
          const prev = messages[messages.length - 1];
          if (prev && prev.role === 'assistant') {
            prev.text = `${prev.text}\n\n${text}`;
          } else {
            messages.push({ id: msgId, role: 'assistant', text, createdAt });
          }
        }
      }
    }

    const safeLimit = Math.min(Math.max(Math.floor(limit), 1), 200);
    return messages.slice(-safeLimit);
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
    const cwd = params.cwd && fs.existsSync(params.cwd) ? params.cwd : params.inboxDir;

    return await runAgentCliStream({
      agentId: this.id,
      bin,
      args,
      cwd,
      sessionId: params.sessionId,
      fallbackResultText: 'Claude 已执行完成。',
      exitLabel: 'claude',
      onDelta: params.onDelta,
      signal: params.signal,
    });
  }
}
