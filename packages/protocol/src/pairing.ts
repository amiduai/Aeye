export const PROTOCOL_VERSION = 1 as const;
export const DEFAULT_AEYE_PORT = 19890;
export const MDNS_SERVICE_TYPE = 'aeye';

export interface PairingPayload {
  v: number;
  ips: string[];
  port: number;
  token: string;
  name: string;
}

export interface HealthResponse {
  ok: true;
  protocolVersion: number;
  version: string;
  deviceName: string;
  platform: string;
  port: number;
  inboxDir: string;
}

/**
 * Pure JS query encoder/decoder so @aeye/protocol works across Node, Electron, Web,
 * and WeChat Mini Program runtimes without relying on global URLSearchParams.
 */
export function encodePairingUri(payload: PairingPayload): string {
  const entries: Array<[string, string]> = [
    ['v', String(payload.v)],
    ['ips', payload.ips.join(',')],
    ['port', String(payload.port)],
    ['token', payload.token],
    ['name', payload.name],
  ];
  const query = entries
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`)
    .join('&');
  return `aeye://pair?${query}`;
}

export function decodePairingUri(uri: string): PairingPayload | null {
  try {
    const trimmed = uri.trim();
    let query = '';
    if (trimmed.startsWith('aeye://pair?')) {
      query = trimmed.slice('aeye://pair?'.length);
    } else if (/^(?:v=\d+&)?ips=/.test(trimmed) && trimmed.includes('token=')) {
      query = trimmed;
    } else {
      return null;
    }
    const map: Record<string, string> = {};
    for (const part of query.split('&')) {
      if (!part) continue;
      const eq = part.indexOf('=');
      if (eq === -1) continue;
      const key = decodeURIComponent(part.slice(0, eq).replace(/\+/g, ' '));
      const val = decodeURIComponent(part.slice(eq + 1).replace(/\+/g, ' '));
      map[key] = val;
    }

    const ipsRaw = map.ips || '';
    const ips = ipsRaw
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const port = Number(map.port);
    const token = (map.token || '').trim();
    const name = (map.name || 'Aeye PC').trim();
    const v = Number(map.v || '1');

    if (!ips.length || !Number.isInteger(port) || port < 1024 || port > 65535 || !token) {
      return null;
    }

    return { v, ips, port, token, name };
  } catch {
    return null;
  }
}
