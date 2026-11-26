import os from 'node:os';
import { Bonjour, type Service } from 'bonjour-service';
import { MDNS_SERVICE_TYPE } from '@aeye/protocol';

const VIRTUAL_IFACE_PATTERN =
  /^(utun|tun|tap|lo|docker|br-|veth|vmnet|vboxnet|tailscale|wg|bridge|awdl|llw|anpi|feth)/i;

function scoreInterface(ifaceName: string, address: string): number {
  let score = 0;

  // Exclude / heavily penalize virtual / tunnel interfaces
  if (VIRTUAL_IFACE_PATTERN.test(ifaceName)) {
    score -= 100;
  }

  // Prefer Wi-Fi / primary Ethernet names on macOS, Linux, Windows
  if (/^(en0|wlan0|wi-?fi|ethernet|eth0)$/i.test(ifaceName)) {
    score += 60;
  } else if (/^(en\d+|wl|eth)/i.test(ifaceName)) {
    score += 30;
  }

  // Prefer RFC1918 LAN ranges; penalize CGNAT (Tailscale 100.64.x.x), benchmark (198.18.x.x), link-local (169.254.x.x)
  if (address.startsWith('192.168.')) {
    score += 50;
  } else if (address.startsWith('10.')) {
    score += 35;
  } else if (/^172\.(1[6-9]|2\d|3[0-1])\./.test(address)) {
    score += 25;
  } else if (address.startsWith('198.18.') || address.startsWith('198.19.')) {
    // Proxy / Clash TUN fake-ip range
    score -= 200;
  } else if (address.startsWith('100.')) {
    // CGNAT / Tailscale
    score -= 80;
  } else if (address.startsWith('169.254.')) {
    score -= 200;
  }

  return score;
}

/**
 * Returns prioritized local LAN IPv4 addresses (non-internal), best Wi-Fi/LAN candidate first.
 */
export function getCandidateLanIps(): string[] {
  const ifaces = os.networkInterfaces();
  const candidates: Array<{ address: string; score: number }> = [];

  for (const [name, list] of Object.entries(ifaces)) {
    if (!list) continue;
    for (const item of list) {
      const isIPv4 = item.family === 'IPv4' || (item.family as unknown) === 4;
      if (!isIPv4 || item.internal) continue;
      if (item.address === '127.0.0.1' || item.address.startsWith('169.254.')) continue;
      const score = scoreInterface(name, item.address);
      if (score <= -150) continue; // drop Clash fake-ip / link-local
      candidates.push({ address: item.address, score });
    }
  }

  candidates.sort((a, b) => b.score - a.score);
  const seen = new Set<string>();
  const unique: string[] = [];
  for (const c of candidates) {
    if (!seen.has(c.address)) {
      seen.add(c.address);
      unique.push(c.address);
    }
  }
  return unique;
}

export class MdnsBroadcaster {
  private bonjour: Bonjour | null = null;
  private service: Service | null = null;

  start(options: { name: string; port: number }): void {
    this.stop();
    try {
      this.bonjour = new Bonjour();
      this.service = this.bonjour.publish({
        name: `Aeye-${options.name}`.slice(0, 60),
        type: MDNS_SERVICE_TYPE,
        port: options.port,
        txt: {
          v: '1',
          device: options.name,
        },
      });
    } catch {
      // mDNS is a convenience layer; QR pairing remains the primary path
      this.stop();
    }
  }

  stop(): void {
    try {
      this.service?.stop?.();
      this.bonjour?.unpublishAll?.();
      this.bonjour?.destroy?.();
    } catch {
      // ignore teardown errors
    } finally {
      this.service = null;
      this.bonjour = null;
    }
  }
}
