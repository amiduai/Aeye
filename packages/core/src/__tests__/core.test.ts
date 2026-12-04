import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import sharp from 'sharp';
import WebSocket from 'ws';
import { decodePairingUri, type ServerEvent } from '@aeye/protocol';
import { AeyeCoreServer } from '../server.js';

test('AeyeCoreServer end-to-end LAN API, deduplication, hardware raw upload, and WS events', async () => {
  const tmpInbox = fs.mkdtempSync(path.join(os.tmpdir(), 'aeye-test-inbox-'));
  const server = new AeyeCoreServer({
    host: '127.0.0.1',
    enableMdns: false,
    persistConfig: false,
    configOverrides: {
      port: 0,
      inboxDir: tmpInbox,
      deviceName: 'Test-Mac',
    },
  });

  try {
    await server.start();
    const status = await server.getStatusSnapshot();
    assert.equal(status.running, true);
    assert.ok(status.port > 0);
    assert.ok(status.token.length >= 16);

    // 1. Pairing URI roundtrip
    const parsedPair = decodePairingUri(status.pairingUri);
    assert.ok(parsedPair);
    assert.equal(parsedPair.port, status.port);
    assert.equal(parsedPair.token, status.token);

    const baseUrl = `http://127.0.0.1:${status.port}`;
    const authHeaders = { Authorization: `Bearer ${status.token}` };

    // 2. Unauthorized rejected
    const unauth = await fetch(`${baseUrl}/api/health`);
    assert.equal(unauth.status, 401);

    // Internal endpoints disabled when adminToken is omitted
    const internalDisabled = await fetch(`${baseUrl}/internal/status`);
    assert.equal(internalDisabled.status, 404);

    // 3. Health check
    const healthRes = await fetch(`${baseUrl}/api/health`, { headers: authHeaders });
    assert.equal(healthRes.status, 200);
    const health = (await healthRes.json()) as { ok: boolean; inboxDir: string };
    assert.equal(health.ok, true);
    assert.equal(health.inboxDir, path.resolve(tmpInbox));

    // 4. Agents detection & sessions
    const agentsRes = await fetch(`${baseUrl}/api/agents`, { headers: authHeaders });
    assert.equal(agentsRes.status, 200);
    const agentsBody = (await agentsRes.json()) as {
      ok: boolean;
      agents: Array<{ id: string; available: boolean }>;
    };
    assert.equal(agentsBody.ok, true);
    assert.equal(agentsBody.agents.length, 4);
    assert.ok(agentsBody.agents.some((a) => a.id === 'claude'));

    for (const agent of agentsBody.agents) {
      const sessRes = await fetch(`${baseUrl}/api/agents/${agent.id}/sessions?limit=5`, {
        headers: authHeaders,
      });
      assert.equal(sessRes.status, 200);
    }

    // 5. Connect WebSocket and listen for inbox.updated
    const wsEvents: ServerEvent[] = [];
    const ws = new WebSocket(`ws://127.0.0.1:${status.port}/ws?token=${status.token}`);
    ws.on('message', (data) => {
      wsEvents.push(JSON.parse(data.toString()) as ServerEvent);
    });
    await new Promise<void>((resolve, reject) => {
      ws.once('open', () => resolve());
      ws.once('error', reject);
    });

    // 6. Multipart upload + MD5 deduplication
    const sampleJpg = await sharp({
      create: { width: 640, height: 480, channels: 3, background: { r: 24, g: 128, b: 220 } },
    })
      .jpeg({ quality: 85 })
      .toBuffer();

    const makeForm = () => {
      const form = new FormData();
      form.append('batchId', 'batch_test_01');
      form.append('source', 'miniprogram');
      form.append('file', new Blob([new Uint8Array(sampleJpg)], { type: 'image/jpeg' }), 'shot.jpg');
      return form;
    };

    const up1Res = await fetch(`${baseUrl}/api/upload`, {
      method: 'POST',
      headers: authHeaders,
      body: makeForm(),
    });
    assert.equal(up1Res.status, 200);
    const up1 = (await up1Res.json()) as {
      ok: boolean;
      duplicate: boolean;
      image: {
        id: string;
        date: string;
        width?: number;
        height?: number;
        filename: string;
        relativePath: string;
        absolutePath: string;
      };
    };
    assert.equal(up1.ok, true);
    assert.equal(up1.duplicate, false);
    assert.equal(up1.image.width, 640);
    assert.equal(up1.image.height, 480);
    assert.equal(fs.existsSync(up1.image.absolutePath), true);
    assert.equal(path.dirname(up1.image.absolutePath), path.join(path.resolve(tmpInbox), up1.image.date));
    assert.equal(up1.image.relativePath, `${up1.image.date}/${up1.image.filename}`);
    assert.match(up1.image.filename, /^\d{2}点\d{2}分\d{2}秒(?:_\d+)?\.jpg$/);

    // Duplicate upload returns duplicate=true and same ID
    const up2Res = await fetch(`${baseUrl}/api/upload`, {
      method: 'POST',
      headers: authHeaders,
      body: makeForm(),
    });
    const up2 = (await up2Res.json()) as { duplicate: boolean; image: { id: string } };
    assert.equal(up2.duplicate, true);
    assert.equal(up2.image.id, up1.image.id);

    // 7. Hardware raw binary upload (/api/upload/raw)
    const glassesJpg = await sharp({
      create: { width: 320, height: 240, channels: 3, background: { r: 220, g: 80, b: 40 } },
    })
      .jpeg({ quality: 85 })
      .toBuffer();

    const rawRes = await fetch(`${baseUrl}/api/upload/raw`, {
      method: 'POST',
      headers: {
        ...authHeaders,
        'Content-Type': 'image/jpeg',
        'X-Aeye-Source': 'glasses',
      },
      body: new Uint8Array(glassesJpg),
    });
    assert.equal(rawRes.status, 200);
    const rawBody = (await rawRes.json()) as {
      ok: boolean;
      image: { id: string; source: string };
    };
    assert.equal(rawBody.ok, true);
    assert.equal(rawBody.image.source, 'glasses');

    // 8. Inbox list + thumbnail serving + delete
    const inboxRes = await fetch(`${baseUrl}/api/inbox`, { headers: authHeaders });
    const inboxBody = (await inboxRes.json()) as { total: number; batches: unknown[] };
    assert.equal(inboxBody.total, 2);

    const thumbRes = await fetch(
      `${baseUrl}/api/inbox/thumb/${up1.image.id}?token=${status.token}`
    );
    assert.equal(thumbRes.status, 200);
    const thumbBuf = Buffer.from(await thumbRes.arrayBuffer());
    const thumbMeta = await sharp(thumbBuf).metadata();
    assert.equal(thumbMeta.width, 320);

    const delRes = await fetch(`${baseUrl}/api/inbox/${up1.image.id}`, {
      method: 'DELETE',
      headers: authHeaders,
    });
    assert.equal(delRes.status, 200);
    assert.equal(fs.existsSync(up1.image.absolutePath), false);

    // Verify WS received connected + inbox.updated
    await new Promise((r) => setTimeout(r, 80));
    assert.ok(wsEvents.some((e) => e.type === 'connected'));
    assert.ok(wsEvents.some((e) => e.type === 'inbox.updated' && e.action === 'added'));
    assert.ok(wsEvents.some((e) => e.type === 'inbox.updated' && e.action === 'deleted'));

    ws.close();
  } finally {
    await server.stop();
    fs.rmSync(tmpInbox, { recursive: true, force: true });
  }
});

test('AeyeCoreServer loopback internal admin API enforces admin token and rotates token', async () => {
  const tmpInbox = fs.mkdtempSync(path.join(os.tmpdir(), 'aeye-test-admin-'));
  const adminToken = 'test-admin-secret-123';
  const server = new AeyeCoreServer({
    host: '127.0.0.1',
    enableMdns: false,
    persistConfig: false,
    adminToken,
    configOverrides: {
      port: 0,
      inboxDir: tmpInbox,
      deviceName: 'Admin-Mac',
    },
  });

  try {
    await server.start();
    const initial = await server.getStatusSnapshot();
    const baseUrl = `http://127.0.0.1:${initial.port}`;

    const badRes = await fetch(`${baseUrl}/internal/status`, {
      headers: { 'x-aeye-admin-token': 'wrong' },
    });
    assert.equal(badRes.status, 401);

    const okRes = await fetch(`${baseUrl}/internal/status`, {
      headers: { 'x-aeye-admin-token': adminToken },
    });
    assert.equal(okRes.status, 200);
    const snap = (await okRes.json()) as { token: string; port: number };
    assert.equal(snap.token, initial.token);

    const rotRes = await fetch(`${baseUrl}/internal/rotate-token`, {
      method: 'POST',
      headers: { 'x-aeye-admin-token': adminToken },
    });
    assert.equal(rotRes.status, 200);
    const rotated = (await rotRes.json()) as { token: string };
    assert.notEqual(rotated.token, initial.token);
  } finally {
    await server.stop();
    fs.rmSync(tmpInbox, { recursive: true, force: true });
  }
});
