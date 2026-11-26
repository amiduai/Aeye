const fs = require('node:fs');
const path = require('node:path');

const KEEP_LOCALES = new Set(['en', 'en_US', 'zh_CN', 'zh-CN', 'en-US']);

/**
 * Strips unused Chromium/Electron locale bundles to reduce final installer size.
 */
exports.default = async function afterPack(context) {
  const { appOutDir, electronPlatformName } = context;

  if (electronPlatformName === 'darwin') {
    const appName = context.packager.appInfo.productFilename;
    const resourcesDir = path.join(
      appOutDir,
      `${appName}.app`,
      'Contents',
      'Frameworks',
      'Electron Framework.framework',
      'Versions',
      'A',
      'Resources'
    );
    if (!fs.existsSync(resourcesDir)) return;
    for (const entry of fs.readdirSync(resourcesDir)) {
      if (!entry.endsWith('.lproj')) continue;
      const locale = entry.slice(0, -'.lproj'.length);
      if (!KEEP_LOCALES.has(locale)) {
        fs.rmSync(path.join(resourcesDir, entry), { recursive: true, force: true });
      }
    }
  } else if (electronPlatformName === 'win32') {
    const localesDir = path.join(appOutDir, 'locales');
    if (!fs.existsSync(localesDir)) return;
    for (const entry of fs.readdirSync(localesDir)) {
      if (!entry.endsWith('.pak')) continue;
      const locale = entry.slice(0, -'.pak'.length);
      if (!KEEP_LOCALES.has(locale)) {
        fs.rmSync(path.join(localesDir, entry), { force: true });
      }
    }
  }
};
