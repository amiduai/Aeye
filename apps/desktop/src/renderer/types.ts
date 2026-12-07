import type { AgentInfo, InboxImage } from '@aeye/protocol';

export type PageIndex = 0 | 1 | 2 | 3 | 4;
export type ViewMode = 'grid' | 'list';
export type SortMode = 'new' | 'old' | 'name';

export type ModalState =
  | { type: 'pair' }
  | { type: 'device'; clientId?: string; clientName: string; clientIp: string }
  | { type: 'permission' }
  | { type: 'reset' }
  | { type: 'agent'; agent: AgentInfo }
  | { type: 'file'; image: InboxImage }
  | { type: 'delete'; ids: string[] }
  | { type: 'folder' }
  | { type: 'port' }
  | { type: 'about' }
  | { type: 'quit' }
  | null;

export const PAGE_NAMES = ['概览', '连接设备', '本机 Agent', '文件', '设置'] as const;

export function maskToken(token: string): string {
  if (token.length <= 8) return token;
  return `•••• •••• ${token.slice(-4)}`;
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function formatFileTime(ts: number): string {
  const d = new Date(ts);
  const now = new Date();
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  const sameDay =
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate();
  if (sameDay) return `今天 ${hh}:${mm}`;
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${m}-${day} ${hh}:${mm}`;
}

export function buildMediaUrl(port: number, token: string, path: string): string {
  return `http://127.0.0.1:${port}${path}?token=${encodeURIComponent(token)}`;
}
