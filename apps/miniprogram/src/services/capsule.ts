import Taro from '@tarojs/taro';

export interface CapsuleMetrics {
  statusBarHeight: number;
  navBarHeight: number;
  capsuleReserveRight: number;
  /** Maximum drawer width (px) so its right edge and close button stay clear of the WeChat capsule. */
  drawerMaxWidth: number;
}

export function getCapsuleMetrics(): CapsuleMetrics {
  if (process.env.TARO_ENV === 'h5') {
    const winWidth =
      typeof window !== 'undefined' ? Math.min(window.innerWidth || 390, 430) : 390;
    return {
      statusBarHeight: 0,
      navBarHeight: 44,
      capsuleReserveRight: 16,
      drawerMaxWidth: Math.max(240, Math.min(320, winWidth - 56)),
    };
  }

  try {
    const win =
      typeof Taro.getWindowInfo === 'function'
        ? Taro.getWindowInfo()
        : Taro.getSystemInfoSync();
    const statusBarHeight = win.statusBarHeight || 44;
    const windowWidth = win.windowWidth || 390;

    if (typeof Taro.getMenuButtonBoundingClientRect === 'function') {
      const rect = Taro.getMenuButtonBoundingClientRect();
      if (rect && rect.height > 0 && rect.left > 0) {
        const gap = Math.max(4, rect.top - statusBarHeight);
        const navBarHeight = Math.max(44, rect.height + gap * 2);
        const capsuleReserveRight = Math.max(20, windowWidth - rect.left + 12);
        const drawerMaxWidth = Math.max(220, rect.left - 12);
        return {
          statusBarHeight,
          navBarHeight,
          capsuleReserveRight,
          drawerMaxWidth,
        };
      }
    }

    return {
      statusBarHeight,
      navBarHeight: 44,
      capsuleReserveRight: 96,
      drawerMaxWidth: Math.max(220, windowWidth - 96),
    };
  } catch {
    return {
      statusBarHeight: 44,
      navBarHeight: 44,
      capsuleReserveRight: 96,
      drawerMaxWidth: 280,
    };
  }
}
