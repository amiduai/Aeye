import { execFile } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import {
  app,
  BrowserWindow,
  clipboard,
  dialog,
  ipcMain,
  Menu,
  nativeImage,
  shell,
  Tray,
} from 'electron';
import { AeyeCoreServer } from '@aeye/core';

let mainWindow: BrowserWindow | null = null;
let tray: Tray | null = null;
let coreServer: AeyeCoreServer | null = null;
let isQuitting = false;

function createTrayIcon() {
  // Clean 18x18 camera/eye geometric glyph rendered as SVG data URL (template image on macOS)
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="black" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/></svg>`;
  const dataUrl = `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`;
  const img = nativeImage.createFromDataURL(dataUrl);
  if (process.platform === 'darwin') {
    img.setTemplateImage(true);
  }
  return img;
}

function createWindow(): BrowserWindow {
  const win = new BrowserWindow({
    width: 400,
    height: 640,
    minWidth: 360,
    minHeight: 540,
    title: 'Aeye',
    show: true,
    resizable: true,
    titleBarStyle: process.platform === 'darwin' ? 'hiddenInset' : 'default',
    backgroundColor: '#0f1115',
    webPreferences: {
      preload: path.join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  const devUrl = process.env.VITE_DEV_SERVER_URL;
  if (devUrl) {
    void win.loadURL(devUrl);
  } else {
    void win.loadFile(path.join(__dirname, '../../renderer/index.html'));
  }

  win.on('close', (e) => {
    if (!isQuitting) {
      e.preventDefault();
      win.hide();
    }
  });

  return win;
}

function toggleWindow(): void {
  if (!mainWindow) {
    mainWindow = createWindow();
    return;
  }
  if (mainWindow.isVisible()) {
    mainWindow.hide();
  } else {
    mainWindow.show();
    mainWindow.focus();
  }
}

function setupTray(): void {
  tray = new Tray(createTrayIcon());
  tray.setToolTip('Aeye — 局域网视觉中枢');
  tray.on('click', toggleWindow);

  const menu = Menu.buildFromTemplate([
    { label: '显示 / 隐藏面板', click: toggleWindow },
    {
      label: '打开外挂目录',
      click: () => {
        if (coreServer) {
          void shell.openPath(coreServer.getInboxManager().getInboxDir());
        }
      },
    },
    { type: 'separator' },
    {
      label: '退出 Aeye',
      click: () => {
        isQuitting = true;
        app.quit();
      },
    },
  ]);

  tray.on('right-click', () => {
    tray?.popUpContextMenu(menu);
  });
}

function registerIpc(server: AeyeCoreServer): void {
  ipcMain.handle('aeye:get-status', async () => {
    return await server.getStatusSnapshot();
  });

  ipcMain.handle('aeye:get-agents', async () => {
    return await server.getAgentRegistry().listAgents();
  });

  ipcMain.handle('aeye:get-inbox', async () => {
    return server.getInboxManager().listBatches({ limit: 24 });
  });

  ipcMain.handle('aeye:get-tasks', async () => {
    return server.getAgentRegistry().listTasks(15);
  });

  ipcMain.handle('aeye:rotate-token', async () => {
    server.rotateToken();
    return await server.getStatusSnapshot();
  });

  ipcMain.handle('aeye:choose-inbox-dir', async () => {
    const targetWindow = mainWindow ?? undefined;
    const picked = targetWindow
      ? await dialog.showOpenDialog(targetWindow, {
          title: '选择 Aeye 外挂目录',
          defaultPath: server.getInboxManager().getInboxDir(),
          properties: ['openDirectory', 'createDirectory'],
        })
      : await dialog.showOpenDialog({
          title: '选择 Aeye 外挂目录',
          defaultPath: server.getInboxManager().getInboxDir(),
          properties: ['openDirectory', 'createDirectory'],
        });

    if (picked.canceled || !picked.filePaths.length) {
      return null;
    }
    server.setInboxDir(picked.filePaths[0]);
    return await server.getStatusSnapshot();
  });

  ipcMain.handle('aeye:open-inbox-dir', async () => {
    await shell.openPath(server.getInboxManager().getInboxDir());
    return true;
  });

  ipcMain.handle('aeye:reveal-file', async (_evt, filePath: string) => {
    if (typeof filePath === 'string' && filePath.trim()) {
      shell.showItemInFolder(filePath);
    }
    return true;
  });

  ipcMain.handle('aeye:copy-text', async (_evt, text: string) => {
    clipboard.writeText(String(text ?? ''));
    return true;
  });

  ipcMain.handle('aeye:copy-image', async (_evt, filePath: string) => {
    if (typeof filePath !== 'string' || !filePath.trim()) return false;
    const resolved = path.resolve(filePath);
    const img = nativeImage.createFromPath(resolved);
    if (img.isEmpty()) return false;
    clipboard.writeImage(img);
    return true;
  });

  ipcMain.on('aeye:start-drag', (event, filePath: string) => {
    if (typeof filePath !== 'string' || !filePath.trim()) return;
    const resolved = path.resolve(filePath);
    let icon = nativeImage.createFromPath(resolved);
    if (icon.isEmpty()) {
      icon = nativeImage.createFromDataURL(
        'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAEAAAABACAYAAACqaXHeAAAAPUlEQVR42u3BAQ0AAADCoPdPbQ43oAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADwG5n8AAH0s2wVAAAAAElFTkSuQmCC'
      );
    } else {
      icon = icon.resize({ width: 64, height: 64 });
    }
    event.sender.startDrag({
      file: resolved,
      icon,
    });
  });
}

async function bootstrap(): Promise<void> {
  const gotLock = app.requestSingleInstanceLock();
  if (!gotLock) {
    app.quit();
    return;
  }

  app.on('second-instance', () => {
    if (mainWindow) {
      if (!mainWindow.isVisible()) mainWindow.show();
      mainWindow.focus();
    }
  });

  await app.whenReady();

  coreServer = new AeyeCoreServer();
  await coreServer.start();

  let pasteQueue: Promise<void> = Promise.resolve();
  const switchedBatches = new Set<string>();

  const resolveMacSessionPasteHelper = (): string | null => {
    const candidates = [
      path.resolve(__dirname, '../../native/mac-session-paste'),
      path.resolve(__dirname, '../../native/mac-session-paste').replace('app.asar', 'app.asar.unpacked'),
      path.join(process.resourcesPath, 'app.asar.unpacked', 'dist', 'native', 'mac-session-paste'),
    ];
    for (const candidate of candidates) {
      try {
        fs.accessSync(candidate, fs.constants.X_OK);
        return candidate;
      } catch {
        // try next
      }
    }
    return null;
  };

  const copyFileToSystemClipboard = (filePath: string, filename: string): Promise<void> =>
    new Promise((resolve) => {
      if (process.platform !== 'darwin') {
        const img = nativeImage.createFromPath(filePath);
        if (!img.isEmpty()) {
          clipboard.writeImage(img);
        }
        resolve();
        return;
      }

      const helperPath = resolveMacSessionPasteHelper();
      if (helperPath) {
        execFile(
          helperPath,
          ['--file', filePath, '--clipboard-only', '1'],
          { timeout: 4000 },
          (err, stdout) => {
            if (stdout?.trim()) console.log(`[Aeye] mac-session-paste: ${stdout.trim()}`);
            if (err) {
              console.error('[Aeye] Clipboard helper error:', err);
              const img = nativeImage.createFromPath(filePath);
              if (!img.isEmpty()) {
                clipboard.writeImage(img);
              }
            }
            resolve();
          }
        );
        return;
      }

      const isVideo = filename.endsWith('.mp4') || filename.endsWith('.mov');
      const escaped = filePath.replace(/"/g, '\\"');
      const script = isVideo
        ? `set the clipboard to (POSIX file "${escaped}")`
        : `set the clipboard to (read (POSIX file "${escaped}") as JPEG picture)`;

      execFile('osascript', ['-e', script], (err) => {
        if (err) {
          console.error('[Aeye] Clipboard copy error:', err);
          const img = nativeImage.createFromPath(filePath);
          if (!img.isEmpty()) {
            clipboard.writeImage(img);
          }
        }
        resolve();
      });
    });

  coreServer.onEvent((event) => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('aeye:event', event);
    }

    if (event.type === 'inbox.updated' && event.action === 'added' && coreServer) {
      try {
        const item = coreServer.getInboxManager().getImage(event.imageId);
        if (!item || !fs.existsSync(item.absolutePath)) return;

        const mode = event.captureMode ?? 'inject_input';
        const shouldPasteToInput = mode === 'inject_input' || mode === 'auto_send';
        const shouldCopyOnly = !shouldPasteToInput && event.copyToClipboard === true;

        if (!shouldPasteToInput && !shouldCopyOnly) {
          return;
        }

        if (shouldCopyOnly) {
          pasteQueue = pasteQueue.then(() =>
            copyFileToSystemClipboard(item.absolutePath, item.filename)
          );
          return;
        }

        const batchKey = event.batchId || item.batchId;
        const alreadySwitched = Boolean(batchKey && switchedBatches.has(batchKey));
        if (batchKey) {
          switchedBatches.add(batchKey);
          if (switchedBatches.size > 100) {
            const first = switchedBatches.values().next().value;
            if (first) switchedBatches.delete(first);
          }
        }

        pasteQueue = pasteQueue.then(
          () =>
            new Promise<void>((resolve) => {
              if (process.platform !== 'darwin') {
                const img = nativeImage.createFromPath(item.absolutePath);
                if (!img.isEmpty()) {
                  clipboard.writeImage(img);
                }
                resolve();
                return;
              }

              const helperPath = resolveMacSessionPasteHelper();
              if (helperPath) {
                const args = [
                  '--file',
                  item.absolutePath,
                  '--agent',
                  event.targetAgentId ?? 'antigravity',
                  '--session',
                  event.targetSessionId ?? '',
                  '--title',
                  event.targetSessionTitle ?? '',
                  '--skip-switch',
                  alreadySwitched ? '1' : '0',
                  '--restore-clipboard',
                  event.copyToClipboard === false ? '1' : '0',
                  '--auto-submit',
                  mode === 'auto_send' && event.autoSubmit === true ? '1' : '0',
                ];
                execFile(helperPath, args, { timeout: 6000 }, (err, stdout, stderr) => {
                  if (stdout?.trim()) console.log(`[Aeye] mac-session-paste: ${stdout.trim()}`);
                  if (stderr?.trim()) console.error(`[Aeye] mac-session-paste stderr: ${stderr.trim()}`);
                  if (err) console.error('[Aeye] mac-session-paste error:', err);
                  setTimeout(resolve, 140);
                });
                return;
              }

              // Fallback osascript if helper binary unavailable
              const isVideo = item.filename.endsWith('.mp4') || item.filename.endsWith('.mov');
              const escaped = item.absolutePath.replace(/"/g, '\\"');
              const script = isVideo
                ? `tell application "System Events"
  try
    set the clipboard to (POSIX file "${escaped}")
  end try
  if exists (process "Antigravity") then
    set frontmost of process "Antigravity" to true
    delay 0.1
    keystroke "v" using command down
  end if
end tell`
                : `try
  set the clipboard to (read (POSIX file "${escaped}") as JPEG picture)
end try
tell application "System Events"
  if exists (process "Antigravity") then
    set frontmost of process "Antigravity" to true
    delay 0.1
    keystroke "v" using command down
  end if
end tell`;

              execFile('osascript', ['-e', script], (err) => {
                if (err) console.error('[Aeye] Paste error:', err);
                setTimeout(resolve, 140);
              });
            })
        );
      } catch (err) {
        console.error('[Aeye] Auto-paste error:', err);
      }
    }
  });

  registerIpc(coreServer);
  setupTray();
  mainWindow = createWindow();

  app.on('activate', () => {
    if (mainWindow) {
      mainWindow.show();
      mainWindow.focus();
    } else {
      mainWindow = createWindow();
    }
  });
}

app.on('before-quit', async () => {
  isQuitting = true;
  if (coreServer) {
    await coreServer.stop();
    coreServer = null;
  }
});

void bootstrap();
