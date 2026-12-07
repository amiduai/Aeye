import { execFile } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import type { AgentInfo, AgentSession, AgentSessionMessage } from '@aeye/protocol';

const execFileAsync = promisify(execFile);
import {
  buildImagePrompt,
  buildSpawnEnv,
  findBinary,
  runAgentCliStream,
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

function parseAntigravityUserText(rawContent: string): string {
  const match = rawContent.match(/<USER_REQUEST>\s*([\s\S]*?)\s*<\/USER_REQUEST>/i);
  const body = match ? match[1] : rawContent;
  return body
    .replace(/<ADDITIONAL_METADATA>[\s\S]*?<\/ADDITIONAL_METADATA>/gi, '')
    .replace(/<USER_SETTINGS_CHANGE>[\s\S]*?<\/USER_SETTINGS_CHANGE>/gi, '')
    .trim();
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
    const candidatesMap = new Map<string, AgentSession>();

    if (fs.existsSync(this.brainRoot)) {
      let entries: fs.Dirent[] = [];
      try {
        entries = fs.readdirSync(this.brainRoot, { withFileTypes: true });
      } catch {
        entries = [];
      }

      const brainItems: Array<{ id: string; transcriptPath: string; mtimeMs: number }> = [];
      for (const entry of entries) {
        if (!entry.isDirectory()) continue;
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
            brainItems.push({ id: entry.name, transcriptPath, mtimeMs: stat.mtimeMs });
          }
        } catch {
          // skip folders without transcript
        }
      }

      brainItems.sort((a, b) => b.mtimeMs - a.mtimeMs);
      for (const item of brainItems.slice(0, limit)) {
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

        candidatesMap.set(item.id, {
          id: item.id,
          agentId: this.id,
          title,
          updatedAt: Math.floor(item.mtimeMs),
        });
      }
    }

    // Also include CLI-owned conversations from `agy conversations list`
    const bin = findBinary(['agy']);
    if (bin) {
      try {
        const { stdout } = await execFileAsync(
          bin,
          ['conversations', 'list', '--limit', String(limit), '--sort', 'age'],
          { env: buildSpawnEnv(), timeout: 4000 }
        );
        for (const line of stdout.split('\n')) {
          const match = line.match(
            /^([0-9a-f-]{16,})\s+\S+\s+\S+\s+(\d{4}-\d{2}-\d{2}\s+\d{2}:\d{2})\s+\S+\s+(.+)$/i
          );
          if (!match) continue;
          const id = match[1];
          const ts = Date.parse(match[2].replace(' ', 'T')) || Date.now();
          const title = match[3].trim();
          if (!candidatesMap.has(id) && title && title !== '(untitled)') {
            candidatesMap.set(id, {
              id,
              agentId: this.id,
              title: title.length > 64 ? `${title.slice(0, 64)}…` : title,
              updatedAt: ts,
            });
          }
        }
      } catch {
        // ignore CLI listing failure
      }
    }

    return Array.from(candidatesMap.values())
      .sort((a, b) => b.updatedAt - a.updatedAt)
      .slice(0, limit);
  }

  async getSessionMessages(sessionId: string, limit = 60): Promise<AgentSessionMessage[]> {
    if (!sessionId || sessionId === 'new' || !/^[0-9a-zA-Z_-]{8,}$/.test(sessionId)) {
      return [];
    }

    const logsDir = path.join(this.brainRoot, sessionId, '.system_generated', 'logs');
    const fullPath = path.join(logsDir, 'transcript_full.jsonl');
    const compactPath = path.join(logsDir, 'transcript.jsonl');
    const targetPath = fs.existsSync(fullPath) ? fullPath : compactPath;
    if (!fs.existsSync(targetPath)) return [];

    let raw: string;
    try {
      raw = fs.readFileSync(targetPath, 'utf8');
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

      const stepIdx = typeof obj.step_index === 'number' ? obj.step_index : messages.length;
      const createdAt =
        typeof obj.created_at === 'string' ? Date.parse(obj.created_at) || undefined : undefined;

      if (obj.type === 'USER_INPUT') {
        const rawText = typeof obj.content === 'string' ? parseAntigravityUserText(obj.content) : '';
        const mediaList = Array.isArray(obj.media)
          ? obj.media
              .map((m) => {
                if (typeof m === 'string') return path.basename(m);
                if (m && typeof m === 'object') {
                  const rec = m as Record<string, unknown>;
                  const p = rec.path || rec.uri || rec.filePath || rec.name;
                  return typeof p === 'string' ? path.basename(p) : '';
                }
                return '';
              })
              .filter(Boolean)
          : [];
        if (rawText || mediaList.length) {
          messages.push({
            id: `ag_${stepIdx}`,
            role: 'user',
            text: rawText || '[图片/媒体]',
            attachments: mediaList.length ? mediaList : undefined,
            createdAt,
          });
        }
      } else if (
        obj.type === 'PLANNER_RESPONSE' &&
        typeof obj.content === 'string' &&
        obj.content.trim()
      ) {
        messages.push({
          id: `ag_${stepIdx}`,
          role: 'assistant',
          text: obj.content.trim(),
          createdAt,
        });
      }
    }

    const safeLimit = Math.min(Math.max(Math.floor(limit), 1), 200);
    return messages.slice(-safeLimit);
  }

  private async runCliTurn(
    bin: string,
    params: InjectParams,
    sessionId: string,
    promptText: string
  ): Promise<InjectResult> {
    const args: string[] = [
      '--output-format=stream-json',
      '--dangerously-skip-permissions',
      '--print-timeout=90s',
      `--add-dir=${params.inboxDir}`,
    ];

    if (sessionId && sessionId !== 'new') {
      args.push(`--conversation=${sessionId}`);
    }

    args.push(`--print=${promptText}`);
    const cwd = params.cwd && fs.existsSync(params.cwd) ? params.cwd : params.inboxDir;

    try {
      return await runAgentCliStream({
        agentId: this.id,
        bin,
        args,
        cwd,
        sessionId,
        fallbackResultText: 'Antigravity 已执行完成。',
        exitLabel: 'agy',
        onDelta: params.onDelta,
        signal: params.signal,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (/print timeout|DEADLINE_EXCEEDED/i.test(msg)) {
        throw new Error(
          'agy CLI 响应超时（多为本地 MCP 服务连接阻塞，可在终端运行 agy mcp list 禁用失效的 MCP 后重试）'
        );
      }
      throw err;
    }
  }

  async inject(params: InjectParams): Promise<InjectResult> {
    const bin = findBinary(['agy']);
    if (!bin) {
      throw new Error('本机未安装或未找到 agy CLI');
    }

    const fullPrompt = buildImagePrompt(params.imagePaths, params.prompt);

    try {
      return await this.runCliTurn(bin, params, params.sessionId, fullPrompt);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      const isTrajectoryMissing =
        params.sessionId &&
        params.sessionId !== 'new' &&
        /trajectory not found|not_found/i.test(msg);
      if (!isTrajectoryMissing || params.signal?.aborted) {
        throw err;
      }

      console.log(
        `[antigravity] trajectory not found for ${params.sessionId}; bridging recent turns -> new`
      );

      // Desktop-app trajectories are not indexed by `agy` CLI hub; bridge recent transcript turns into a new CLI turn.
      const history = await this.getSessionMessages(params.sessionId, 4);
      const contextLines = history.map((m) => {
        const who = m.role === 'user' ? 'User' : 'Assistant';
        const snippet = m.text.length > 300 ? `${m.text.slice(0, 300)}…` : m.text;
        return `${who}: ${snippet}`;
      });
      const bridgedPrompt = contextLines.length
        ? `[Context from desktop session]\n${contextLines.join('\n\n')}\n\n[Current user request]\n${fullPrompt}`
        : fullPrompt;

      return await this.runCliTurn(bin, params, 'new', bridgedPrompt);
    }
  }
}
