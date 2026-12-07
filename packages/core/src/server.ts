import crypto from 'node:crypto';
import fs from 'node:fs';
import { URL } from 'node:url';
import cors from '@fastify/cors';
import multipart from '@fastify/multipart';
import Fastify, { type FastifyInstance, type FastifyReply, type FastifyRequest } from 'fastify';
import QRCode from 'qrcode';
import { WebSocketServer, type WebSocket } from 'ws';
import {
  PROTOCOL_VERSION,
  encodePairingUri,
  type AgentId,
  type AgentListResponse,
  type AgentSessionMessagesResponse,
  type AgentSessionsResponse,
  type CaptureMode,
  type ClientEvent,
  type DeleteImageResponse,
  type HealthResponse,
  type InboxListResponse,
  type InjectRequest,
  type InjectResponse,
  type MediaSource,
  type PairingPayload,
  type ServerEvent,
  type StopTaskResponse,
  type TaskListResponse,
  type UploadResponse,
} from '@aeye/protocol';
import { AgentRegistry } from './adapters/registry.js';
import {
  generateToken,
  loadOrCreateConfig,
  saveConfig,
  type AeyeConfig,
  type AutoInjectConfig,
} from './config.js';
import { InboxManager } from './inbox.js';
import { getCandidateLanIps, MdnsBroadcaster } from './network.js';

export const CORE_VERSION = '0.1.0';

export interface ConnectedClientInfo {
  id: string;
  ip: string;
  name: string;
  connectedAt: number;
}

export interface CoreStatusSnapshot {
  running: boolean;
  port: number;
  deviceName: string;
  platform: NodeJS.Platform;
  inboxDir: string;
  token: string;
  ips: string[];
  pairingUri: string;
  qrDataUrl: string;
  connectedClients: number;
  clients: ConnectedClientInfo[];
  autoInject: AutoInjectConfig;
}

export interface AeyeCoreServerOptions {
  configOverrides?: Partial<AeyeConfig>;
  configPath?: string;
  persistConfig?: boolean;
  enableMdns?: boolean;
  host?: string;
  adminToken?: string;
}

function isLoopbackIp(ip: string | undefined): boolean {
  return ip === '127.0.0.1' || ip === '::1' || ip === '::ffff:127.0.0.1';
}

function normalizeIp(ip: string | undefined): string {
  if (!ip) return '127.0.0.1';
  return ip.startsWith('::ffff:') ? ip.slice(7) : ip;
}

function inferDeviceName(userAgent: string | undefined, explicitName: string | null): string {
  if (explicitName && explicitName.trim()) return explicitName.trim().slice(0, 48);
  const ua = userAgent || '';
  if (/iPhone/i.test(ua)) return 'iPhone';
  if (/iPad/i.test(ua)) return 'iPad';
  if (/Android/i.test(ua)) return 'Android 设备';
  if (/MicroMessenger/i.test(ua)) return '万凡助手（手机）';
  return '移动设备';
}

interface WsClientRecord {
  id: string;
  ip: string;
  name: string;
  connectedAt: number;
  internal: boolean;
}

export class AeyeCoreServer {
  private config: AeyeConfig;
  private readonly configPath?: string;
  private readonly persistConfig: boolean;
  private readonly enableMdns: boolean;
  private readonly host: string;
  private readonly adminToken?: string;
  private readonly inbox: InboxManager;
  private readonly agents: AgentRegistry;
  private readonly mdns = new MdnsBroadcaster();
  private readonly listeners = new Set<(event: ServerEvent) => void>();
  private readonly wsClients = new Set<WebSocket>();
  private readonly wsMeta = new Map<WebSocket, WsClientRecord>();
  private app: FastifyInstance | null = null;
  private wss: WebSocketServer | null = null;
  private running = false;

  constructor(options: AeyeCoreServerOptions = {}) {
    this.configPath = options.configPath;
    this.persistConfig = options.persistConfig ?? true;
    this.config = loadOrCreateConfig(options.configOverrides, {
      configPath: this.configPath,
      persist: this.persistConfig,
    });
    this.enableMdns = options.enableMdns ?? true;
    this.host = options.host ?? '0.0.0.0';
    this.adminToken = options.adminToken;
    this.inbox = new InboxManager(this.config.inboxDir);
    this.agents = new AgentRegistry();
  }

  onEvent(listener: (event: ServerEvent) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private broadcast(event: ServerEvent): void {
    for (const listener of this.listeners) {
      try {
        listener(event);
      } catch {
        // isolate subscriber errors
      }
    }

    const payload = JSON.stringify(event);
    for (const ws of this.wsClients) {
      if (ws.readyState === ws.OPEN) {
        try {
          ws.send(payload);
        } catch {
          // ignore broken socket
        }
      }
    }
  }

  private extractToken(req: FastifyRequest): string | null {
    const auth = req.headers.authorization;
    if (typeof auth === 'string' && auth.toLowerCase().startsWith('bearer ')) {
      return auth.slice(7).trim();
    }
    const query = req.query as Record<string, unknown> | undefined;
    if (query && typeof query.token === 'string' && query.token.trim()) {
      return query.token.trim();
    }
    return null;
  }

  private checkAuth(req: FastifyRequest, reply: FastifyReply): boolean {
    const token = this.extractToken(req);
    if (!token || token !== this.config.token) {
      void reply.code(401).send({ ok: false, error: 'Unauthorized: invalid or missing token' });
      return false;
    }
    return true;
  }

  private checkAdminAuth(req: FastifyRequest, reply: FastifyReply): boolean {
    if (!this.adminToken) {
      void reply.code(404).send({ ok: false, error: 'Internal API disabled' });
      return false;
    }
    if (!isLoopbackIp(req.ip)) {
      void reply.code(403).send({ ok: false, error: 'Forbidden: loopback only' });
      return false;
    }
    const header = req.headers['x-aeye-admin-token'];
    if (typeof header !== 'string' || header !== this.adminToken) {
      void reply.code(401).send({ ok: false, error: 'Unauthorized: invalid admin token' });
      return false;
    }
    return true;
  }

  getConfig(): AeyeConfig {
    return { ...this.config };
  }

  getInboxManager(): InboxManager {
    return this.inbox;
  }

  getAgentRegistry(): AgentRegistry {
    return this.agents;
  }

  getPairingPayload(): PairingPayload {
    const ips = getCandidateLanIps();
    return {
      v: PROTOCOL_VERSION,
      ips: ips.length ? ips : ['127.0.0.1'],
      port: this.config.port,
      token: this.config.token,
      name: this.config.deviceName,
    };
  }

  private getExternalClients(): ConnectedClientInfo[] {
    const list: ConnectedClientInfo[] = [];
    for (const meta of this.wsMeta.values()) {
      if (!meta.internal) {
        list.push({
          id: meta.id,
          ip: meta.ip,
          name: meta.name,
          connectedAt: meta.connectedAt,
        });
      }
    }
    return list;
  }

  async getStatusSnapshot(): Promise<CoreStatusSnapshot> {
    const pairing = this.getPairingPayload();
    const pairingUri = encodePairingUri(pairing);
    const qrDataUrl = await QRCode.toDataURL(pairingUri, {
      margin: 1,
      width: 240,
      errorCorrectionLevel: 'M',
    });
    const clients = this.getExternalClients();

    return {
      running: this.running,
      port: this.config.port,
      deviceName: this.config.deviceName,
      platform: process.platform,
      inboxDir: this.inbox.getInboxDir(),
      token: this.config.token,
      ips: pairing.ips,
      pairingUri,
      qrDataUrl,
      connectedClients: clients.length,
      clients,
      autoInject: { ...this.config.autoInject },
    };
  }

  setInboxDir(nextDir: string): string {
    this.inbox.setInboxDir(nextDir);
    this.config.inboxDir = this.inbox.getInboxDir();
    if (this.persistConfig) saveConfig(this.config, this.configPath);
    return this.config.inboxDir;
  }

  setAutoInject(next: AutoInjectConfig): AutoInjectConfig {
    this.config.autoInject = { ...next };
    if (this.persistConfig) saveConfig(this.config, this.configPath);
    return { ...this.config.autoInject };
  }

  setPort(nextPort: number): number {
    if (!Number.isInteger(nextPort) || nextPort < 1 || nextPort > 65535) {
      throw new Error('端口号必须在 1–65535 之间');
    }
    this.config.port = nextPort;
    if (this.persistConfig) saveConfig(this.config, this.configPath);
    return this.config.port;
  }

  disconnectClients(clientId?: string): number {
    let closed = 0;
    for (const [ws, meta] of this.wsMeta.entries()) {
      if (meta.internal) continue;
      if (clientId && meta.id !== clientId) continue;
      try {
        ws.close(4002, 'Disconnected by desktop');
      } catch {
        // ignore
      }
      this.wsClients.delete(ws);
      this.wsMeta.delete(ws);
      closed += 1;
    }
    if (closed > 0) {
      this.broadcast({
        type: 'clients.updated',
        connectedClients: this.getExternalClients().length,
        timestamp: Date.now(),
      });
    }
    return closed;
  }

  rotateToken(): string {
    this.config.token = generateToken();
    if (this.persistConfig) saveConfig(this.config, this.configPath);
    // Disconnect existing WS clients signed in with old token
    for (const ws of this.wsClients) {
      try {
        ws.close(4001, 'Token rotated');
      } catch {
        // ignore
      }
    }
    this.wsClients.clear();
    this.wsMeta.clear();
    return this.config.token;
  }

  async start(): Promise<{ port: number; ips: string[] }> {
    if (this.running && this.app) {
      return { port: this.config.port, ips: getCandidateLanIps() };
    }

    const app = Fastify({
      logger: false,
      bodyLimit: 32 * 1024 * 1024, // 32 MB for raw image uploads
    });

    await app.register(cors, {
      origin: true,
      methods: ['GET', 'POST', 'DELETE', 'OPTIONS'],
    });

    await app.register(multipart, {
      limits: {
        fileSize: 32 * 1024 * 1024,
        files: 1,
      },
    });

    // Support raw binary image uploads (reserved for ESP32-S3 / glasses hardware)
    app.addContentTypeParser(
      ['image/jpeg', 'image/png', 'application/octet-stream'],
      { parseAs: 'buffer' },
      (_req, body, done) => {
        done(null, body);
      }
    );

    // Request logging (skip noisy polling/thumbnail 2xx routes; strip token query param)
    app.addHook('onResponse', async (req, reply) => {
      const pathOnly = req.url.split('?')[0];
      const status = reply.statusCode;
      if (
        status < 400 &&
        (pathOnly === '/api/health' ||
          pathOnly === '/internal/status' ||
          pathOnly.startsWith('/api/inbox/thumb/'))
      ) {
        return;
      }
      const ms = Math.round(reply.elapsedTime);
      console.log(`[HTTP] ${req.method} ${pathOnly} -> ${status} (${ms}ms)`);
    });

    // Auth hook for all /api/* and /internal/* routes
    app.addHook('preHandler', async (req, reply) => {
      if (req.url.startsWith('/api/')) {
        if (!this.checkAuth(req, reply)) {
          return reply;
        }
      } else if (req.url.startsWith('/internal/')) {
        if (!this.checkAdminAuth(req, reply)) {
          return reply;
        }
      }
    });

    // Loopback-only internal admin endpoints for desktop shell (Tauri sidecar bridge)
    app.get('/internal/status', async () => {
      return await this.getStatusSnapshot();
    });

    app.post('/internal/rotate-token', async () => {
      this.rotateToken();
      return await this.getStatusSnapshot();
    });

    app.post<{ Body: { inboxDir?: string } }>('/internal/inbox-dir', async (req, reply) => {
      const nextDir = req.body?.inboxDir;
      if (typeof nextDir !== 'string' || !nextDir.trim()) {
        return reply.code(400).send({ ok: false, error: 'inboxDir is required' });
      }
      this.setInboxDir(nextDir.trim());
      return await this.getStatusSnapshot();
    });

    app.post<{ Body: { port?: number } }>('/internal/set-port', async (req, reply) => {
      const nextPort = Number(req.body?.port);
      if (!Number.isInteger(nextPort) || nextPort < 1 || nextPort > 65535) {
        return reply.code(400).send({ ok: false, error: 'Invalid port number (1-65535)' });
      }
      this.setPort(nextPort);
      return await this.getStatusSnapshot();
    });

    app.post<{ Body: { id?: string } }>('/internal/disconnect-client', async (req) => {
      const id = typeof req.body?.id === 'string' && req.body.id.trim() ? req.body.id.trim() : undefined;
      this.disconnectClients(id);
      return await this.getStatusSnapshot();
    });

    app.get<{ Params: { id: string } }>('/internal/image/:id', async (req, reply) => {
      const image = this.inbox.getImage(req.params.id);
      if (!image) {
        return reply.code(404).send({ ok: false, error: 'Image not found' });
      }
      return { ok: true, image };
    });

    // 1. Health check
    app.get('/api/health', async (): Promise<HealthResponse> => ({
      ok: true,
      protocolVersion: PROTOCOL_VERSION,
      version: CORE_VERSION,
      deviceName: this.config.deviceName,
      platform: process.platform,
      port: this.config.port,
      inboxDir: this.inbox.getInboxDir(),
    }));

    // 2. Agents list
    app.get('/api/agents', async (): Promise<AgentListResponse> => ({
      ok: true,
      agents: await this.agents.listAgents(),
    }));

    // 3. Agent sessions
    app.get<{
      Params: { id: string };
      Querystring: { limit?: string };
    }>('/api/agents/:id/sessions', async (req, reply) => {
      const agentId = req.params.id as AgentId;
      if (!this.agents.getAdapter(agentId)) {
        return reply.code(404).send({ ok: false, error: `Unknown agent: ${agentId}` });
      }
      const limit = req.query.limit ? Number(req.query.limit) : 20;
      const sessions = await this.agents.listSessions(
        agentId,
        Number.isFinite(limit) ? limit : 20
      );
      const res: AgentSessionsResponse = { ok: true, agentId, sessions };
      return res;
    });

    app.get<{
      Params: { id: string; sessionId: string };
      Querystring: { limit?: string };
    }>('/api/agents/:id/sessions/:sessionId/messages', async (req, reply) => {
      const agentId = req.params.id as AgentId;
      if (!this.agents.getAdapter(agentId)) {
        return reply.code(404).send({ ok: false, error: `Unknown agent: ${agentId}` });
      }
      const limit = req.query.limit ? Number(req.query.limit) : 60;
      const messages = await this.agents.getSessionMessages(
        agentId,
        req.params.sessionId,
        Number.isFinite(limit) ? limit : 60
      );
      const res: AgentSessionMessagesResponse = {
        ok: true,
        agentId,
        sessionId: req.params.sessionId,
        messages,
      };
      return res;
    });

    // 4. Multipart image upload (Taro Mini Program primary path)
    app.post('/api/upload', async (req, reply) => {
      const data = await req.file();
      if (!data) {
        return reply.code(400).send({ ok: false, error: 'Missing file field in multipart upload' });
      }

      const buffer = await data.toBuffer();
      if (!buffer.length) {
        return reply.code(400).send({ ok: false, error: 'Uploaded file is empty' });
      }

      const fields = data.fields as Record<string, { value?: unknown } | undefined>;
      const query = (req.query ?? {}) as Record<string, unknown>;
      const pickStr = (fieldKey: string, queryKey: string, headerKey: string): string => {
        const f = fields?.[fieldKey]?.value;
        if (typeof f === 'string' && f.trim()) return f.trim();
        const q = query[queryKey];
        if (typeof q === 'string' && q.trim()) return q.trim();
        const h = req.headers[headerKey];
        if (typeof h === 'string' && h.trim()) {
          try {
            return decodeURIComponent(h.trim());
          } catch {
            return h.trim();
          }
        }
        return '';
      };

      const batchId = pickStr('batchId', 'batchId', 'x-aeye-batch-id') || undefined;
      const rawSource = pickStr('source', 'source', 'x-aeye-source') || 'miniprogram';
      const source: MediaSource =
        rawSource === 'glasses' || rawSource === 'desktop' ? rawSource : 'miniprogram';

      const rawAgentId = pickStr('agentId', 'agentId', 'x-aeye-agent-id');
      const targetAgentId: AgentId | undefined =
        rawAgentId === 'antigravity' ||
        rawAgentId === 'codex' ||
        rawAgentId === 'workbuddy' ||
        rawAgentId === 'claude'
          ? rawAgentId
          : undefined;
      const targetSessionId = pickStr('sessionId', 'sessionId', 'x-aeye-session-id') || undefined;
      const targetSessionTitle =
        pickStr('sessionTitle', 'sessionTitle', 'x-aeye-session-title') || undefined;
      const rawCaptureMode = pickStr('captureMode', 'captureMode', 'x-aeye-capture-mode');
      const captureMode: CaptureMode | undefined =
        rawCaptureMode === 'save_only' ||
        rawCaptureMode === 'inject_input' ||
        rawCaptureMode === 'auto_send'
          ? rawCaptureMode
          : undefined;
      const rawCopyClipboard = pickStr(
        'copyToClipboard',
        'copyToClipboard',
        'x-aeye-copy-clipboard'
      ).toLowerCase();
      const copyToClipboard: boolean | undefined =
        rawCopyClipboard === 'true' || rawCopyClipboard === '1'
          ? true
          : rawCopyClipboard === 'false' || rawCopyClipboard === '0'
            ? false
            : undefined;
      const rawAutoSubmit = pickStr('autoSubmit', 'autoSubmit', 'x-aeye-auto-submit').toLowerCase();
      const autoSubmit: boolean | undefined =
        rawAutoSubmit === 'true' || rawAutoSubmit === '1'
          ? true
          : rawAutoSubmit === 'false' || rawAutoSubmit === '0'
            ? false
            : undefined;

      console.log(
        `[Aeye Core] /api/upload file=${data.filename} batch=${batchId ?? '-'} agent=${targetAgentId ?? '-'} session=${targetSessionId ?? '-'} title=${targetSessionTitle ?? '-'} mode=${captureMode ?? 'inject_input'} clip=${copyToClipboard ?? '-'} submit=${autoSubmit ?? '-'}`
      );

      const saved = await this.inbox.saveImage({
        buffer,
        originalFilename: data.filename,
        mimeType: data.mimetype,
        batchId,
        source,
      });

      this.broadcast({
        type: 'inbox.updated',
        action: 'added',
        batchId: saved.image.batchId,
        imageId: saved.image.id,
        source: saved.image.source,
        duplicate: saved.duplicate,
        targetAgentId,
        targetSessionId,
        targetSessionTitle,
        captureMode,
        copyToClipboard,
        autoSubmit,
        timestamp: Date.now(),
      });

      const res: UploadResponse = {
        ok: true,
        image: saved.image,
        duplicate: saved.duplicate,
      };
      return res;
    });

    // 5. Raw binary upload (Hardware / ESP32-S3 glasses reserved path)
    app.post('/api/upload/raw', async (req, reply) => {
      const body = req.body;
      if (!Buffer.isBuffer(body) || !body.length) {
        return reply.code(400).send({ ok: false, error: 'Expected non-empty binary image body' });
      }

      const sourceHeader = String(req.headers['x-aeye-source'] ?? 'glasses');
      const source: MediaSource =
        sourceHeader === 'miniprogram' || sourceHeader === 'desktop' ? sourceHeader : 'glasses';
      const batchHeader = req.headers['x-aeye-batch-id'];
      const batchId = typeof batchHeader === 'string' && batchHeader.trim() ? batchHeader.trim() : undefined;

      const saved = await this.inbox.saveImage({
        buffer: body,
        mimeType: String(req.headers['content-type'] ?? 'image/jpeg'),
        batchId,
        source,
      });

      this.broadcast({
        type: 'inbox.updated',
        action: 'added',
        batchId: saved.image.batchId,
        imageId: saved.image.id,
        source: saved.image.source,
        duplicate: saved.duplicate,
        timestamp: Date.now(),
      });

      let autoInjectTaskId: string | undefined;
      const autoHeader = String(req.headers['x-aeye-auto-inject'] ?? '').toLowerCase() === 'true';
      if (
        (autoHeader || this.config.autoInject.enabled) &&
        this.config.autoInject.agentId &&
        !saved.duplicate
      ) {
        const task = this.agents.startInjection({
          req: {
            agentId: this.config.autoInject.agentId,
            sessionId: this.config.autoInject.sessionId || 'new',
            imageIds: [saved.image.id],
            prompt: this.config.autoInject.prompt,
          },
          imagePaths: [saved.image.absolutePath],
          inboxDir: this.inbox.getInboxDir(),
          emit: (event) => this.broadcast(event),
        });
        autoInjectTaskId = task.taskId;
      }

      const res: UploadResponse = {
        ok: true,
        image: saved.image,
        duplicate: saved.duplicate,
        autoInjectTaskId,
      };
      return res;
    });

    // 6. List inbox batches
    app.get<{ Querystring: { date?: string; limit?: string } }>('/api/inbox', async (req) => {
      const limit = req.query.limit ? Number(req.query.limit) : 100;
      const { total, batches } = this.inbox.listBatches({
        date: req.query.date,
        limit: Number.isFinite(limit) ? limit : 100,
      });
      const res: InboxListResponse = {
        ok: true,
        inboxDir: this.inbox.getInboxDir(),
        total,
        batches,
      };
      return res;
    });

    // 7. Thumbnail & raw file download
    app.get<{ Params: { id: string } }>('/api/inbox/thumb/:id', async (req, reply) => {
      const thumbPath = await this.inbox.resolveThumbPath(req.params.id);
      if (!thumbPath || !fs.existsSync(thumbPath)) {
        return reply.code(404).send({ ok: false, error: 'Image not found' });
      }
      const data = fs.readFileSync(thumbPath);
      reply.header('Content-Type', 'image/jpeg');
      reply.header('Content-Length', data.length);
      reply.header('Cache-Control', 'public, max-age=3600');
      return reply.send(data);
    });

    app.get<{ Params: { id: string } }>('/api/inbox/raw/:id', async (req, reply) => {
      const img = this.inbox.getImage(req.params.id);
      if (!img || !fs.existsSync(img.absolutePath)) {
        return reply.code(404).send({ ok: false, error: 'Image not found' });
      }
      const stat = fs.statSync(img.absolutePath);
      reply.header('Content-Type', img.mimeType || 'image/jpeg');
      reply.header('Content-Length', stat.size);
      reply.header('Cache-Control', 'public, max-age=3600');
      return reply.send(fs.createReadStream(img.absolutePath));
    });

    // 8. Delete image
    app.delete<{ Params: { id: string } }>('/api/inbox/:id', async (req, reply) => {
      const deleted = this.inbox.deleteImage(req.params.id);
      if (!deleted) {
        return reply.code(404).send({ ok: false, error: 'Image not found' });
      }
      this.broadcast({
        type: 'inbox.updated',
        action: 'deleted',
        imageId: req.params.id,
        timestamp: Date.now(),
      });
      const res: DeleteImageResponse = { ok: true, deleted: true, id: req.params.id };
      return res;
    });

    // 9. Inject images into target Agent session
    app.post<{ Body: InjectRequest }>('/api/inject', async (req, reply) => {
      const body = req.body;
      if (!body || !body.agentId || !Array.isArray(body.imageIds)) {
        return reply
          .code(400)
          .send({ ok: false, error: 'Invalid inject payload: agentId and imageIds are required' });
      }

      if (!this.agents.getAdapter(body.agentId)) {
        return reply.code(400).send({ ok: false, error: `Unsupported agentId: ${body.agentId}` });
      }

      const images = this.inbox.getImagesByIds(body.imageIds);
      if (!images.length && !(body.prompt ?? '').trim()) {
        return reply
          .code(400)
          .send({ ok: false, error: 'No valid images found and prompt is empty' });
      }

      const task = this.agents.startInjection({
        req: body,
        imagePaths: images.map((i) => i.absolutePath),
        inboxDir: this.inbox.getInboxDir(),
        emit: (event) => this.broadcast(event),
      });

      const res: InjectResponse = {
        ok: true,
        taskId: task.taskId,
        agentId: task.agentId,
        sessionId: task.sessionId,
      };
      return reply.code(202).send(res);
    });

    // 10. Tasks query
    app.get('/api/tasks', async (): Promise<TaskListResponse> => ({
      ok: true,
      tasks: this.agents.listTasks(),
    }));

    app.get<{ Params: { taskId: string } }>('/api/tasks/:taskId', async (req, reply) => {
      const task = this.agents.getTask(req.params.taskId);
      if (!task) {
        return reply.code(404).send({ ok: false, error: 'Task not found' });
      }
      return { ok: true, task };
    });

    app.post<{ Params: { taskId: string } }>('/api/tasks/:taskId/stop', async (req, reply) => {
      const task = this.agents.getTask(req.params.taskId);
      if (!task) {
        return reply.code(404).send({ ok: false, error: 'Task not found' });
      }
      const stopped = this.agents.stopTask(req.params.taskId, (event) => this.broadcast(event));
      const res: StopTaskResponse = {
        ok: true,
        taskId: req.params.taskId,
        stopped,
      };
      return res;
    });

    await app.listen({ host: this.host, port: this.config.port });

    // Capture ephemeral port if caller requested port 0 (e.g., unit tests)
    const address = app.server.address();
    if (address && typeof address === 'object') {
      this.config.port = address.port;
    }

    // Attach WebSocket server on /ws
    const wss = new WebSocketServer({ noServer: true });
    app.server.on('upgrade', (request, socket, head) => {
      try {
        const parsed = new URL(request.url ?? '/', `http://${request.headers.host ?? 'localhost'}`);
        if (parsed.pathname !== '/ws') {
          socket.destroy();
          return;
        }
        const queryToken = parsed.searchParams.get('token');
        const authHeader = request.headers.authorization;
        const headerToken =
          typeof authHeader === 'string' && authHeader.toLowerCase().startsWith('bearer ')
            ? authHeader.slice(7).trim()
            : null;
        const token = queryToken || headerToken;

        if (!token || token !== this.config.token) {
          socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n');
          socket.destroy();
          return;
        }

        wss.handleUpgrade(request, socket, head, (ws) => {
          wss.emit('connection', ws, request);
        });
      } catch {
        socket.destroy();
      }
    });

    wss.on('connection', (ws, request) => {
      this.wsClients.add(ws);
      const parsed = new URL(request.url ?? '/', `http://${request.headers.host ?? 'localhost'}`);
      const role = parsed.searchParams.get('role');
      const isInternal = role === 'desktop';
      const meta: WsClientRecord = {
        id: crypto.randomBytes(6).toString('hex'),
        ip: normalizeIp(request.socket.remoteAddress),
        name: inferDeviceName(
          typeof request.headers['user-agent'] === 'string' ? request.headers['user-agent'] : undefined,
          parsed.searchParams.get('device')
        ),
        connectedAt: Date.now(),
        internal: isInternal,
      };
      this.wsMeta.set(ws, meta);

      const hello: ServerEvent = {
        type: 'connected',
        deviceName: this.config.deviceName,
        inboxDir: this.inbox.getInboxDir(),
        timestamp: Date.now(),
      };
      ws.send(JSON.stringify(hello));

      if (!isInternal) {
        console.log(`[WS] connected ${meta.name} (${meta.ip}) id=${meta.id}`);
        this.broadcast({
          type: 'clients.updated',
          connectedClients: this.getExternalClients().length,
          timestamp: Date.now(),
        });
      }

      ws.on('message', (raw) => {
        try {
          const msg = JSON.parse(raw.toString('utf8')) as ClientEvent;
          if (msg.type === 'ping') {
            const pong: ServerEvent = { type: 'pong', timestamp: Date.now() };
            ws.send(JSON.stringify(pong));
          }
        } catch {
          // ignore malformed messages
        }
      });

      ws.on('close', () => {
        const prev = this.wsMeta.get(ws);
        this.wsClients.delete(ws);
        this.wsMeta.delete(ws);
        if (prev && !prev.internal) {
          console.log(`[WS] disconnected ${prev.name} (${prev.ip}) id=${prev.id}`);
          this.broadcast({
            type: 'clients.updated',
            connectedClients: this.getExternalClients().length,
            timestamp: Date.now(),
          });
        }
      });
    });

    this.app = app;
    this.wss = wss;
    this.running = true;

    if (this.enableMdns) {
      this.mdns.start({ name: this.config.deviceName, port: this.config.port });
    }

    return { port: this.config.port, ips: getCandidateLanIps() };
  }

  async stop(): Promise<void> {
    this.mdns.stop();
    for (const ws of this.wsClients) {
      try {
        ws.close();
      } catch {
        // ignore
      }
    }
    this.wsClients.clear();

    if (this.wss) {
      this.wss.close();
      this.wss = null;
    }
    this.wsMeta.clear();

    if (this.app) {
      await this.app.close();
      this.app = null;
    }
    this.running = false;
  }
}
