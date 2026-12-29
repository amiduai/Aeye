import Taro from '@tarojs/taro';

export type ThemeId = 'A' | 'B' | 'C' | 'D';

export interface MiniThemeSpec {
  index: number;
  id: ThemeId;
  name: string;
  bg: string;
  fg: string;
  muted: string;
  line: string;
  surface: string;
  accent: string;
  on: string;
  success: string;
  danger: string;
  tabAccent: string;
  isDark: boolean;
  strokeWidth: number;
  squareCaps: boolean;
}

export const MINI_THEMES: MiniThemeSpec[] = [
  {
    index: 0,
    id: 'A',
    name: '极简未来主义',
    bg: '#fafafa',
    fg: '#17191b',
    muted: '#62666d',
    line: '#e8e8e8',
    surface: '#f0f1f2',
    accent: '#17191b',
    on: '#ffffff',
    success: '#16794b',
    danger: '#c93440',
    tabAccent: '#17191b',
    isDark: false,
    strokeWidth: 1.65,
    squareCaps: false,
  },
  {
    index: 1,
    id: 'B',
    name: '科技粗野主义',
    bg: '#f5f5f0',
    fg: '#111111',
    muted: '#5e6058',
    line: '#111111',
    surface: '#eaeae2',
    accent: '#c3f849',
    on: '#111111',
    success: '#16794b',
    danger: '#c93440',
    tabAccent: '#111111',
    isDark: false,
    strokeWidth: 2.3,
    squareCaps: true,
  },
  {
    index: 2,
    id: 'C',
    name: '数字终端美学',
    bg: '#111518',
    fg: '#eef1ef',
    muted: '#a0aca6',
    line: '#35413c',
    surface: '#1b2527',
    accent: '#8df4a1',
    on: '#102018',
    success: '#8df4a1',
    danger: '#ff7379',
    tabAccent: '#8df4a1',
    isDark: true,
    strokeWidth: 1.8,
    squareCaps: true,
  },
  {
    index: 3,
    id: 'D',
    name: '数字先锋风',
    bg: '#ffffff',
    fg: '#17191b',
    muted: '#65636e',
    line: '#eeeeee',
    surface: '#f1edff',
    accent: '#7050f5',
    on: '#ffffff',
    success: '#16794b',
    danger: '#c93440',
    tabAccent: '#7050f5',
    isDark: false,
    strokeWidth: 2.0,
    squareCaps: false,
  },
];

const STORAGE_THEME_KEY = 'aeye_theme_v1';

export function loadSavedThemeIndex(): number {
  try {
    const raw = Taro.getStorageSync(STORAGE_THEME_KEY);
    const idx = typeof raw === 'number' ? raw : Number(raw);
    if (Number.isInteger(idx) && idx >= 0 && idx < MINI_THEMES.length) {
      return idx;
    }
  } catch {
    // ignore
  }
  return 2; // Default C: 数字终端美学
}

export function saveThemeIndex(idx: number): void {
  try {
    Taro.setStorageSync(STORAGE_THEME_KEY, idx);
  } catch {
    // ignore
  }
}

export function syncNativeBarTheme(theme: MiniThemeSpec): void {
  if (process.env.TARO_ENV === 'h5') {
    if (typeof document !== 'undefined') {
      document.body.style.backgroundColor = theme.bg;
    }
    return;
  }

  try {
    void Taro.setNavigationBarColor({
      frontColor: theme.isDark ? '#ffffff' : '#000000',
      backgroundColor: theme.bg,
      animation: { duration: 150, timingFunc: 'easeInOut' },
    });
    void Taro.setBackgroundColor({
      backgroundColor: theme.bg,
      backgroundColorTop: theme.bg,
      backgroundColorBottom: theme.bg,
    });
  } catch {
    // ignore
  }
}
