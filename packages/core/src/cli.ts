#!/usr/bin/env node
import QRCode from 'qrcode';
import { previewLogText } from './adapters/types.js';
import { AeyeCoreServer } from './server.js';

async function main() {
  const portEnv = process.env.AEYE_PORT ? Number(process.env.AEYE_PORT) : undefined;
  const adminToken = process.env.AEYE_ADMIN_TOKEN?.trim() || undefined;
  const isSidecar = process.env.AEYE_SIDECAR === '1';

  const server = new AeyeCoreServer({
    configOverrides: portEnv ? { port: portEnv } : undefined,
    adminToken,
  });

  const { port, ips } = await server.start();
  const status = await server.getStatusSnapshot();
  const agents = await server.getAgentRegistry().listAgents();

  if (isSidecar) {
    // Machine-readable readiness signal for Tauri desktop shell
    console.log(
      `AEYE_CORE_READY ${JSON.stringify({ port: status.port, token: status.token })}`
    );
    console.log(
      `[Core] listening port=${status.port} ips=[${ips.join(', ') || 'none'}] inbox=${status.inboxDir}`
    );
    console.log(
      `[Core] agents: ${agents.map((a) => `${a.id}=${a.available ? `ready(${a.sessionCount ?? 0})` : 'missing'}`).join(' ')}`
    );
  } else {
    console.log('\n========================================');
    console.log('  Aeye Core Bridge (LAN Mode)');
    console.log('========================================');
    console.log(`Device   : ${status.deviceName} (${status.platform})`);
    console.log(`Port     : ${port}`);
    console.log(`LAN IPs  : ${ips.join(', ') || 'none'}`);
    console.log(`Inbox    : ${status.inboxDir}`);
    console.log(`Token    : ${status.token}`);
    console.log(`Pair URI : ${status.pairingUri}`);
    console.log('\nDetected Agents:');
    for (const a of agents) {
      console.log(
        `  - ${a.name} (${a.id}): ${a.available ? `READY (${a.sessionCount ?? 0} sessions)` : `NOT FOUND (${a.reason ?? ''})`}`
      );
    }
    console.log('\nScan QR Code with Aeye Mini Program:');
    const ascii = await QRCode.toString(status.pairingUri, { type: 'terminal', small: true });
    console.log(ascii);
  }

  const deltaBuffers = new Map<string, { text: string; lastFlush: number }>();
  const flushDelta = (taskId: string) => {
    const entry = deltaBuffers.get(taskId);
    if (!entry || !entry.text) return;
    const preview = previewLogText(entry.text, 120);
    if (preview) {
      console.log(`[Task] delta ${taskId} +${entry.text.length}c: "${preview}"`);
    }
    entry.text = '';
    entry.lastFlush = Date.now();
  };

  server.onEvent((evt) => {
    if (evt.type === 'inbox.updated') {
      console.log(
        `[Inbox] ${evt.action} image=${evt.imageId} dup=${Boolean(evt.duplicate)} agent=${evt.targetAgentId ?? '-'} mode=${evt.captureMode ?? '-'}`
      );
    } else if (evt.type === 'clients.updated') {
      console.log(`[WS] clients=${evt.connectedClients}`);
    } else if (evt.type === 'task.started') {
      console.log(
        `[Task] started ${evt.taskId} -> ${evt.agentId} (${evt.sessionId}) images=${evt.imageCount} prompt="${previewLogText(evt.prompt, 80)}"`
      );
    } else if (evt.type === 'task.delta') {
      const now = Date.now();
      const entry = deltaBuffers.get(evt.taskId) ?? { text: '', lastFlush: now };
      entry.text += evt.text;
      deltaBuffers.set(evt.taskId, entry);
      if (entry.text.length >= 120 || now - entry.lastFlush >= 600) {
        flushDelta(evt.taskId);
      }
    } else if (evt.type === 'task.completed') {
      flushDelta(evt.taskId);
      deltaBuffers.delete(evt.taskId);
      console.log(
        `[Task] completed ${evt.taskId} session=${evt.sessionId} len=${evt.finalText.length} preview="${previewLogText(evt.finalText, 100)}"`
      );
    } else if (evt.type === 'task.stopped') {
      flushDelta(evt.taskId);
      deltaBuffers.delete(evt.taskId);
      console.log(`[Task] stopped ${evt.taskId} (${evt.agentId})`);
    } else if (evt.type === 'task.error') {
      flushDelta(evt.taskId);
      deltaBuffers.delete(evt.taskId);
      console.error(`[Task] error ${evt.taskId}: ${evt.message}`);
    }
  });

  let stopping = false;
  const shutdown = async () => {
    if (stopping) return;
    stopping = true;
    console.log('\nStopping Aeye Core...');
    await server.stop();
    process.exit(0);
  };

  process.on('SIGINT', () => void shutdown());
  process.on('SIGTERM', () => void shutdown());

  if (isSidecar) {
    // Exit automatically if the parent desktop process closes stdin (e.g. crash/SIGKILL)
    process.stdin.resume();
    process.stdin.on('end', () => void shutdown());
    process.stdin.on('close', () => void shutdown());
  }
}

void main();
