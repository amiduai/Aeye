import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { AgentInfo, AgentSession } from '@aeye/protocol';
import { querySqliteReadonly } from '../sqlite.js';
import {
  buildImagePrompt,
  buildSpawnEnv,
  extractTextFromJsonLine,
  findBinary,
  type AgentAdapter,
  type InjectParams,
  type InjectResult,
} from './types.js';

interface WorkBuddySessionRow extends Record<string, unknown> {
  id: string;
  cwd: string | null;
  display_title: string | null;
  last_activity_at: number | null;
  updated_at: number | null;
}

export class WorkBuddyAdapter implements AgentAdapter {
  readonly id = 'workbuddy' as const;
  readonly name = 'WorkBuddy';
  readonly cliName = 'workbuddy';

  private get dbPath(): string {
    return path.join(os.homedir(), '.workbuddy', 'workbuddy.db');
  }

  async detect(): Promise<AgentInfo> {
    const binaryPath = findBinary(['workbuddy', 'codebuddy']);
    const sessions = binaryPath ? await this.listSessions(20) : [];
    return {
      id: this.id,
      name: this.name,
      cliName: this.cliName,
      available: Boolean(binaryPath),
      binaryPath,
      sessionCount: sessions.length,
      reason: binaryPath ? undefined : '未在本机找到 workbuddy / codebuddy 命令',
    };
  }

  async listSessions(limit = 20): Promise<AgentSession[]> {
    const safeLimit = Math.min(Math.max(Math.floor(limit), 1), 100);
    const sql = `
      SELECT
        id,
        cwd,
        COALESCE(NULLIF(custom_title, ''), NULLIF(title, ''), 'WorkBuddy 会话') AS display_title,
        last_activity_at,
        updated_at
      FROM sessions
      WHERE deleted_at IS NULL
      ORDER BY COALESCE(last_activity_at, updated_at, 0) DESC
      LIMIT ${safeLimit};
    `;

    const rows = await querySqliteReadonly<WorkBuddySessionRow>(this.dbPath, sql);
    return rows
      .filter((r) => typeof r.id === 'string' && r.id.length > 0)
      .map((r) => ({
        id: r.id,
        agentId: this.id,
        title: String(r.display_title || 'WorkBuddy 会话').slice(0, 64),
        cwd: r.cwd || undefined,
        updatedAt: Number(r.last_activity_at ?? r.updated_at ?? Date.now()),
      }));
  }

  async inject(params: InjectParams): Promise<InjectResult> {
    const bin = findBinary(['workbuddy', 'codebuddy']);
    if (!bin) {
      throw new Error('本机未安装或未找到 workbuddy / codebuddy CLI');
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
            finalText: resultText || 'WorkBuddy 已执行完成。',
          });
        } else {
          reject(
            new Error(
              stderrBuf.trim() ||
                resultText ||
                `workbuddy 进程异常退出（code=${code ?? 'unknown'}）`
            )
          );
        }
      });
    });
  }
}
