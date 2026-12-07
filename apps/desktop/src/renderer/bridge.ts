import { invoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import { open } from '@tauri-apps/plugin-dialog';
import { startDrag as tauriStartDrag } from '@crabnebula/tauri-plugin-drag';
import type { AgentId, AgentInfo, AgentSession, InboxBatch, ServerEvent, TaskRecord } from '@aeye/protocol';
import type { CoreStatusSnapshot } from '@aeye/core';

export interface NavigatePayload {
  page: number;
  modal?: string;
}

export interface AeyeDesktopBridge {
  getStatus: () => Promise<CoreStatusSnapshot>;
  getAgents: () => Promise<AgentInfo[]>;
  getAgentSessions: (agentId: AgentId) => Promise<AgentSession[]>;
  getInbox: () => Promise<{ total: number; batches: InboxBatch[] }>;
  getTasks: () => Promise<TaskRecord[]>;
  deleteImage: (id: string) => Promise<boolean>;
  rotateToken: () => Promise<CoreStatusSnapshot>;
  chooseInboxDir: () => Promise<CoreStatusSnapshot | null>;
  setInboxDir: (inboxDir: string) => Promise<CoreStatusSnapshot>;
  setPort: (port: number) => Promise<CoreStatusSnapshot>;
  disconnectClient: (id?: string) => Promise<CoreStatusSnapshot>;
  openInboxDir: () => Promise<boolean>;
  revealFile: (filePath: string) => Promise<boolean>;
  copyText: (text: string) => Promise<boolean>;
  copyImage: (filePath: string) => Promise<boolean>;
  startDrag: (filePath: string) => void;
  checkAccessibility: () => Promise<boolean>;
  openAccessibilitySettings: () => Promise<boolean>;
  getAutostart: () => Promise<boolean>;
  setAutostart: (enabled: boolean) => Promise<boolean>;
  getHideOnClose: () => Promise<boolean>;
  setHideOnClose: (enabled: boolean) => Promise<boolean>;
  quitApp: () => Promise<void>;
  onAccessibilityRequired: (listener: () => void) => () => void;
  onNavigate: (listener: (payload: NavigatePayload) => void) => () => void;
  onEvent: (listener: (event: ServerEvent) => void) => () => void;
}

const IMAGE_EXT_RE = /\.(png|jpe?g|webp|gif|bmp|tiff?)$/i;

let fallbackIconPromise: Promise<string> | null = null;
function getFallbackDragIcon(): Promise<string> {
  if (!fallbackIconPromise) {
    fallbackIconPromise = invoke<string>('get_drag_fallback_icon').catch(() => '');
  }
  return fallbackIconPromise;
}

function listenTauri<T>(eventName: string, handler: (payload: T) => void): () => void {
  let unlisten: (() => void) | null = null;
  let disposed = false;
  void listen<T>(eventName, (event) => {
    handler(event.payload);
  }).then((fn) => {
    if (disposed) fn();
    else unlisten = fn;
  });
  return () => {
    disposed = true;
    if (unlisten) unlisten();
  };
}

export const desktopBridge: AeyeDesktopBridge = {
  getStatus: () => invoke<CoreStatusSnapshot>('get_status'),
  getAgents: () => invoke<AgentInfo[]>('get_agents'),
  getAgentSessions: (agentId) => invoke<AgentSession[]>('get_agent_sessions', { agentId }),
  getInbox: () => invoke<{ total: number; batches: InboxBatch[] }>('get_inbox'),
  getTasks: () => invoke<TaskRecord[]>('get_tasks'),
  deleteImage: (id) => invoke<boolean>('delete_image', { id }),
  rotateToken: () => invoke<CoreStatusSnapshot>('rotate_token'),
  chooseInboxDir: async () => {
    const status = await invoke<CoreStatusSnapshot>('get_status');
    const selected = await open({
      title: '选择 Aeye 外挂目录',
      defaultPath: status.inboxDir,
      directory: true,
      multiple: false,
    });
    if (typeof selected !== 'string' || !selected.trim()) {
      return null;
    }
    return invoke<CoreStatusSnapshot>('set_inbox_dir', { inboxDir: selected });
  },
  setInboxDir: (inboxDir) => invoke<CoreStatusSnapshot>('set_inbox_dir', { inboxDir }),
  setPort: (port) => invoke<CoreStatusSnapshot>('set_port', { port }),
  disconnectClient: (id) => invoke<CoreStatusSnapshot>('disconnect_client', { id: id ?? null }),
  openInboxDir: () => invoke<boolean>('open_inbox_dir'),
  revealFile: (filePath) => invoke<boolean>('reveal_file', { filePath }),
  copyText: (text) => invoke<boolean>('copy_text', { text }),
  copyImage: (filePath) => invoke<boolean>('copy_image', { filePath }),
  startDrag: (filePath) => {
    void (async () => {
      const icon = IMAGE_EXT_RE.test(filePath) ? filePath : await getFallbackDragIcon();
      await tauriStartDrag({ item: [filePath], icon });
    })();
  },
  checkAccessibility: () => invoke<boolean>('check_accessibility'),
  openAccessibilitySettings: () => invoke<boolean>('open_accessibility_settings'),
  getAutostart: () => invoke<boolean>('get_autostart'),
  setAutostart: (enabled) => invoke<boolean>('set_autostart', { enabled }),
  getHideOnClose: () => invoke<boolean>('get_hide_on_close'),
  setHideOnClose: (enabled) => invoke<boolean>('set_hide_on_close', { enabled }),
  quitApp: () => invoke<void>('quit_app'),
  onAccessibilityRequired: (listener) => listenTauri('aeye:accessibility-required', () => listener()),
  onNavigate: (listener) => listenTauri<NavigatePayload>('aeye:navigate', listener),
  onEvent: (listener) => listenTauri<ServerEvent>('aeye:event', listener),
};

export function installDesktopBridge(): void {
  window.aeyeDesktop = desktopBridge;
}
