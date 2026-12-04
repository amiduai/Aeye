import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const desktopDir = path.resolve(__dirname, '..');
const repoRoot = path.resolve(desktopDir, '../..');
const binariesDir = path.join(desktopDir, 'src-tauri', 'binaries');

function resolveExe(candidates, fallbackName) {
  for (const candidate of candidates) {
    if (!candidate) continue;
    try {
      if (candidate.includes(path.sep)) {
        fs.accessSync(candidate, fs.constants.X_OK);
        return candidate;
      }
      const found = execFileSync('which', [candidate], { encoding: 'utf8' }).trim();
      if (found) return found;
    } catch {
      // try next
    }
  }
  throw new Error(`Unable to locate required binary: ${fallbackName}`);
}

function getTargetTriple(rustcBin) {
  try {
    const out = execFileSync(rustcBin, ['-vV'], { encoding: 'utf8' });
    const match = out.match(/^host:\s*(\S+)/m);
    if (match) return match[1];
  } catch {
    // fallback below
  }
  if (process.platform === 'darwin') {
    return process.arch === 'arm64' ? 'aarch64-apple-darwin' : 'x86_64-apple-darwin';
  }
  if (process.platform === 'win32') {
    return process.arch === 'arm64' ? 'aarch64-pc-windows-msvc' : 'x86_64-pc-windows-msvc';
  }
  return process.arch === 'arm64' ? 'aarch64-unknown-linux-gnu' : 'x86_64-unknown-linux-gnu';
}

fs.mkdirSync(binariesDir, { recursive: true });

const rustcBin = resolveExe(
  [process.env.RUSTC, 'rustc', path.join(os.homedir(), '.cargo', 'bin', 'rustc')],
  'rustc'
);
const bunBin = resolveExe(
  [process.env.BUN_BIN, 'bun', path.join(os.homedir(), '.bun', 'bin', 'bun')],
  'bun'
);

const targetTriple = getTargetTriple(rustcBin);
const ext = process.platform === 'win32' ? '.exe' : '';

const coreEntry = path.join(repoRoot, 'packages', 'core', 'src', 'cli.ts');
const coreOut = path.join(binariesDir, `aeye-core-${targetTriple}${ext}`);

console.log(`[build-sidecars] Target triple: ${targetTriple}`);
console.log(`[build-sidecars] Compiling @aeye/core sidecar -> ${coreOut}`);
execFileSync(bunBin, ['build', '--compile', coreEntry, '--outfile', coreOut], {
  cwd: repoRoot,
  stdio: 'inherit',
});

if (process.platform === 'darwin') {
  const swiftSrc = path.join(desktopDir, 'native', 'mac-session-paste.swift');
  const swiftOut = path.join(binariesDir, `mac-session-paste-${targetTriple}`);
  console.log(`[build-sidecars] Compiling mac-session-paste -> ${swiftOut}`);
  execFileSync('swiftc', ['-O', swiftSrc, '-o', swiftOut], {
    cwd: desktopDir,
    stdio: 'inherit',
  });
}
