import type { AeyeDesktopBridge } from '../preload/index.js';

declare global {
  interface Window {
    aeyeDesktop: AeyeDesktopBridge;
  }
}

export {};
