import { invoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import { open } from '@tauri-apps/plugin-dialog';
import { startDrag as tauriStartDrag } from '@crabnebula/tauri-plugin-drag';
import type { AgentInfo, InboxBatch, ServerEvent, TaskRecord } from '@aeye/protocol';
import type { CoreStatusSnapshot } from '@aeye/core';

export interface AeyeDesktopBridge {
  getStatus: () => Promise<CoreStatusSnapshot>;
  getAgents: () => Promise<AgentInfo[]>;
  getInbox: () => Promise<{ total: number; batches: InboxBatch[] }>;
  getTasks: () => Promise<TaskRecord[]>;
  rotateToken: () => Promise<CoreStatusSnapshot>;
  chooseInboxDir: () => Promise<CoreStatusSnapshot | null>;
  openInboxDir: () => Promise<boolean>;
  revealFile: (filePath: string) => Promise<boolean>;
  copyText: (text: string) => Promise<boolean>;
  copyImage: (filePath: string) => Promise<boolean>;
  startDrag: (filePath: string) => void;
  checkAccessibility: () => Promise<boolean>;
  openAccessibilitySettings: () => Promise<boolean>;
  onAccessibilityRequired: (listener: () => void) => () => void;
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

export const desktopBridge: AeyeDesktopBridge = {
  getStatus: () => invoke<CoreStatusSnapshot>('get_status'),
  getAgents: () => invoke<AgentInfo[]>('get_agents'),
  getInbox: () => invoke<{ total: number; batches: InboxBatch[] }>('get_inbox'),
  getTasks: () => invoke<TaskRecord[]>('get_tasks'),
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
  onAccessibilityRequired: (listener) => {
    let unlisten: (() => void) | null = null;
    let disposed = false;
    void listen('aeye:accessibility-required', () => {
      listener();
    }).then((fn) => {
      if (disposed) fn();
      else unlisten = fn;
    });
    return () => {
      disposed = true;
      if (unlisten) unlisten();
    };
  },
  onEvent: (listener) => {
    let unlisten: (() => void) | null = null;
    let disposed = false;
    void listen<ServerEvent>('aeye:event', (event) => {
      listener(event.payload);
    }).then((fn) => {
      if (disposed) {
        fn();
      } else {
        unlisten = fn;
      }
    });
    return () => {
      disposed = true;
      if (unlisten) unlisten();
    };
  },
};

export function installDesktopBridge(): void {
  window.aeyeDesktop = desktopBridge;
}
