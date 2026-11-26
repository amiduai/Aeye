import { contextBridge, ipcRenderer } from 'electron';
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
  onEvent: (listener: (event: ServerEvent) => void) => () => void;
}

const api: AeyeDesktopBridge = {
  getStatus: () => ipcRenderer.invoke('aeye:get-status'),
  getAgents: () => ipcRenderer.invoke('aeye:get-agents'),
  getInbox: () => ipcRenderer.invoke('aeye:get-inbox'),
  getTasks: () => ipcRenderer.invoke('aeye:get-tasks'),
  rotateToken: () => ipcRenderer.invoke('aeye:rotate-token'),
  chooseInboxDir: () => ipcRenderer.invoke('aeye:choose-inbox-dir'),
  openInboxDir: () => ipcRenderer.invoke('aeye:open-inbox-dir'),
  revealFile: (filePath) => ipcRenderer.invoke('aeye:reveal-file', filePath),
  copyText: (text) => ipcRenderer.invoke('aeye:copy-text', text),
  copyImage: (filePath) => ipcRenderer.invoke('aeye:copy-image', filePath),
  startDrag: (filePath) => ipcRenderer.send('aeye:start-drag', filePath),
  onEvent: (listener) => {
    const handler = (_evt: Electron.IpcRendererEvent, payload: ServerEvent) => {
      listener(payload);
    };
    ipcRenderer.on('aeye:event', handler);
    return () => ipcRenderer.removeListener('aeye:event', handler);
  },
};

contextBridge.exposeInMainWorld('aeyeDesktop', api);
