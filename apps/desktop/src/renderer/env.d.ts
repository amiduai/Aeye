import type { AeyeDesktopBridge } from './bridge.js';

declare global {
  interface Window {
    aeyeDesktop: AeyeDesktopBridge;
  }
}

export {};
