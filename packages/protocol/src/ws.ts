import type { AgentId, AgentSessionMessage, MediaSource } from './index.js';

export type CaptureMode = 'save_only' | 'inject_input' | 'auto_send';

export type ServerEvent =
  | {
      type: 'connected';
      deviceName: string;
      inboxDir: string;
      timestamp: number;
    }
  | {
      type: 'inbox.updated';
      action: 'added' | 'deleted';
      batchId?: string;
      imageId: string;
      source?: MediaSource;
      duplicate?: boolean;
      targetAgentId?: AgentId;
      targetSessionId?: string;
      targetSessionTitle?: string;
      captureMode?: CaptureMode;
      copyToClipboard?: boolean;
      autoSubmit?: boolean;
      timestamp: number;
    }
  | {
      type: 'task.started';
      taskId: string;
      agentId: AgentId;
      sessionId: string;
      imageCount: number;
      prompt: string;
      timestamp: number;
    }
  | {
      type: 'task.delta';
      taskId: string;
      text: string;
      timestamp: number;
    }
  | {
      type: 'task.completed';
      taskId: string;
      agentId: AgentId;
      sessionId: string;
      finalText: string;
      timestamp: number;
    }
  | {
      type: 'task.error';
      taskId: string;
      agentId: AgentId;
      sessionId: string;
      message: string;
      timestamp: number;
    }
  | {
      type: 'task.stopped';
      taskId: string;
      agentId: AgentId;
      sessionId: string;
      timestamp: number;
    }
  | {
      type: 'pong';
      timestamp: number;
    }
  | {
      type: 'clients.updated';
      connectedClients: number;
      timestamp: number;
    }
  | {
      type: 'session.messages';
      agentId: AgentId;
      sessionId: string;
      messages: AgentSessionMessage[];
      timestamp: number;
    }
  | {
      type: 'desktop.inject';
      taskId: string;
      agentId: AgentId;
      sessionId: string;
      sessionTitle?: string;
      imagePaths: string[];
      prompt: string;
      timestamp: number;
    };

export type ClientEvent =
  | {
      type: 'ping';
    }
  | {
      type: 'session.watch';
      agentId: AgentId | null;
      sessionId: string | null;
    };
