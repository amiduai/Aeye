#!/usr/bin/env node
import QRCode from 'qrcode';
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

  server.onEvent((evt) => {
    if (evt.type === 'inbox.updated') {
      console.log(`[Inbox] ${evt.action} image=${evt.imageId} duplicate=${Boolean(evt.duplicate)}`);
    } else if (evt.type === 'task.started') {
      console.log(`[Task] started ${evt.taskId} -> ${evt.agentId} (${evt.sessionId})`);
    } else if (evt.type === 'task.completed') {
      console.log(`[Task] completed ${evt.taskId}`);
    } else if (evt.type === 'task.error') {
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
