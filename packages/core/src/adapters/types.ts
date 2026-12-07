import { spawn, type ChildProcess } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { AgentId, AgentInfo, AgentSession, AgentSessionMessage } from '@aeye/protocol';

export interface InjectParams {
  sessionId: string; // existing ID or 'new'
  cwd?: string;
  inboxDir: string;
  imagePaths: string[];
  prompt: string;
  onDelta: (text: string) => void;
  signal?: AbortSignal;
}

export interface InjectResult {
  sessionId: string;
  finalText: string;
}

export interface AgentAdapter {
  readonly id: AgentId;
  readonly name: string;
  readonly cliName: string;
  detect(): Promise<AgentInfo>;
  listSessions(limit?: number): Promise<AgentSession[]>;
  getSessionMessages?(sessionId: string, limit?: number): Promise<AgentSessionMessage[]>;
  inject(params: InjectParams): Promise<InjectResult>;
}

/**
 * Wires an AbortSignal to terminate a spawned CLI child process cleanly
 * (SIGTERM first, escalating to SIGKILL if still alive) and returns a cleanup callback.
 */
export function attachAbortSignal(
  child: ChildProcess,
  signal?: AbortSignal
): { cleanup: () => void; isAborted: () => boolean } {
  if (!signal) {
    return { cleanup: () => {}, isAborted: () => false };
  }

  let aborted = signal.aborted;
  let killTimer: ReturnType<typeof setTimeout> | null = null;

  const terminate = () => {
    aborted = true;
    try {
      if (!child.killed) {
        child.kill('SIGTERM');
      }
    } catch {
      // ignore already-exited child
    }
    if (!killTimer) {
      killTimer = setTimeout(() => {
        try {
          if (!child.killed) {
            child.kill('SIGKILL');
          }
        } catch {
          // ignore
        }
      }, 1500);
    }
  };

  if (signal.aborted) {
    terminate();
  } else {
    signal.addEventListener('abort', terminate, { once: true });
  }

  return {
    isAborted: () => aborted,
    cleanup: () => {
      if (killTimer) {
        clearTimeout(killTimer);
        killTimer = null;
      }
      signal.removeEventListener('abort', terminate);
    },
  };
}

/**
 * Collects extra search directories so Electron apps launched from Finder/Explorer
 * still locate user-installed CLIs (~/.local/bin, nvm, homebrew, npm global, etc.).
 */
export function getEnrichedPathDirs(): string[] {
  const home = os.homedir();
  const existing = (process.env.PATH ?? '').split(path.delimiter).filter(Boolean);
  const extras: string[] = [];

  if (process.platform === 'win32') {
    const appData = process.env.APPDATA;
    const localAppData = process.env.LOCALAPPDATA;
    if (appData) extras.push(path.join(appData, 'npm'));
    if (localAppData) {
      extras.push(path.join(localAppData, 'Programs'));
      extras.push(path.join(localAppData, 'Volta', 'bin'));
    }
    extras.push(path.join(home, '.local', 'bin'));
  } else {
    extras.push(
      path.join(home, '.local', 'bin'),
      '/opt/homebrew/bin',
      '/usr/local/bin',
      path.join(home, '.bun', 'bin'),
      path.join(home, '.volta', 'bin')
    );

    // Include latest nvm node bin if present
    const nvmDir = path.join(home, '.nvm', 'versions', 'node');
    if (fs.existsSync(nvmDir)) {
      try {
        const versions = fs.readdirSync(nvmDir).sort().reverse();
        for (const v of versions.slice(0, 3)) {
          extras.push(path.join(nvmDir, v, 'bin'));
        }
      } catch {
        // ignore
      }
    }
  }

  const seen = new Set<string>();
  const merged: string[] = [];
  for (const dir of [...existing, ...extras]) {
    if (dir && !seen.has(dir)) {
      seen.add(dir);
      merged.push(dir);
    }
  }
  return merged;
}

export function buildSpawnEnv(): NodeJS.ProcessEnv {
  return {
    ...process.env,
    PATH: getEnrichedPathDirs().join(path.delimiter),
  };
}

export function findBinary(names: string[]): string | undefined {
  const dirs = getEnrichedPathDirs();
  const exts = process.platform === 'win32' ? ['.exe', '.cmd', '.bat', ''] : [''];

  for (const name of names) {
    for (const dir of dirs) {
      for (const ext of exts) {
        const candidate = path.join(dir, `${name}${ext}`);
        try {
          fs.accessSync(candidate, fs.constants.X_OK);
          if (fs.statSync(candidate).isFile()) {
            return candidate;
          }
        } catch {
          // continue
        }
      }
    }
  }
  return undefined;
}

export function buildImagePrompt(imagePaths: string[], userPrompt?: string): string {
  const trimmed = (userPrompt ?? '').trim();
  const header = trimmed || '请查看以下来自手机 Aeye 刚拍摄/上传的图片，并结合当前会话上下文给出回复：';
  if (!imagePaths.length) return header;
  const list = imagePaths.map((p, idx) => `${idx + 1}. ${p}`).join('\n');
  return `${header}\n\n[Aeye 传入图片文件（位于本地外挂目录，请直接读取分析）]\n${list}`;
}

export function previewLogText(text: string, maxLen = 96): string {
  const compact = text.replace(/\s+/g, ' ').trim();
  if (!compact) return '';
  return compact.length > maxLen ? `${compact.slice(0, maxLen)}…` : compact;
}

export interface RunAgentCliOptions {
  agentId: AgentId;
  bin: string;
  args: string[];
  cwd: string;
  sessionId: string;
  fallbackResultText: string;
  exitLabel: string;
  onDelta: (text: string) => void;
  signal?: AbortSignal;
}

export async function runAgentCliStream(opts: RunAgentCliOptions): Promise<InjectResult> {
  const startedAt = Date.now();
  console.log(
    `[${opts.agentId}] spawn ${path.basename(opts.bin)} session=${opts.sessionId} cwd=${opts.cwd}`
  );

  return await new Promise<InjectResult>((resolve, reject) => {
    const child = spawn(opts.bin, opts.args, {
      cwd: opts.cwd,
      env: buildSpawnEnv(),
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    const abortHandle = attachAbortSignal(child, opts.signal);

    let stdoutBuf = '';
    let stderrBuf = '';
    let accumulated = '';
    let finalText = '';
    let streamError = '';
    let resolvedSessionId = opts.sessionId;

    const handleLine = (line: string) => {
      const extracted = extractTextFromJsonLine(line);
      if (extracted.sessionId) resolvedSessionId = extracted.sessionId;
      if (extracted.error) {
        streamError = extracted.error;
        console.error(`[${opts.agentId}] stream error: ${extracted.error}`);
      }
      if (extracted.text) {
        if (extracted.isFinal) {
          finalText = extracted.text;
          if (!accumulated) {
            opts.onDelta(extracted.text);
          }
        } else {
          accumulated += extracted.text;
          opts.onDelta(extracted.text);
        }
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
      const text = chunk.toString('utf8');
      stderrBuf += text;
      const trimmed = text.trim();
      if (trimmed) {
        console.error(`[${opts.agentId} stderr] ${trimmed}`);
      }
    });

    child.on('error', (err) => {
      abortHandle.cleanup();
      console.error(`[${opts.agentId}] spawn error: ${err.message}`);
      reject(err);
    });

    child.on('close', (code) => {
      abortHandle.cleanup();
      const elapsedMs = Date.now() - startedAt;
      if (abortHandle.isAborted()) {
        console.log(`[${opts.agentId}] aborted (${elapsedMs}ms)`);
        reject(new Error('任务已停止'));
        return;
      }
      if (stdoutBuf.trim()) handleLine(stdoutBuf);
      const resultText = (finalText || accumulated).trim();
      console.log(
        `[${opts.agentId}] exit code=${code ?? 'null'} session=${resolvedSessionId} output=${resultText.length}c (${elapsedMs}ms)`
      );
      if (code === 0 && !streamError) {
        resolve({
          sessionId: resolvedSessionId,
          finalText: resultText || opts.fallbackResultText,
        });
      } else {
        reject(
          new Error(
            streamError ||
              stderrBuf.trim() ||
              resultText ||
              `${opts.exitLabel} 进程异常退出（code=${code ?? 'unknown'}）`
          )
        );
      }
    });
  });
}

/**
 * Best-effort extractor for incremental or final text from heterogeneous CLI JSONL events.
 */
export function extractTextFromJsonLine(rawLine: string): {
  text?: string;
  error?: string;
  isFinal?: boolean;
  sessionId?: string;
} {
  const line = rawLine.trim();
  if (!line) return {};

  if (!line.startsWith('{')) {
    return { text: `${line}\n` };
  }

  try {
    const obj = JSON.parse(line) as Record<string, unknown>;
    let sessionId =
      typeof obj.session_id === 'string'
        ? obj.session_id
        : typeof obj.conversation_id === 'string'
          ? obj.conversation_id
          : typeof obj.thread_id === 'string'
            ? obj.thread_id
            : undefined;

    // 0a. Antigravity (`agy`) incremental streaming event: {"event":"step_update","step_update":{...}}
    if (obj.event === 'step_update' && obj.step_update && typeof obj.step_update === 'object') {
      const su = obj.step_update as Record<string, unknown>;
      if (!sessionId && typeof su.conversation_id === 'string' && su.conversation_id) {
        sessionId = su.conversation_id;
      }
      if (su.step_type === 'agent_response' && typeof su.text_delta === 'string' && su.text_delta) {
        return { text: su.text_delta, sessionId };
      }
      return { sessionId };
    }

    // 0b. Antigravity (`agy`) stream-json event format: {"event":"result","result":{...}}
    if (obj.event === 'result' && obj.result && typeof obj.result === 'object') {
      const res = obj.result as Record<string, unknown>;
      if (!sessionId && typeof res.conversation_id === 'string' && res.conversation_id) {
        sessionId = res.conversation_id;
      }
      if (res.status === 'ERROR' && typeof res.error === 'string' && res.error) {
        return { error: res.error, sessionId };
      }
      if (typeof res.response === 'string' && res.response) {
        return { text: res.response, isFinal: true, sessionId };
      }
      return { sessionId };
    }

    // 1. Standard result / final summary event
    if (obj.type === 'result' && typeof obj.result === 'string') {
      return { text: obj.result, isFinal: true, sessionId };
    }

    // 2. Delta text fields (stream-json partial chunks)
    if (typeof obj.delta === 'string') {
      return { text: obj.delta, sessionId };
    }
    if (obj.delta && typeof obj.delta === 'object') {
      const d = obj.delta as Record<string, unknown>;
      if (typeof d.text === 'string') return { text: d.text, sessionId };
    }

    // 3. Assistant message content array (Claude/WorkBuddy/Antigravity stream-json format)
    if (obj.type === 'assistant' && obj.message && typeof obj.message === 'object') {
      const msg = obj.message as Record<string, unknown>;
      const content = msg.content;
      if (typeof content === 'string') return { text: content, sessionId };
      if (Array.isArray(content)) {
        const texts = content
          .map((item) => {
            if (item && typeof item === 'object') {
              const rec = item as Record<string, unknown>;
              if (rec.type === 'text' && typeof rec.text === 'string') return rec.text;
            }
            return '';
          })
          .filter(Boolean);
        if (texts.length) return { text: texts.join('\n'), sessionId };
      }
    }

    // 4. Codex JSONL item.completed -> agent_message
    if (obj.type === 'item.completed' && obj.item && typeof obj.item === 'object') {
      const item = obj.item as Record<string, unknown>;
      if (item.type === 'agent_message' && typeof item.text === 'string') {
        return { text: item.text, isFinal: true, sessionId };
      }
    }

    // 5. Generic content / text string fields on message events
    if (obj.type === 'text' && typeof obj.text === 'string') {
      return { text: obj.text, sessionId };
    }

    return { sessionId };
  } catch {
    return { text: `${line}\n` };
  }
}
