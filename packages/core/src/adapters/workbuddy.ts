import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { AgentInfo, AgentSession, AgentSessionMessage } from '@aeye/protocol';
import { querySqliteReadonly } from '../sqlite.js';
import {
  buildImagePrompt,
  findBinary,
  runAgentCliStream,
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
      .map((r) => {
        const cwd = r.cwd || undefined;
        return {
          id: r.id,
          agentId: this.id,
          title: String(r.display_title || 'WorkBuddy 会话').slice(0, 64),
          cwd,
          projectName: cwd ? path.basename(cwd) || cwd : undefined,
          updatedAt: Number(r.last_activity_at ?? r.updated_at ?? Date.now()),
        };
      });
  }

  async getSessionMessages(_sessionId: string, _limit = 60): Promise<AgentSessionMessage[]> {
    return [];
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
    const cwd = params.cwd && fs.existsSync(params.cwd) ? params.cwd : params.inboxDir;

    return await runAgentCliStream({
      agentId: this.id,
      bin,
      args,
      cwd,
      sessionId: params.sessionId,
      fallbackResultText: 'WorkBuddy 已执行完成。',
      exitLabel: 'workbuddy',
      onDelta: params.onDelta,
      signal: params.signal,
    });
  }
}
