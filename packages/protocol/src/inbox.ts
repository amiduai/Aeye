export type MediaSource = 'miniprogram' | 'glasses' | 'desktop';

export interface InboxImage {
  id: string;
  batchId: string;
  date: string; // YYYY-MM-DD
  filename: string;
  relativePath: string;
  absolutePath: string;
  thumbUrl: string;
  rawUrl: string;
  md5: string;
  size: number;
  width?: number;
  height?: number;
  mimeType: string;
  source: MediaSource;
  createdAt: number;
}

export interface InboxBatch {
  batchId: string;
  date: string;
  createdAt: number;
  source: MediaSource;
  images: InboxImage[];
}

export interface UploadResponse {
  ok: true;
  image: InboxImage;
  duplicate: boolean;
  autoInjectTaskId?: string;
}

export interface InboxListResponse {
  ok: true;
  inboxDir: string;
  total: number;
  batches: InboxBatch[];
}

export interface DeleteImageResponse {
  ok: true;
  deleted: boolean;
  id: string;
}
