export type AgentId = 'antigravity' | 'codex' | 'workbuddy' | 'claude';

export interface AgentInfo {
  id: AgentId;
  name: string;
  cliName: string;
  available: boolean;
  binaryPath?: string;
  sessionCount?: number;
  reason?: string;
}

export interface AgentListResponse {
  ok: true;
  agents: AgentInfo[];
}

export interface AgentSession {
  id: string;
  agentId: AgentId;
  title: string;
  cwd?: string;
  updatedAt: number;
}

export interface AgentSessionsResponse {
  ok: true;
  agentId: AgentId;
  sessions: AgentSession[];
}

export interface AgentSessionMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  attachments?: string[];
  createdAt?: number;
}

export interface AgentSessionMessagesResponse {
  ok: true;
  agentId: AgentId;
  sessionId: string;
  messages: AgentSessionMessage[];
}

export interface InjectRequest {
  agentId: AgentId;
  /** Existing session ID, or 'new' to start a new session */
  sessionId: string;
  /** Optional working directory (used when starting a new session) */
  cwd?: string;
  /** Image IDs stored in Aeye Inbox */
  imageIds: string[];
  /** User instruction accompanying the images */
  prompt?: string;
}

export interface InjectResponse {
  ok: true;
  taskId: string;
  agentId: AgentId;
  sessionId: string;
}

export type TaskStatus = 'running' | 'completed' | 'error' | 'stopped';

export interface TaskRecord {
  taskId: string;
  agentId: AgentId;
  sessionId: string;
  imageIds: string[];
  prompt: string;
  status: TaskStatus;
  output: string;
  error?: string;
  createdAt: number;
  updatedAt: number;
}

export interface TaskListResponse {
  ok: true;
  tasks: TaskRecord[];
}

export interface StopTaskResponse {
  ok: true;
  taskId: string;
  stopped: boolean;
}
