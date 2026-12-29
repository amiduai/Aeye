import { execFile } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import type { AgentInfo, AgentSession, AgentSessionMessage } from '@aeye/protocol';
import { querySqliteReadonly } from '../sqlite.js';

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

function decodeProtoTextString(raw: string): string {
  const bytes: number[] = [];
  for (let i = 0; i < raw.length; i++) {
    const ch = raw[i];
    if (ch === '\\' && i + 1 < raw.length) {
      const next = raw[i + 1];
      if (/[0-7]/.test(next)) {
        const oct = raw.slice(i + 1, i + 4).match(/^[0-7]{1,3}/)?.[0];
        if (oct) {
          bytes.push(parseInt(oct, 8) & 0xff);
          i += oct.length;
          continue;
        }
      }
      if (next === 'n') {
        bytes.push(0x0a);
        i += 1;
        continue;
      }
      if (next === 'r') {
        bytes.push(0x0d);
        i += 1;
        continue;
      }
      if (next === 't') {
        bytes.push(0x09);
        i += 1;
        continue;
      }
      if (next === '"' || next === "'" || next === '\\') {
        bytes.push(...Buffer.from(next, 'utf8'));
        i += 1;
        continue;
      }
    }
    bytes.push(...Buffer.from(ch, 'utf8'));
  }
  return Buffer.from(bytes).toString('utf8');
}

function parseAnnotationPbtxt(filePath: string): {
  title?: string;
  archived: boolean;
  viewTimeMs?: number;
} {
  try {
    const raw = fs.readFileSync(filePath, 'utf8');
    const archived = /\barchived\s*:\s*true\b/.test(raw);
    const titleMatch = raw.match(/\btitle\s*:\s*"((?:[^"\\]|\\.)*)"/);
    const title = titleMatch ? decodeProtoTextString(titleMatch[1]).replace(/\s+/g, ' ').trim() : undefined;
    const viewMatch = raw.match(/\blast_user_view_time\s*:\s*\{[^}]*seconds\s*:\s*(\d+)/);
    const viewTimeMs = viewMatch ? Number(viewMatch[1]) * 1000 : undefined;
    return {
      title: title || undefined,
      archived,
      viewTimeMs: viewTimeMs && Number.isFinite(viewTimeMs) ? viewTimeMs : undefined,
    };
  } catch {
    return { archived: false };
  }
}

function extractWorkspaceFromHexBlob(hexData: string): string | undefined {
  if (!hexData) return undefined;
  try {
    const buf = Buffer.from(hexData, 'hex');
    const marker = Buffer.from('file:///');
    const idx = buf.indexOf(marker);
    if (idx <= 0) return undefined;

    let strLen = buf[idx - 1];
    if (idx >= 2 && (buf[idx - 2] & 0x80) !== 0) {
      strLen = (buf[idx - 2] & 0x7f) | (buf[idx - 1] << 7);
    }
    if (strLen <= marker.length || idx + strLen > buf.length) {
      return undefined;
    }

    const rawUri = buf.subarray(idx, idx + strLen).toString('utf8');
    if (!rawUri.startsWith('file:///')) return undefined;
    const decoded = decodeURIComponent(rawUri.slice('file://'.length)).replace(/\/+$/, '');
    return decoded || undefined;
  } catch {
    return undefined;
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

  private readonly sessionCache = new Map<string, { sig: string; session: AgentSession | null }>();

  private get antigravityRoot(): string {
    return path.join(os.homedir(), '.gemini', 'antigravity');
  }

  private get brainRoot(): string {
    return path.join(this.antigravityRoot, 'brain');
  }

  private get annotationsRoot(): string {
    return path.join(this.antigravityRoot, 'annotations');
  }

  private get conversationsRoot(): string {
    return path.join(this.antigravityRoot, 'conversations');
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

  private async resolveBrainSession(
    id: string,
    transcriptPath: string,
    transcriptMtimeMs: number
  ): Promise<AgentSession | null> {
    const annPath = path.join(this.annotationsRoot, `${id}.pbtxt`);
    const dbPath = path.join(this.conversationsRoot, `${id}.db`);

    let annMtime = 0;
    try {
      annMtime = fs.statSync(annPath).mtimeMs;
    } catch {
      annMtime = 0;
    }

    let dbMtime = 0;
    try {
      dbMtime = fs.statSync(dbPath).mtimeMs;
    } catch {
      dbMtime = 0;
    }

    const sig = `${Math.floor(transcriptMtimeMs)}:${Math.floor(annMtime)}:${Math.floor(dbMtime)}`;
    const cached = this.sessionCache.get(id);
    if (cached && cached.sig === sig) {
      return cached.session;
    }

    let firstObj: { type?: string; content?: string } | null = null;
    const firstLine = readFirstLine(transcriptPath);
    if (firstLine) {
      try {
        firstObj = JSON.parse(firstLine) as { type?: string; content?: string };
      } catch {
        firstObj = null;
      }
    }

    // Subagent transcripts begin with SYSTEM_MESSAGE rather than USER_INPUT
    if (firstObj?.type && firstObj.type !== 'USER_INPUT') {
      this.sessionCache.set(id, { sig, session: null });
      return null;
    }

    const ann = annMtime > 0 ? parseAnnotationPbtxt(annPath) : { archived: false };
    if (ann.archived) {
      this.sessionCache.set(id, { sig, session: null });
      return null;
    }

    let cwd: string | undefined;
    if (dbMtime > 0) {
      const rows = await querySqliteReadonly<{ hex_data?: string }>(
        dbPath,
        "SELECT hex(data) AS hex_data FROM trajectory_metadata_blob WHERE id = 'main' LIMIT 1;"
      );
      const hexData = rows[0]?.hex_data;
      if (typeof hexData === 'string') {
        cwd = extractWorkspaceFromHexBlob(hexData);
      }
    }

    let title = ann.title;
    if (!title && typeof firstObj?.content === 'string') {
      title = parseAntigravityTitle(firstObj.content);
    }
    if (!title) {
      title = `会话 ${id.slice(0, 8)}`;
    }
    if (title.length > 64) {
      title = `${title.slice(0, 64)}…`;
    }

    const updatedAt = Math.floor(
      Math.max(transcriptMtimeMs, ann.viewTimeMs ?? 0)
    );
    const session: AgentSession = {
      id,
      agentId: this.id,
      title,
      cwd,
      projectName: cwd ? path.basename(cwd) || cwd : undefined,
      updatedAt,
    };

    this.sessionCache.set(id, { sig, session });
    return session;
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
      const scanCap = Math.min(brainItems.length, Math.max(limit * 4, 80));
      for (const item of brainItems.slice(0, scanCap)) {
        const resolved = await this.resolveBrainSession(item.id, item.transcriptPath, item.mtimeMs);
        if (resolved) {
          candidatesMap.set(item.id, resolved);
          if (candidatesMap.size >= limit) break;
        }
      }
    }

    // Also include CLI-owned conversations from `agy conversations list`
    const bin = findBinary(['agy']);
    if (bin && candidatesMap.size < limit) {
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
