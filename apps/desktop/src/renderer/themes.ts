export type ThemeId = 'A' | 'B' | 'C' | 'D';

export interface ThemeSpec {
  index: number;
  id: ThemeId;
  name: string;
  bg: string;
  side: string;
  accent: string;
  isDark: boolean;
}

export const THEMES: ThemeSpec[] = [
  { index: 0, id: 'A', name: '极简未来主义', bg: '#fafafa', side: '#f3f4f4', accent: '#17191b', isDark: false },
  { index: 1, id: 'B', name: '科技粗野主义', bg: '#f5f5f0', side: '#eeeee6', accent: '#c3f849', isDark: false },
  { index: 2, id: 'C', name: '数字终端美学', bg: '#111518', side: '#171e20', accent: '#8df4a1', isDark: true },
  { index: 3, id: 'D', name: '数字先锋风', bg: '#ffffff', side: '#f7f5fb', accent: '#7050f5', isDark: false },
];

export const THEME_STORAGE_KEY = 'aeyeDesktopTheme';

export function loadSavedThemeIndex(): number {
  try {
    const raw = localStorage.getItem(THEME_STORAGE_KEY);
    if (raw === null) return 2; // Default C: 数字终端美学
    const idx = Number(raw);
    if (Number.isInteger(idx) && idx >= 0 && idx < THEMES.length) {
      return idx;
    }
  } catch {
    // ignore storage errors
  }
  return 2;
}
