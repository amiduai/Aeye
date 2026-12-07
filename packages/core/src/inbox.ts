import { execFile } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import type { InboxBatch, InboxImage, MediaSource } from '@aeye/protocol';
import { findBinary } from './adapters/types.js';

const execFileAsync = promisify(execFile);

async function extractVideoThumb(videoPath: string, outJpgPath: string): Promise<boolean> {
  const ffmpegBin = findBinary(['ffmpeg']);
  if (ffmpegBin) {
    try {
      await execFileAsync(
        ffmpegBin,
        ['-y', '-i', videoPath, '-ss', '00:00:00.1', '-vframes', '1', '-vf', 'scale=320:-1', '-q:v', '4', outJpgPath],
        { timeout: 6000 }
      );
      if (fs.existsSync(outJpgPath) && fs.statSync(outJpgPath).size > 0) {
        return true;
      }
    } catch {
      // fall through to macOS qlmanage fallback
    }
  }

  if (process.platform === 'darwin') {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'aeye-ql-'));
    try {
      await execFileAsync('/usr/bin/qlmanage', ['-t', '-s', '320', '-o', tmpDir, videoPath], {
        timeout: 6000,
      });
      const pngName = `${path.basename(videoPath)}.png`;
      const pngPath = path.join(tmpDir, pngName);
      if (fs.existsSync(pngPath)) {
        await execFileAsync(
          '/usr/bin/sips',
          ['-s', 'format', 'jpeg', '-s', 'formatOptions', '80', pngPath, '--out', outJpgPath],
          { timeout: 4000 }
        );
        if (fs.existsSync(outJpgPath) && fs.statSync(outJpgPath).size > 0) {
          return true;
        }
      }
    } catch {
      // ignore fallback errors
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  }

  return false;
}

interface IndexSchema {
  version: 1;
  images: InboxImage[];
}

export interface SaveImageInput {
  buffer: Buffer;
  originalFilename?: string;
  mimeType?: string;
  batchId?: string;
  source?: MediaSource;
}

export interface SaveImageResult {
  image: InboxImage;
  duplicate: boolean;
}

type SharpFactory = (input: Buffer) => {
  rotate: () => {
    metadata: () => Promise<{ width?: number; height?: number; format?: string }>;
    jpeg: (opts: { quality: number; mozjpeg?: boolean }) => { toBuffer: () => Promise<Buffer> };
    png: () => { toBuffer: () => Promise<Buffer> };
    toBuffer: (opts?: { resolveWithObject?: boolean }) => Promise<Buffer>;
    resize: (opts: { width: number; withoutEnlargement?: boolean }) => {
      jpeg: (opts: { quality: number }) => { toBuffer: () => Promise<Buffer> };
    };
  };
};

let sharpPromise: Promise<SharpFactory | null> | null = null;

async function getSharp(): Promise<SharpFactory | null> {
  if (!sharpPromise) {
    sharpPromise = import('sharp')
      .then((mod) => (mod.default ?? mod) as unknown as SharpFactory)
      .catch(() => null);
  }
  return sharpPromise;
}

function formatDateYmd(ts: number): string {
  const d = new Date(ts);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function formatTimeHmsCn(ts: number): string {
  const d = new Date(ts);
  const h = String(d.getHours()).padStart(2, '0');
  const m = String(d.getMinutes()).padStart(2, '0');
  const s = String(d.getSeconds()).padStart(2, '0');
  return `${h}点${m}分${s}秒`;
}

function sanitizeSegment(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 64) || 'batch';
}

function buildSimpleFilename(params: {
  ts: number;
  ext: string;
  targetDir: string;
  currentAbs?: string;
}): string {
  const time = formatTimeHmsCn(params.ts);
  let candidate = `${time}${params.ext}`;
  let idx = 2;
  while (
    fs.existsSync(path.join(params.targetDir, candidate)) &&
    (!params.currentAbs ||
      path.resolve(params.targetDir, candidate) !== path.resolve(params.currentAbs))
  ) {
    candidate = `${time}_${idx}${params.ext}`;
    idx += 1;
  }
  return candidate;
}

function isSimpleTimeFilename(filename: string): boolean {
  return /^\d{2}点\d{2}分\d{2}秒(?:_\d+)?\.[a-z0-9]+$/i.test(filename);
}

export class InboxManager {
  private inboxDir: string;
  private index: IndexSchema;

  constructor(inboxDir: string) {
    this.inboxDir = path.resolve(inboxDir);
    this.ensureDirs();
    this.index = this.loadIndex();
    this.normalizeDateFolders();
  }

  getInboxDir(): string {
    return this.inboxDir;
  }

  setInboxDir(nextDir: string): void {
    this.inboxDir = path.resolve(nextDir);
    this.ensureDirs();
    this.index = this.loadIndex();
    this.normalizeDateFolders();
  }

  private get metaDir(): string {
    return path.join(this.inboxDir, '.aeye');
  }

  private get thumbsDir(): string {
    return path.join(this.metaDir, 'thumbs');
  }

  private get indexPath(): string {
    return path.join(this.metaDir, 'index.json');
  }

  private ensureDirs(): void {
    fs.mkdirSync(this.inboxDir, { recursive: true });
    fs.mkdirSync(this.metaDir, { recursive: true });
    fs.mkdirSync(this.thumbsDir, { recursive: true });
  }

  private loadIndex(): IndexSchema {
    if (!fs.existsSync(this.indexPath)) {
      return { version: 1, images: [] };
    }
    try {
      const parsed = JSON.parse(fs.readFileSync(this.indexPath, 'utf8')) as Partial<IndexSchema>;
      const validImages = (parsed.images ?? []).filter(
        (img) => img && typeof img.id === 'string' && fs.existsSync(img.absolutePath)
      );
      return { version: 1, images: validImages };
    } catch {
      return { version: 1, images: [] };
    }
  }

  private persistIndex(): void {
    this.ensureDirs();
    const tmp = `${this.indexPath}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(this.index, null, 2), 'utf8');
    fs.renameSync(tmp, this.indexPath);
  }

  private removeDirIfEmpty(dirPath: string): void {
    try {
      if (!fs.existsSync(dirPath)) return;
      const entries = fs.readdirSync(dirPath);
      if (entries.every((e) => e === '.DS_Store')) {
        for (const e of entries) {
          fs.unlinkSync(path.join(dirPath, e));
        }
        fs.rmdirSync(dirPath);
      }
    } catch {
      // ignore non-empty or permission errors
    }
  }

  private normalizeDateFolders(): void {
    let changed = false;
    const dirsToPrune = new Set<string>();

    for (const img of this.index.images) {
      const currentAbs = path.resolve(img.absolutePath);
      if (!fs.existsSync(currentAbs)) {
        continue;
      }

      const date = img.date || formatDateYmd(img.createdAt || Date.now());
      const targetDir = path.join(this.inboxDir, date);
      const currentDir = path.dirname(currentAbs);
      if (currentDir === targetDir && isSimpleTimeFilename(img.filename)) {
        continue;
      }

      fs.mkdirSync(targetDir, { recursive: true });
      const ext = path.extname(img.filename) || path.extname(currentAbs) || '.jpg';
      const filename = buildSimpleFilename({
        ts: img.createdAt || Date.now(),
        ext,
        targetDir,
        currentAbs,
      });
      const targetAbs = path.join(targetDir, filename);

      try {
        fs.renameSync(currentAbs, targetAbs);
        if (currentDir !== this.inboxDir && currentDir.startsWith(this.inboxDir + path.sep)) {
          dirsToPrune.add(currentDir);
          const parentDir = path.dirname(currentDir);
          if (parentDir !== this.inboxDir && parentDir.startsWith(this.inboxDir + path.sep)) {
            dirsToPrune.add(parentDir);
          }
        }
        img.date = date;
        img.filename = filename;
        img.relativePath = `${date}/${filename}`;
        img.absolutePath = targetAbs;
        changed = true;
      } catch {
        // leave file in place if rename fails
      }
    }

    if (changed) {
      this.persistIndex();
      // Remove deepest legacy subdirectories (e.g. b_xxx) before parent dirs
      const sortedDirs = Array.from(dirsToPrune).sort((a, b) => b.length - a.length);
      for (const dir of sortedDirs) {
        this.removeDirIfEmpty(dir);
      }
    }
  }

  async saveImage(input: SaveImageInput): Promise<SaveImageResult> {
    this.ensureDirs();
    const now = Date.now();
    const source: MediaSource = input.source ?? 'miniprogram';
    const rawMd5 = crypto.createHash('md5').update(input.buffer).digest('hex');

    const origExt = path.extname(input.originalFilename ?? '').toLowerCase();
    const isVideo =
      (input.mimeType && input.mimeType.toLowerCase().startsWith('video/')) ||
      origExt === '.mp4' ||
      origExt === '.mov' ||
      origExt === '.webm';

    let finalBuffer = input.buffer;
    let width: number | undefined;
    let height: number | undefined;
    let ext = '.jpg';
    let mimeType = input.mimeType || 'image/jpeg';
    let thumbBuffer: Buffer | null = null;

    const sharpFn = await getSharp();

    if (isVideo) {
      ext = origExt && ['.mp4', '.mov', '.webm'].includes(origExt) ? origExt : '.mp4';
      mimeType = input.mimeType || 'video/mp4';
      finalBuffer = input.buffer;
    } else if (sharpFn) {
      try {
        const rotated = sharpFn(input.buffer).rotate();
        const meta = await rotated.metadata();
        const format = (meta.format ?? '').toLowerCase();

        if (format === 'png') {
          ext = '.png';
          mimeType = 'image/png';
          finalBuffer = await rotated.png().toBuffer();
        } else {
          ext = '.jpg';
          mimeType = 'image/jpeg';
          finalBuffer = await rotated.jpeg({ quality: 92, mozjpeg: true }).toBuffer();
        }

        const finalMeta = await sharpFn(finalBuffer).rotate().metadata();
        width = finalMeta.width;
        height = finalMeta.height;

        thumbBuffer = await sharpFn(finalBuffer)
          .rotate()
          .resize({ width: 320, withoutEnlargement: true })
          .jpeg({ quality: 78 })
          .toBuffer();
      } catch {
        // Fallback: preserve original bytes if sharp cannot decode the payload
        if (origExt && ['.jpg', '.jpeg', '.png', '.webp', '.heic'].includes(origExt)) {
          ext = origExt === '.jpeg' ? '.jpg' : origExt;
        }
      }
    } else {
      if (origExt && ['.jpg', '.jpeg', '.png', '.webp', '.heic'].includes(origExt)) {
        ext = origExt === '.jpeg' ? '.jpg' : origExt;
        if (ext === '.png') mimeType = 'image/png';
        else if (ext === '.webp') mimeType = 'image/webp';
        else if (ext === '.heic') mimeType = 'image/heic';
      }

      if (process.platform === 'darwin') {
        const tmpBase = path.join(os.tmpdir(), `aeye-sips-${crypto.randomBytes(6).toString('hex')}`);
        const srcTmp = `${tmpBase}${ext}`;
        const thumbTmp = `${tmpBase}-thumb.jpg`;
        try {
          fs.writeFileSync(srcTmp, finalBuffer);
          const { stdout } = await execFileAsync(
            'sips',
            ['-g', 'pixelWidth', '-g', 'pixelHeight', srcTmp],
            { timeout: 3000 }
          );
          const wMatch = stdout.match(/pixelWidth:\s*(\d+)/);
          const hMatch = stdout.match(/pixelHeight:\s*(\d+)/);
          if (wMatch) width = Number(wMatch[1]);
          if (hMatch) height = Number(hMatch[1]);

          await execFileAsync(
            'sips',
            ['-Z', '320', '-s', 'format', 'jpeg', '-s', 'formatOptions', '78', srcTmp, '--out', thumbTmp],
            { timeout: 4000 }
          );
          if (fs.existsSync(thumbTmp)) {
            thumbBuffer = fs.readFileSync(thumbTmp);
          }
        } catch {
          // Best-effort macOS sips fallback
        } finally {
          try {
            if (fs.existsSync(srcTmp)) fs.unlinkSync(srcTmp);
            if (fs.existsSync(thumbTmp)) fs.unlinkSync(thumbTmp);
          } catch {
            // ignore cleanup errors
          }
        }
      }
    }

    const finalMd5 = crypto.createHash('md5').update(finalBuffer).digest('hex');

    // Deduplicate against existing active files (matches either raw or normalized hash)
    const duplicateExisting = this.index.images.find(
      (img) => (img.md5 === finalMd5 || img.md5 === rawMd5) && fs.existsSync(img.absolutePath)
    );
    if (duplicateExisting) {
      return { image: duplicateExisting, duplicate: true };
    }

    const id = crypto.randomBytes(6).toString('hex');
    const date = formatDateYmd(now);
    const time = formatTimeHmsCn(now).replace(/[点分秒]/g, '');
    const batchId = input.batchId
      ? sanitizeSegment(input.batchId)
      : `batch_${time}_${id.slice(0, 4)}`;

    // 按日期单层目录存放（YYYY-MM-DD/HH点mm分ss秒.ext），简洁直观且按时间排序
    const dateDir = path.join(this.inboxDir, date);
    fs.mkdirSync(dateDir, { recursive: true });
    const filename = buildSimpleFilename({ ts: now, ext, targetDir: dateDir });
    const absolutePath = path.join(dateDir, filename);
    const relativePath = `${date}/${filename}`;

    fs.writeFileSync(absolutePath, finalBuffer);

    const thumbPath = path.join(this.thumbsDir, `${id}.jpg`);
    if (isVideo) {
      const ok = await extractVideoThumb(absolutePath, thumbPath);
      if (!ok && sharpFn) {
        try {
          const svg = `<svg width="320" height="240" xmlns="http://www.w3.org/2000/svg">
            <rect width="320" height="240" fill="#14171f"/>
            <circle cx="160" cy="110" r="32" fill="#3b82f6"/>
            <polygon points="152,96 174,110 152,124" fill="#ffffff"/>
            <text x="160" y="175" font-family="-apple-system, BlinkMacSystemFont, sans-serif" font-size="13" font-weight="600" fill="#f3f5f8" text-anchor="middle">短视频 (MP4)</text>
          </svg>`;
          const fallbackBuf = await (sharpFn as any)(Buffer.from(svg))
            .jpeg({ quality: 85 })
            .toBuffer();
          fs.writeFileSync(thumbPath, fallbackBuf);
        } catch {
          // ignore
        }
      }
    } else if (thumbBuffer) {
      fs.writeFileSync(thumbPath, thumbBuffer);
    }

    const record: InboxImage = {
      id,
      batchId,
      date,
      filename,
      relativePath,
      absolutePath,
      thumbUrl: `/api/inbox/thumb/${id}`,
      rawUrl: `/api/inbox/raw/${id}`,
      md5: finalMd5,
      size: finalBuffer.length,
      width,
      height,
      mimeType,
      source,
      createdAt: now,
    };

    this.index.images.unshift(record);
    this.persistIndex();

    return { image: record, duplicate: false };
  }

  listBatches(options?: { date?: string; limit?: number }): { total: number; batches: InboxBatch[] } {
    // Prune records whose backing file was manually deleted on disk
    const existing = this.index.images.filter((img) => fs.existsSync(img.absolutePath));
    if (existing.length !== this.index.images.length) {
      this.index.images = existing;
      this.persistIndex();
    }

    let filtered = existing;
    if (options?.date) {
      filtered = filtered.filter((img) => img.date === options.date);
    }

    const limit = Math.min(Math.max(options?.limit ?? 100, 1), 500);
    const sliced = filtered.slice(0, limit);

    const map = new Map<string, InboxBatch>();
    for (const img of sliced) {
      let batch = map.get(img.batchId);
      if (!batch) {
        batch = {
          batchId: img.batchId,
          date: img.date,
          createdAt: img.createdAt,
          source: img.source,
          images: [],
        };
        map.set(img.batchId, batch);
      }
      batch.images.push(img);
      if (img.createdAt > batch.createdAt) {
        batch.createdAt = img.createdAt;
      }
    }

    const batches = Array.from(map.values()).sort((a, b) => b.createdAt - a.createdAt);
    return { total: filtered.length, batches };
  }

  getImage(id: string): InboxImage | undefined {
    const found = this.index.images.find((img) => img.id === id);
    if (!found || !fs.existsSync(found.absolutePath)) return undefined;
    return found;
  }

  getImagesByIds(ids: string[]): InboxImage[] {
    const out: InboxImage[] = [];
    for (const id of ids) {
      const img = this.getImage(id);
      if (img) out.push(img);
    }
    return out;
  }

  getThumbPath(id: string): string | null {
    const thumbPath = path.join(this.thumbsDir, `${id}.jpg`);
    if (fs.existsSync(thumbPath)) return thumbPath;
    const img = this.getImage(id);
    if (!img) return null;
    if (
      /\.(mp4|mov|webm)$/i.test(img.filename) ||
      (img.mimeType && img.mimeType.startsWith('video/'))
    ) {
      return null;
    }
    return img.absolutePath;
  }

  async resolveThumbPath(id: string): Promise<string | null> {
    const thumbPath = path.join(this.thumbsDir, `${id}.jpg`);
    if (fs.existsSync(thumbPath)) return thumbPath;
    const img = this.getImage(id);
    if (!img) return null;
    const isVideo =
      /\.(mp4|mov|webm)$/i.test(img.filename) ||
      Boolean(img.mimeType && img.mimeType.startsWith('video/'));
    if (isVideo) {
      const ok = await extractVideoThumb(img.absolutePath, thumbPath);
      return ok ? thumbPath : null;
    }
    return img.absolutePath;
  }

  deleteImage(id: string): boolean {
    const idx = this.index.images.findIndex((img) => img.id === id);
    if (idx === -1) return false;
    const [removed] = this.index.images.splice(idx, 1);
    try {
      if (fs.existsSync(removed.absolutePath)) {
        fs.unlinkSync(removed.absolutePath);
      }
      const thumbPath = path.join(this.thumbsDir, `${id}.jpg`);
      if (fs.existsSync(thumbPath)) {
        fs.unlinkSync(thumbPath);
      }
    } catch {
      // Best-effort file unlink
    }
    this.persistIndex();
    return true;
  }
}
