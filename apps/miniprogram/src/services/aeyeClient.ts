import Taro from '@tarojs/taro';
import {
  decodePairingUri,
  type AgentId,
  type AgentInfo,
  type AgentListResponse,
  type AgentSession,
  type AgentSessionMessage,
  type AgentSessionMessagesResponse,
  type AgentSessionsResponse,
  type CaptureMode,
  type ClientEvent,
  type DeleteImageResponse,
  type HealthResponse,
  type InboxListResponse,
  type InjectRequest,
  type InjectResponse,
  type ServerEvent,
  type StopTaskResponse,
  type TaskListResponse,
  type TaskRecord,
  type UploadResponse,
} from '@aeye/protocol';

const STORAGE_CONN_KEY = 'aeye_connection_v1';
const STORAGE_TARGET_KEY = 'aeye_target_v1';
const STORAGE_CAPTURE_MODE_KEY = 'aeye_capture_mode_v1';
const STORAGE_COPY_CLIPBOARD_KEY = 'aeye_copy_clipboard_v1';
const STORAGE_WAIT_REPLY_KEY = 'aeye_wait_reply_v1';

export interface SavedConnection {
  host: string;
  port: number;
  token: string;
  deviceName: string;
  platform?: string;
  inboxDir?: string;
  candidateIps: string[];
  updatedAt: number;
}

export interface SelectedTarget {
  agentId: AgentId;
  sessionId: string; // existing ID or 'new'
  sessionTitle: string;
  cwd?: string;
}

export interface DiscoveredLanDevice {
  serviceName: string;
  ip: string;
  port: number;
}

export function loadSavedConnection(): SavedConnection | null {
  try {
    const raw = Taro.getStorageSync(STORAGE_CONN_KEY);
    if (!raw || typeof raw !== 'object') return null;
    const conn = raw as Partial<SavedConnection>;
    if (!conn.host || !conn.port || !conn.token) return null;
    return {
      host: conn.host,
      port: conn.port,
      token: conn.token,
      deviceName: conn.deviceName || conn.host,
      platform: conn.platform,
      inboxDir: conn.inboxDir,
      candidateIps: Array.isArray(conn.candidateIps) ? conn.candidateIps : [conn.host],
      updatedAt: conn.updatedAt || Date.now(),
    };
  } catch {
    return null;
  }
}

export function saveConnection(conn: SavedConnection): void {
  Taro.setStorageSync(STORAGE_CONN_KEY, conn);
}

export function clearConnection(): void {
  Taro.removeStorageSync(STORAGE_CONN_KEY);
  wsManager.disconnect();
}

export function loadSelectedTarget(): SelectedTarget {
  try {
    const raw = Taro.getStorageSync(STORAGE_TARGET_KEY);
    if (raw && typeof raw === 'object' && (raw as SelectedTarget).agentId) {
      return raw as SelectedTarget;
    }
  } catch {
    // ignore
  }
  return {
    agentId: 'antigravity',
    sessionId: 'new',
    sessionTitle: '新建会话',
  };
}

export function saveSelectedTarget(target: SelectedTarget): void {
  Taro.setStorageSync(STORAGE_TARGET_KEY, target);
}

export function loadCaptureMode(): CaptureMode {
  try {
    const raw = Taro.getStorageSync(STORAGE_CAPTURE_MODE_KEY);
    if (raw === 'save_only' || raw === 'inject_input' || raw === 'auto_send') {
      return raw;
    }
  } catch {
    // ignore
  }
  return 'inject_input';
}

export function saveCaptureMode(mode: CaptureMode): void {
  Taro.setStorageSync(STORAGE_CAPTURE_MODE_KEY, mode);
}

export function loadCopyToClipboard(): boolean {
  try {
    const raw = Taro.getStorageSync(STORAGE_COPY_CLIPBOARD_KEY);
    if (typeof raw === 'boolean') return raw;
  } catch {
    // ignore
  }
  return true;
}

export function saveCopyToClipboard(enabled: boolean): void {
  Taro.setStorageSync(STORAGE_COPY_CLIPBOARD_KEY, enabled);
}

export function loadWaitAgentReply(): boolean {
  try {
    const raw = Taro.getStorageSync(STORAGE_WAIT_REPLY_KEY);
    if (typeof raw === 'boolean') return raw;
  } catch {
    // ignore
  }
  return false;
}

export function saveWaitAgentReply(enabled: boolean): void {
  Taro.setStorageSync(STORAGE_WAIT_REPLY_KEY, enabled);
}

export function getBaseUrl(conn: Pick<SavedConnection, 'host' | 'port'>): string {
  return `http://${conn.host}:${conn.port}`;
}

export function buildImageUrl(conn: SavedConnection, relativeApiPath: string): string {
  const sep = relativeApiPath.includes('?') ? '&' : '?';
  return `${getBaseUrl(conn)}${relativeApiPath}${sep}token=${encodeURIComponent(conn.token)}`;
}

function formatWeChatErrMsg(errMsg: string, errno?: number): string {
  const lower = errMsg.toLowerCase();
  if (lower.includes('cancel')) {
    return errMsg;
  }
  if (lower.includes('timeout')) {
    return '连接超时，请确认手机与电脑在同一 Wi-Fi';
  }
  if (
    errno === 600001 ||
    lower.includes('local network') ||
    lower.includes('permission')
  ) {
    return '请开启微信「本地网络」权限后重试';
  }
  if (lower.startsWith('request:fail') || lower.startsWith('uploadfile:fail')) {
    return '无法连接电脑，请确认同一 Wi-Fi、本地网络权限及 19890 端口';
  }
  return errMsg;
}

/**
 * Extracts a human-readable error message from Error instances, strings, or
 * WeChat Mini Program `{ errMsg, errno }` rejection objects without ever yielding `[object Object]`.
 */
export function extractErrorMessage(err: unknown, fallback = '操作失败'): string {
  if (err instanceof Error) {
    const msg = err.message.trim();
    return msg && msg !== '[object Object]' ? msg : fallback;
  }
  if (typeof err === 'string') {
    const msg = err.trim();
    return msg && msg !== '[object Object]' ? msg : fallback;
  }
  if (err && typeof err === 'object') {
    const record = err as Record<string, unknown>;
    if (typeof record.errMsg === 'string' && record.errMsg.trim()) {
      const errno = typeof record.errno === 'number' ? record.errno : undefined;
      return formatWeChatErrMsg(record.errMsg.trim(), errno);
    }
    if ('error' in record && record.error != null) {
      return extractErrorMessage(record.error, fallback);
    }
    if ('message' in record && record.message != null) {
      return extractErrorMessage(record.message, fallback);
    }
  }
  return fallback;
}

function isH5LoopbackHost(): boolean {
  if (process.env.TARO_ENV !== 'h5' || typeof window === 'undefined') return false;
  const h = window.location.hostname;
  return h === 'localhost' || h === '127.0.0.1';
}

async function performTaroRequest<T>(
  host: string,
  port: number,
  token: string,
  path: string,
  options?: {
    method?: 'GET' | 'POST' | 'DELETE';
    data?: Record<string, unknown>;
    timeout?: number;
  }
): Promise<Taro.request.SuccessCallbackResult<T & { ok?: boolean; error?: string }>> {
  return await Taro.request<T & { ok?: boolean; error?: string }>({
    url: `${getBaseUrl({ host, port })}${path}`,
    method: options?.method ?? 'GET',
    data: options?.data,
    timeout: options?.timeout ?? 8000,
    header: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
  });
}

async function apiRequest<T>(
  conn: Pick<SavedConnection, 'host' | 'port' | 'token'>,
  path: string,
  options?: {
    method?: 'GET' | 'POST' | 'DELETE';
    data?: Record<string, unknown>;
    timeout?: number;
  }
): Promise<T> {
  let res: Taro.request.SuccessCallbackResult<T & { ok?: boolean; error?: string }>;
  try {
    res = await performTaroRequest<T>(conn.host, conn.port, conn.token, path, options);
  } catch (err) {
    if (isH5LoopbackHost() && conn.host !== '127.0.0.1') {
      try {
        res = await performTaroRequest<T>('127.0.0.1', conn.port, conn.token, path, options);
        const saved = loadSavedConnection();
        if (saved && saved.host === conn.host && saved.port === conn.port) {
          const updated = { ...saved, host: '127.0.0.1', updatedAt: Date.now() };
          saveConnection(updated);
          wsManager.connect(updated);
        }
      } catch (fallbackErr) {
        const msg = extractErrorMessage(fallbackErr, '网络请求失败');
        throw new Error(
          /failed to fetch/i.test(msg)
            ? `无法连接电脑端服务（请确认 Aeye 已运行且 ${conn.port} 端口可达）`
            : msg
        );
      }
    } else {
      const msg = extractErrorMessage(err, '网络请求失败');
      throw new Error(
        /failed to fetch/i.test(msg)
          ? `无法连接电脑端服务（请确认 Aeye 已运行且 ${conn.port} 端口可达）`
          : msg
      );
    }
  }

  if (res.statusCode === 401) {
    throw new Error('密钥已失效，请在电脑端重新扫码配对');
  }
  if (res.statusCode < 200 || res.statusCode >= 300) {
    const fallback = `请求失败 (${res.statusCode})`;
    const errMsg =
      res.data && typeof res.data === 'object' && 'error' in res.data
        ? extractErrorMessage(res.data.error, fallback)
        : fallback;
    throw new Error(errMsg);
  }
  return res.data;
}

export async function checkHealth(
  host: string,
  port: number,
  token: string,
  timeout = 2500
): Promise<HealthResponse> {
  return await apiRequest<HealthResponse>({ host, port, token }, '/api/health', { timeout });
}

/**
 * Concurrently probes all candidate LAN IPs from QR payload and binds to the first reachable host.
 */
export async function pairFromUri(rawUri: string): Promise<SavedConnection> {
  const parsed = decodePairingUri(rawUri);
  if (!parsed) {
    throw new Error('无效的 Aeye 配对码，请扫描 PC 桌面端显示的二维码');
  }

  return await probeAndSaveConnection({
    ips: parsed.ips,
    port: parsed.port,
    token: parsed.token,
    fallbackName: parsed.name,
  });
}

/**
 * On H5 debugging builds, supports auto-pairing via URL query parameters:
 * - `?pair=aeye://pair?...`
 * - `?ips=...&port=...&token=...`
 * - `?host=...&port=...&token=...`
 */
export async function tryPairFromUrlParams(): Promise<SavedConnection | null> {
  if (process.env.TARO_ENV !== 'h5' || typeof window === 'undefined') {
    return null;
  }

  try {
    const hash = window.location.hash || '';
    const hashQueryIdx = hash.indexOf('?');
    const hashQuery = hashQueryIdx >= 0 ? hash.slice(hashQueryIdx + 1) : '';
    const searchQuery = window.location.search.startsWith('?')
      ? window.location.search.slice(1)
      : window.location.search;

    const params = new URLSearchParams(searchQuery);
    if (hashQuery) {
      const hashParams = new URLSearchParams(hashQuery);
      hashParams.forEach((value, key) => {
        if (!params.has(key)) params.set(key, value);
      });
    }

    const pairParam = params.get('pair')?.trim();
    const ipsParam = params.get('ips')?.trim();
    const hostParam = params.get('host')?.trim();
    const tokenParam = params.get('token')?.trim();
    const portNum = Number(params.get('port') || '19890');
    const nameParam = params.get('name')?.trim();

    if (!pairParam && !(tokenParam && (ipsParam || hostParam))) {
      return null;
    }

    // Remove sensitive pairing parameters from URL bar once captured
    const sensitiveKeys = ['pair', 'token', 'ips', 'host', 'port', 'v', 'name'];
    const cleanSearch = new URLSearchParams(searchQuery);
    for (const k of sensitiveKeys) cleanSearch.delete(k);
    const nextSearch = cleanSearch.toString() ? `?${cleanSearch.toString()}` : '';

    let nextHash = hash;
    if (hashQueryIdx >= 0) {
      const hashPath = hash.slice(0, hashQueryIdx);
      const cleanHashParams = new URLSearchParams(hashQuery);
      for (const k of sensitiveKeys) cleanHashParams.delete(k);
      const nextHashQuery = cleanHashParams.toString() ? `?${cleanHashParams.toString()}` : '';
      nextHash = `${hashPath}${nextHashQuery}`;
    }

    window.history.replaceState(
      null,
      '',
      `${window.location.pathname}${nextSearch}${nextHash}`
    );

    if (pairParam) {
      return await pairFromUri(pairParam);
    }

    const ips = ipsParam
      ? ipsParam
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean)
      : hostParam
        ? [hostParam]
        : [];

    if (!ips.length || !tokenParam || !Number.isInteger(portNum) || portNum < 1 || portNum > 65535) {
      return null;
    }

    return await probeAndSaveConnection({
      ips,
      port: portNum,
      token: tokenParam,
      fallbackName: nameParam,
    });
  } catch {
    return null;
  }
}

/**
 * In local H5 dev server (`localhost` / `127.0.0.1`), fetches pairing info from the
 * loopback-only `/__aeye_dev_pair` middleware so debugging requires zero manual token entry.
 */
export async function tryPairFromDevServer(): Promise<SavedConnection | null> {
  if (
    process.env.TARO_ENV !== 'h5' ||
    process.env.NODE_ENV !== 'development' ||
    !isH5LoopbackHost() ||
    typeof fetch !== 'function'
  ) {
    return null;
  }

  try {
    const res = await fetch('/__aeye_dev_pair', { cache: 'no-store' });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      ok?: boolean;
      ips?: string[];
      port?: number;
      token?: string;
      name?: string;
    };
    if (!data.ok || !data.token || !data.port || !Array.isArray(data.ips) || !data.ips.length) {
      return null;
    }
    return await probeAndSaveConnection({
      ips: data.ips,
      port: data.port,
      token: data.token,
      fallbackName: data.name,
    });
  } catch {
    return null;
  }
}

export async function probeAndSaveConnection(params: {
  ips: string[];
  port: number;
  token: string;
  fallbackName?: string;
}): Promise<SavedConnection> {
  const rawIps = params.ips.map((s) => s.trim()).filter(Boolean);
  const uniqueIps = Array.from(
    new Set(isH5LoopbackHost() ? ['127.0.0.1', ...rawIps] : rawIps)
  );
  if (!uniqueIps.length) {
    throw new Error('未提供有效的局域网 IP 地址');
  }

  let winner: { ip: string; health: HealthResponse } | null = null;
  let lastError = '无法连接到电脑，请确认在同一 Wi-Fi 并已开启本地网络权限';

  // Race probes manually so we work cleanly across all WeChat Mini Program runtimes
  const results = await Promise.all(
    uniqueIps.map(async (ip) => {
      try {
        const health = await checkHealth(ip, params.port, params.token, 2500);
        return { ip, health, error: null as string | null };
      } catch (err) {
        return {
          ip,
          health: null as HealthResponse | null,
          error: extractErrorMessage(err, ''),
        };
      }
    })
  );

  for (const item of results) {
    if (item.health) {
      winner = { ip: item.ip, health: item.health };
      break;
    }
    if (item.error) lastError = item.error;
  }

  if (!winner) {
    throw new Error(lastError);
  }

  const conn: SavedConnection = {
    host: winner.ip,
    port: params.port,
    token: params.token,
    deviceName: winner.health.deviceName || params.fallbackName || winner.ip,
    platform: winner.health.platform,
    inboxDir: winner.health.inboxDir,
    candidateIps: uniqueIps,
    updatedAt: Date.now(),
  };

  saveConnection(conn);
  wsManager.connect(conn);
  return conn;
}

export async function fetchAgents(conn: SavedConnection): Promise<AgentInfo[]> {
  const res = await apiRequest<AgentListResponse>(conn, '/api/agents');
  return res.agents ?? [];
}

export async function fetchSessions(
  conn: SavedConnection,
  agentId: AgentId,
  limit = 20
): Promise<AgentSession[]> {
  const res = await apiRequest<AgentSessionsResponse>(
    conn,
    `/api/agents/${encodeURIComponent(agentId)}/sessions?limit=${limit}`
  );
  return res.sessions ?? [];
}

export async function fetchSessionMessages(
  conn: SavedConnection,
  agentId: AgentId,
  sessionId: string,
  limit = 60
): Promise<AgentSessionMessage[]> {
  if (!sessionId || sessionId === 'new') return [];
  const res = await apiRequest<AgentSessionMessagesResponse>(
    conn,
    `/api/agents/${encodeURIComponent(agentId)}/sessions/${encodeURIComponent(sessionId)}/messages?limit=${limit}`
  );
  return res.messages ?? [];
}

export async function stopTask(
  conn: SavedConnection,
  taskId: string
): Promise<StopTaskResponse> {
  return await apiRequest<StopTaskResponse>(conn, `/api/tasks/${encodeURIComponent(taskId)}/stop`, {
    method: 'POST',
    data: {},
  });
}

export async function fetchInbox(conn: SavedConnection, limit = 80): Promise<InboxListResponse> {
  return await apiRequest<InboxListResponse>(conn, `/api/inbox?limit=${limit}`);
}

export async function deleteInboxImage(
  conn: SavedConnection,
  imageId: string
): Promise<DeleteImageResponse> {
  return await apiRequest<DeleteImageResponse>(conn, `/api/inbox/${encodeURIComponent(imageId)}`, {
    method: 'DELETE',
  });
}

export async function injectImages(
  conn: SavedConnection,
  payload: InjectRequest
): Promise<InjectResponse> {
  return await apiRequest<InjectResponse>(conn, '/api/inject', {
    method: 'POST',
    data: payload as unknown as Record<string, unknown>,
    timeout: 15000,
  });
}

export async function fetchTasks(conn: SavedConnection): Promise<TaskRecord[]> {
  const res = await apiRequest<TaskListResponse>(conn, '/api/tasks');
  return res.tasks ?? [];
}

export async function fetchTaskDetail(
  conn: SavedConnection,
  taskId: string
): Promise<TaskRecord | null> {
  const res = await apiRequest<{ ok: boolean; task?: TaskRecord }>(
    conn,
    `/api/tasks/${encodeURIComponent(taskId)}`
  );
  return res.task ?? null;
}

export async function uploadLocalImage(
  conn: SavedConnection,
  filePath: string,
  batchId?: string,
  target?: Pick<SelectedTarget, 'agentId' | 'sessionId' | 'sessionTitle'>,
  captureMode?: CaptureMode,
  copyToClipboard?: boolean,
  autoSubmit?: boolean
): Promise<UploadResponse> {
  const formData: Record<string, string> = { source: 'miniprogram' };
  const queryParts: string[] = [];
  if (batchId) {
    formData.batchId = batchId;
    queryParts.push(`batchId=${encodeURIComponent(batchId)}`);
  }
  if (target?.agentId) {
    formData.agentId = target.agentId;
    queryParts.push(`agentId=${encodeURIComponent(target.agentId)}`);
  }
  if (target?.sessionId) {
    formData.sessionId = target.sessionId;
    queryParts.push(`sessionId=${encodeURIComponent(target.sessionId)}`);
  }
  if (target?.sessionTitle) {
    formData.sessionTitle = target.sessionTitle;
    queryParts.push(`sessionTitle=${encodeURIComponent(target.sessionTitle)}`);
  }
  if (captureMode) {
    formData.captureMode = captureMode;
    queryParts.push(`captureMode=${encodeURIComponent(captureMode)}`);
  }
  if (typeof copyToClipboard === 'boolean') {
    const flag = copyToClipboard ? '1' : '0';
    formData.copyToClipboard = flag;
    queryParts.push(`copyToClipboard=${flag}`);
  }
  if (typeof autoSubmit === 'boolean') {
    const flag = autoSubmit ? '1' : '0';
    formData.autoSubmit = flag;
    queryParts.push(`autoSubmit=${flag}`);
  }

  const qs = queryParts.length ? `?${queryParts.join('&')}` : '';
  let res: Taro.uploadFile.SuccessCallbackResult;
  try {
    const uploadOptions: Taro.uploadFile.Option & { withCredentials?: boolean } = {
      url: `${getBaseUrl(conn)}/api/upload${qs}`,
      filePath,
      name: 'file',
      formData,
      header: {
        Authorization: `Bearer ${conn.token}`,
      },
      timeout: 30000,
    };
    if (process.env.TARO_ENV === 'h5') {
      uploadOptions.withCredentials = false;
    }
    res = await Taro.uploadFile(uploadOptions);
  } catch (err) {
    throw new Error(extractErrorMessage(err, '上传失败'));
  }

  if (res.statusCode === 401) {
    throw new Error('密钥已失效，请重新扫码配对');
  }
  if (res.statusCode < 200 || res.statusCode >= 300) {
    throw new Error(`上传失败 (${res.statusCode})`);
  }

  const parsed = JSON.parse(res.data) as UploadResponse & { error?: string };
  if (!parsed.ok) {
    throw new Error(parsed.error || '上传返回异常');
  }
  return parsed;
}

/**
 * Discovers Aeye PC instances on the same Wi-Fi via WeChat mDNS API.
 */
export function discoverLanDevices(durationMs = 4000): Promise<DiscoveredLanDevice[]> {
  return new Promise((resolve) => {
    const found = new Map<string, DiscoveredLanDevice>();

    const onFound = (res: { serviceName?: string; ip?: string; port?: number }) => {
      if (res.ip && res.port) {
        const key = `${res.ip}:${res.port}`;
        found.set(key, {
          serviceName: res.serviceName || `Aeye (${res.ip})`,
          ip: res.ip,
          port: res.port,
        });
      }
    };

    const cleanup = () => {
      try {
        Taro.offLocalServiceFound(onFound as never);
        Taro.stopLocalServiceDiscovery();
      } catch {
        // ignore unsupported platform error
      }
      resolve(Array.from(found.values()));
    };

    try {
      Taro.onLocalServiceFound(onFound as never);
      const discoveryOption: Taro.startLocalServiceDiscovery.Option & { serviceType: string } = {
        serviceType: '_aeye._tcp.',
        fail: () => {
          cleanup();
        },
      };
      Taro.startLocalServiceDiscovery(discoveryOption);
      setTimeout(cleanup, durationMs);
    } catch {
      resolve([]);
    }
  });
}

type EventListener = (event: ServerEvent) => void;

class AeyeWsManager {
  private task: Taro.SocketTask | null = null;
  private activeUrl: string | null = null;
  private isOpen = false;
  private isConnecting = false;
  private lastConn: SavedConnection | null = null;
  private listeners = new Set<EventListener>();
  private heartbeatTimer: ReturnType<typeof setInterval> | null = null;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private watchedTarget: { agentId: AgentId; sessionId: string } | null = null;

  subscribe(listener: EventListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private sendClientEvent(event: ClientEvent): void {
    if (!this.task || !this.isOpen) return;
    try {
      this.task.send({ data: JSON.stringify(event) });
    } catch {
      // ignore send errors on closing sockets
    }
  }

  watchSession(agentId: AgentId | null, sessionId: string | null): void {
    const next =
      agentId && sessionId && sessionId !== 'new' ? { agentId, sessionId } : null;
    const unchanged =
      (this.watchedTarget === null && next === null) ||
      (this.watchedTarget !== null &&
        next !== null &&
        this.watchedTarget.agentId === next.agentId &&
        this.watchedTarget.sessionId === next.sessionId);
    if (unchanged) return;
    this.watchedTarget = next;
    this.sendClientEvent({
      type: 'session.watch',
      agentId: next?.agentId ?? null,
      sessionId: next?.sessionId ?? null,
    });
  }

  connect(conn: SavedConnection): void {
    this.lastConn = conn;
    const url = `ws://${conn.host}:${conn.port}/ws?token=${encodeURIComponent(conn.token)}`;
    if (this.task && this.activeUrl === url && (this.isOpen || this.isConnecting)) {
      return;
    }
    this.disconnectSocketOnly();
    this.activeUrl = url;
    this.isConnecting = true;

    const socketOption: Taro.connectSocket.Option & { timeout?: number } = {
      url,
      timeout: 6000,
    };
    void Taro.connectSocket(socketOption)
      .then((socketTask) => {
        if (this.activeUrl !== url) {
          try {
            socketTask.close({});
          } catch {
            // ignore stale socket
          }
          return;
        }
        this.task = socketTask;

        socketTask.onOpen(() => {
          this.isConnecting = false;
          this.isOpen = true;
          this.startHeartbeat();
          if (this.watchedTarget) {
            this.sendClientEvent({
              type: 'session.watch',
              agentId: this.watchedTarget.agentId,
              sessionId: this.watchedTarget.sessionId,
            });
          }
        });

        socketTask.onMessage((msg) => {
          if (typeof msg.data !== 'string') return;
          try {
            const parsed = JSON.parse(msg.data) as ServerEvent;
            for (const fn of this.listeners) {
              try {
                fn(parsed);
              } catch {
                // isolate subscriber error
              }
            }
          } catch {
            // ignore non-JSON frames
          }
        });

        socketTask.onClose(() => {
          this.stopHeartbeat();
          if (this.task === socketTask) {
            this.task = null;
            this.activeUrl = null;
            this.isOpen = false;
            this.isConnecting = false;
            this.scheduleReconnect();
          }
        });

        socketTask.onError(() => {
          this.stopHeartbeat();
          if (this.task === socketTask) {
            this.task = null;
            this.activeUrl = null;
            this.isOpen = false;
            this.isConnecting = false;
            this.scheduleReconnect();
          }
        });
      })
      .catch(() => {
        this.activeUrl = null;
        this.isOpen = false;
        this.isConnecting = false;
        this.scheduleReconnect();
      });
  }

  private scheduleReconnect(): void {
    if (!this.lastConn || this.reconnectTimer) return;
    const targetConn = this.lastConn;
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      if (this.lastConn) {
        this.connect(targetConn);
      }
    }, 2000);
  }

  private disconnectSocketOnly(): void {
    this.stopHeartbeat();
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    this.isOpen = false;
    this.isConnecting = false;
    if (this.task) {
      try {
        this.task.close({});
      } catch {
        // ignore
      }
      this.task = null;
    }
    this.activeUrl = null;
  }

  disconnect(): void {
    this.lastConn = null;
    this.watchedTarget = null;
    this.disconnectSocketOnly();
  }

  private startHeartbeat(): void {
    this.stopHeartbeat();
    this.heartbeatTimer = setInterval(() => {
      if (this.task) {
        try {
          this.task.send({ data: JSON.stringify({ type: 'ping' }) });
        } catch {
          // ignore
        }
      }
    }, 20000);
  }

  private stopHeartbeat(): void {
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
  }
}

export const wsManager = new AeyeWsManager();
