import type { CSSProperties } from 'react';

const RPX_RE = /(-?\d+(?:\.\d+)?)rpx\b/g;
const H5_ROOT_VALUE = 40; // designWidth 750 with baseFontSize 20 and deviceRatio 1

/**
 * Converts a numeric rpx value into a CSS unit valid on the active platform:
 * - H5: converts `rpx` to `rem` matching Taro's `postcss-pxtransform` (`rootValue = 40`).
 * - Mini Program: returns `${size}rpx`.
 */
export function rpx(size: number): string {
  if (process.env.TARO_ENV === 'h5') {
    return `${Number((size / H5_ROOT_VALUE).toFixed(5))}rem`;
  }
  return `${size}rpx`;
}

/**
 * Replaces `...rpx` tokens inside a CSS value string (e.g. `'2rpx solid #e5e8ee'`) for H5.
 */
export function rpxStr(value: string): string {
  if (process.env.TARO_ENV !== 'h5' || !value.includes('rpx')) {
    return value;
  }
  return value.replace(RPX_RE, (_, num: string) => `${Number((Number(num) / H5_ROOT_VALUE).toFixed(5))}rem`);
}

/**
 * Transforms inline CSSProperties containing `rpx` string values so H5 renders identically to weapp.
 */
export function rpxStyle(style: CSSProperties): CSSProperties {
  if (process.env.TARO_ENV !== 'h5') {
    return style;
  }
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(style)) {
    out[k] = typeof v === 'string' && v.includes('rpx') ? rpxStr(v) : v;
  }
  return out as CSSProperties;
}
