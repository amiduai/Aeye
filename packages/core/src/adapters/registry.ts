import crypto from 'node:crypto';
import type {
  AgentId,
  AgentInfo,
  AgentSession,
  AgentSessionMessage,
  InjectRequest,
  ServerEvent,
  TaskRecord,
} from '@aeye/protocol';
import { AntigravityAdapter } from './antigravity.js';
import { ClaudeAdapter } from './claude.js';
import { CodexAdapter } from './codex.js';
import type { AgentAdapter } from './types.js';
import { WorkBuddyAdapter } from './workbuddy.js';

export class AgentRegistry {
  private readonly adapters: Map<AgentId, AgentAdapter>;
  private readonly tasks: Map<string, TaskRecord> = new Map();
  private readonly controllers: Map<string, AbortController> = new Map();
  private readonly maxTasks = 50;

  constructor(customAdapters?: AgentAdapter[]) {
    const list = customAdapters ?? [
      new AntigravityAdapter(),
      new CodexAdapter(),
      new WorkBuddyAdapter(),
      new ClaudeAdapter(),
    ];
    this.adapters = new Map(list.map((a) => [a.id, a]));
  }

  getAdapter(id: AgentId): AgentAdapter | undefined {
    return this.adapters.get(id);
  }

  async listAgents(): Promise<AgentInfo[]> {
    const results: AgentInfo[] = [];
    for (const adapter of this.adapters.values()) {
      results.push(await adapter.detect());
    }
    return results;
  }

  async listSessions(agentId: AgentId, limit = 20): Promise<AgentSession[]> {
    const adapter = this.adapters.get(agentId);
    if (!adapter) {
      throw new Error(`未知 Agent: ${agentId}`);
    }
    return adapter.listSessions(limit);
  }

  async getSessionMessages(
    agentId: AgentId,
    sessionId: string,
    limit = 60
  ): Promise<AgentSessionMessage[]> {
    const adapter = this.adapters.get(agentId);
    if (!adapter) {
      throw new Error(`未知 Agent: ${agentId}`);
    }
    if (!adapter.getSessionMessages) return [];
    return adapter.getSessionMessages(sessionId, limit);
  }

  listTasks(limit = 30): TaskRecord[] {
    return Array.from(this.tasks.values())
      .sort((a, b) => b.createdAt - a.createdAt)
      .slice(0, limit);
  }

  getTask(taskId: string): TaskRecord | undefined {
    return this.tasks.get(taskId);
  }

  startInjection(params: {
    req: InjectRequest;
    inboxDir: string;
    imagePaths: string[];
    emit: (event: ServerEvent) => void;
  }): TaskRecord {
    const adapter = this.adapters.get(params.req.agentId);
    if (!adapter) {
      throw new Error(`未注册的 Agent: ${params.req.agentId}`);
    }

    const now = Date.now();
    const taskId = `task_${crypto.randomBytes(6).toString('hex')}`;
    const prompt = params.req.prompt?.trim() || '请查看传入图片并给出分析结果。';
    const record: TaskRecord = {
      taskId,
      agentId: params.req.agentId,
      sessionId: params.req.sessionId || 'new',
      imageIds: params.req.imageIds,
      prompt,
      status: 'running',
      output: '',
      createdAt: now,
      updatedAt: now,
    };

    this.tasks.set(taskId, record);
    if (this.tasks.size > this.maxTasks) {
      const oldestKey = this.tasks.keys().next().value;
      if (oldestKey) this.tasks.delete(oldestKey);
    }

    const controller = new AbortController();
    this.controllers.set(taskId, controller);

    params.emit({
      type: 'task.started',
      taskId,
      agentId: record.agentId,
      sessionId: record.sessionId,
      imageCount: params.imagePaths.length,
      prompt,
      timestamp: now,
    });

    // Run CLI injection asynchronously so HTTP returns 202 immediately
    void adapter
      .inject({
        sessionId: record.sessionId,
        cwd: params.req.cwd,
        inboxDir: params.inboxDir,
        imagePaths: params.imagePaths,
        prompt,
        signal: controller.signal,
        onDelta: (chunk) => {
          if (controller.signal.aborted) return;
          record.output += chunk;
          record.updatedAt = Date.now();
          params.emit({
            type: 'task.delta',
            taskId,
            text: chunk,
            timestamp: record.updatedAt,
          });
        },
      })
      .then((res) => {
        if (controller.signal.aborted || record.status === 'stopped') return;
        record.sessionId = res.sessionId || record.sessionId;
        record.output = res.finalText || record.output;
        record.status = 'completed';
        record.updatedAt = Date.now();
        params.emit({
          type: 'task.completed',
          taskId,
          agentId: record.agentId,
          sessionId: record.sessionId,
          finalText: record.output,
          timestamp: record.updatedAt,
        });
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted || record.status === 'stopped') return;
        const message = err instanceof Error ? err.message : String(err);
        record.status = 'error';
        record.error = message;
        record.updatedAt = Date.now();
        params.emit({
          type: 'task.error',
          taskId,
          agentId: record.agentId,
          sessionId: record.sessionId,
          message,
          timestamp: record.updatedAt,
        });
      })
      .finally(() => {
        this.controllers.delete(taskId);
      });

    return record;
  }

  stopTask(taskId: string, emit?: (event: ServerEvent) => void): boolean {
    const record = this.tasks.get(taskId);
    if (!record || record.status !== 'running') {
      return false;
    }
    record.status = 'stopped';
    record.updatedAt = Date.now();
    const controller = this.controllers.get(taskId);
    if (controller) {
      controller.abort();
      this.controllers.delete(taskId);
    }
    emit?.({
      type: 'task.stopped',
      taskId,
      agentId: record.agentId,
      sessionId: record.sessionId,
      timestamp: record.updatedAt,
    });
    return true;
  }
}
