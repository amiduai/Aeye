import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { UserConfigExport } from '@tarojs/cli';

function isLoopbackAddress(addr: string | undefined): boolean {
  return addr === '127.0.0.1' || addr === '::1' || addr === '::ffff:127.0.0.1';
}

export default {
  mini: {},
  h5: {
    devServer: {
      setupMiddlewares: (middlewares, devServer) => {
        if (devServer?.app) {
          devServer.app.get('/__aeye_dev_pair', (req, res) => {
            const remoteIp = req.socket?.remoteAddress;
            const hostHeader = String(req.headers.host || '');
            const isLocalHostHeader =
              hostHeader.startsWith('localhost:') ||
              hostHeader.startsWith('127.0.0.1:') ||
              hostHeader === 'localhost' ||
              hostHeader === '127.0.0.1';

            if (!isLoopbackAddress(remoteIp) || !isLocalHostHeader) {
              res.status(403).json({ ok: false, error: 'Forbidden: loopback dev only' });
              return;
            }

            const cfgPath = path.join(os.homedir(), '.aeye', 'config.json');
            try {
              const raw = JSON.parse(fs.readFileSync(cfgPath, 'utf8')) as {
                port?: number;
                token?: string;
                deviceName?: string;
              };
              if (!raw.token || !raw.port) {
                res.status(404).json({ ok: false, error: 'Aeye config not initialized' });
                return;
              }
              res.json({
                ok: true,
                ips: ['127.0.0.1'],
                port: raw.port,
                token: raw.token,
                name: raw.deviceName || 'Aeye 本机',
              });
            } catch {
              res.status(404).json({ ok: false, error: 'Aeye config not found' });
            }
          });
        }
        return middlewares;
      },
    },
  },
} satisfies UserConfigExport<'webpack5'>;
