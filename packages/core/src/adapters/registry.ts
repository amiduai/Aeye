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

  private createTaskRecord(params: {
    req: InjectRequest;
    prompt: string;
    imageCount: number;
    emit: (event: ServerEvent) => void;
  }): { record: TaskRecord; controller: AbortController } {
    if (!this.adapters.get(params.req.agentId)) {
      throw new Error(`未注册的 Agent: ${params.req.agentId}`);
    }

    const now = Date.now();
    const taskId = `task_${crypto.randomBytes(6).toString('hex')}`;
    const record: TaskRecord = {
      taskId,
      agentId: params.req.agentId,
      sessionId: params.req.sessionId || 'new',
      imageIds: params.req.imageIds,
      prompt: params.prompt,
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
      imageCount: params.imageCount,
      prompt: params.prompt,
      timestamp: now,
    });

    return { record, controller };
  }

  /** Create a managed running task for external desktop-bridge execution. */
  createExternalTask(params: {
    req: InjectRequest;
    imageCount: number;
    emit: (event: ServerEvent) => void;
  }): { record: TaskRecord; signal: AbortSignal } {
    const prompt = params.req.prompt?.trim() || '请查看传入图片并给出分析结果。';
    const { record, controller } = this.createTaskRecord({
      req: params.req,
      prompt,
      imageCount: params.imageCount,
      emit: params.emit,
    });
    return { record, signal: controller.signal };
  }

  isTaskActive(taskId: string): boolean {
    const record = this.tasks.get(taskId);
    const controller = this.controllers.get(taskId);
    return Boolean(record && record.status === 'running' && !controller?.signal.aborted);
  }

  appendExternalDelta(
    taskId: string,
    chunk: string,
    emit: (event: ServerEvent) => void,
  ): void {
    if (!chunk || !this.isTaskActive(taskId)) return;
    const record = this.tasks.get(taskId)!;
    record.output += chunk;
    record.updatedAt = Date.now();
    emit({
      type: 'task.delta',
      taskId,
      text: chunk,
      timestamp: record.updatedAt,
    });
  }

  completeExternalTask(
    taskId: string,
    opts: { sessionId?: string; finalText?: string },
    emit: (event: ServerEvent) => void,
  ): void {
    const record = this.tasks.get(taskId);
    const controller = this.controllers.get(taskId);
    this.controllers.delete(taskId);
    if (!record || controller?.signal.aborted || record.status === 'stopped') return;
    record.sessionId = opts.sessionId || record.sessionId;
    record.output = opts.finalText || record.output;
    record.status = 'completed';
    record.updatedAt = Date.now();
    emit({
      type: 'task.completed',
      taskId,
      agentId: record.agentId,
      sessionId: record.sessionId,
      finalText: record.output,
      timestamp: record.updatedAt,
    });
  }

  failExternalTask(
    taskId: string,
    message: string,
    emit: (event: ServerEvent) => void,
  ): void {
    const record = this.tasks.get(taskId);
    const controller = this.controllers.get(taskId);
    this.controllers.delete(taskId);
    if (!record || controller?.signal.aborted || record.status === 'stopped') return;
    record.status = 'error';
    record.error = message;
    record.updatedAt = Date.now();
    emit({
      type: 'task.error',
      taskId,
      agentId: record.agentId,
      sessionId: record.sessionId,
      message,
      timestamp: record.updatedAt,
    });
  }

  /** Execute the agent CLI adapter into an existing TaskRecord (used directly or as fallback). */
  runCliIntoTask(
    taskId: string,
    params: {
      req: InjectRequest;
      inboxDir: string;
      imagePaths: string[];
      emit: (event: ServerEvent) => void;
    },
  ): void {
    const record = this.tasks.get(taskId);
    const controller = this.controllers.get(taskId);
    const adapter = record ? this.adapters.get(record.agentId) : undefined;
    if (!record || !controller || !adapter || controller.signal.aborted || record.status !== 'running') {
      this.controllers.delete(taskId);
      return;
    }

    void adapter
      .inject({
        sessionId: record.sessionId,
        cwd: params.req.cwd,
        inboxDir: params.inboxDir,
        imagePaths: params.imagePaths,
        prompt: record.prompt,
        signal: controller.signal,
        onDelta: (chunk) => {
          this.appendExternalDelta(taskId, chunk, params.emit);
        },
      })
      .then((res) => {
        this.completeExternalTask(
          taskId,
          { sessionId: res.sessionId, finalText: res.finalText },
          params.emit,
        );
      })
      .catch((err: unknown) => {
        const message = err instanceof Error ? err.message : String(err);
        this.failExternalTask(taskId, message, params.emit);
      });
  }

  startInjection(params: {
    req: InjectRequest;
    inboxDir: string;
    imagePaths: string[];
    emit: (event: ServerEvent) => void;
  }): TaskRecord {
    const prompt = params.req.prompt?.trim() || '请查看传入图片并给出分析结果。';
    const { record } = this.createTaskRecord({
      req: params.req,
      prompt,
      imageCount: params.imagePaths.length,
      emit: params.emit,
    });

    // Run CLI injection asynchronously so HTTP returns 202 immediately
    this.runCliIntoTask(record.taskId, params);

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
