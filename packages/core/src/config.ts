import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DEFAULT_AEYE_PORT, type AgentId } from '@aeye/protocol';

export interface AutoInjectConfig {
  enabled: boolean;
  agentId?: AgentId;
  sessionId?: string;
  prompt?: string;
}

export interface AeyeConfig {
  port: number;
  token: string;
  inboxDir: string;
  deviceName: string;
  autoInject: AutoInjectConfig;
}

export function getConfigDir(): string {
  return path.join(os.homedir(), '.aeye');
}

export function getConfigPath(): string {
  return path.join(getConfigDir(), 'config.json');
}

export function generateToken(): string {
  return crypto.randomBytes(16).toString('hex');
}

export function getDefaultInboxDir(): string {
  return path.join(os.homedir(), 'AeyeInbox');
}

export function loadOrCreateConfig(
  overrides?: Partial<AeyeConfig>,
  options?: { configPath?: string; persist?: boolean }
): AeyeConfig {
  const configPath = options?.configPath ?? getConfigPath();
  const persist = options?.persist ?? true;

  let existing: Partial<AeyeConfig> = {};
  if (fs.existsSync(configPath)) {
    try {
      existing = JSON.parse(fs.readFileSync(configPath, 'utf8')) as Partial<AeyeConfig>;
    } catch {
      existing = {};
    }
  }

  const config: AeyeConfig = {
    port: overrides?.port ?? existing.port ?? DEFAULT_AEYE_PORT,
    token: overrides?.token ?? existing.token ?? generateToken(),
    inboxDir: overrides?.inboxDir ?? existing.inboxDir ?? getDefaultInboxDir(),
    deviceName:
      overrides?.deviceName ?? existing.deviceName ?? os.hostname().replace(/\.local$/, ''),
    autoInject: overrides?.autoInject ?? existing.autoInject ?? { enabled: false },
  };

  if (persist) {
    saveConfig(config, configPath);
  }
  return config;
}

export function saveConfig(config: AeyeConfig, configPath = getConfigPath()): void {
  fs.mkdirSync(path.dirname(configPath), { recursive: true });
  const tmp = `${configPath}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(config, null, 2), 'utf8');
  fs.renameSync(tmp, configPath);
}
