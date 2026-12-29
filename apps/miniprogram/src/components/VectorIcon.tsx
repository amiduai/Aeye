import { useState } from 'react';
import { Image, Text, View } from '@tarojs/components';
import type { AgentId } from '@aeye/protocol';
import type { MiniThemeSpec, ThemeId } from '../services/theme';
import { rpx } from '../services/rpx';
import wanfanLogo from '../assets/wanfan-logo.png';

export type V18IconName =
  | 'back'
  | 'gear'
  | 'photo'
  | 'flash'
  | 'camera'
  | 'folder'
  | 'scan'
  | 'monitor'
  | 'arrow'
  | 'check'
  | 'close'
  | 'down'
  | 'plus'
  | 'exit'
  | 'laptop'
  | 'inject'
  | 'send'
  | 'menu'
  | 'grid'
  | 'more'
  | 'disconnect'
  | 'up'
  | 'stop'
  | 'copy'
  | 'list'
  | 'video'
  | 'save';

const BASE_PATHS: Record<V18IconName, string> = {
  back: '<path d="m15 5-7 7 7 7"/>',
  gear: '<path d="M10 3h4l.6 2.7 2.5 1.5 2.7-.8 2 3.4-2 2v2.9l2 2-2 3.4-2.7-.8-2.5 1.5L14 23h-4l-.6-2.7-2.5-1.5-2.7.8-2-3.4 2-2v-2.9l-2-2 2-3.4 2.7.8 2.5-1.5z" transform="translate(1 0) scale(.91)"/><circle cx="12" cy="12" r="3.2"/>',
  photo: '<rect x="3" y="4" width="18" height="16" rx="2.5"/><circle cx="8" cy="9" r="1.5"/><path d="m3 17 5-5 4 4 4-6 5 6"/>',
  flash: '<path d="m13 2-8 12h6l-1 8 9-13h-7z"/>',
  camera: '<path d="M3 7h5l2-3h4l2 3h5v13H3z"/><circle cx="12" cy="13" r="4"/>',
  folder: '<path d="M3 6h7l3 3h8v11H3z"/>',
  scan: '<path d="M3 3h6v6H3zM15 3h6v6h-6zM3 15h6v6H3zM15 15h2v2h4v4h-6zM11 3v5m0 5h10M3 11h5"/>',
  monitor: '<rect x="2" y="3" width="20" height="14" rx="2"/><path d="M12 17v4m-5 0h10"/>',
  arrow: '<path d="m9 5 7 7-7 7"/>',
  check: '<path d="m5 12 4 4L19 6"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
  down: '<path d="m6 9 6 6 6-6"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  exit: '<path d="M10 4H4v16h6M9 12h12m-5-5 5 5-5 5"/>',
  laptop: '<rect x="4" y="4" width="16" height="13" rx="2"/><path d="M2 20h20"/>',
  inject: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="m7 9 3 3-3 3m6 0h4"/>',
  send: '<path d="m3 4 18 8-18 8 4-8zM7 12h14"/>',
  menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
  grid: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
  more: '<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>',
  disconnect: '<path d="m8 8 2-2a4 4 0 0 1 6 0m0 10-2 2a4 4 0 0 1-6 0M3 3l18 18M5 15l-2 2a3 3 0 0 0 4 4l2-2M15 5l2-2a3 3 0 0 1 4 4l-2 2"/>',
  up: '<path d="M12 20V4M5 11l7-7 7 7"/>',
  stop: '<rect x="6" y="6" width="12" height="12" fill="currentColor" stroke="none"/>',
  copy: '<rect x="8" y="8" width="12" height="13" rx="2"/><path d="M16 8V3H3v13h5"/>',
  list: '<path d="M9 6h11M9 12h11M9 18h11"/><circle cx="4.5" cy="6" r="1" fill="currentColor"/><circle cx="4.5" cy="12" r="1" fill="currentColor"/><circle cx="4.5" cy="18" r="1" fill="currentColor"/>',
  video: '<rect x="2" y="5" width="14" height="14" rx="2"/><path d="m16 10 6-3v10l-6-3z"/>',
  save: '<path d="M5 3h11l4 4v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1z"/><path d="M8 3v5h7V3M8 21v-6h8v6"/>',
};

const THEME_VARIANTS: Partial<Record<ThemeId, Partial<Record<V18IconName, string>>>> = {
  B: {
    photo: '<path d="M3 4h18v16H3z"/><path d="m3 17 6-6 4 4 4-5 4 5v5H3z" fill="currentColor" stroke="none"/><rect x="6" y="7" width="3" height="3" fill="currentColor" stroke="none"/>',
    camera: '<path d="M2 7h5l3-3h5l2 3h5v13H2z"/><circle cx="12" cy="13" r="4"/>',
    flash: '<path d="m13 2-9 13h7l-1 7L21 8h-8z" fill="currentColor" stroke="none"/>',
    laptop: '<path d="M3 3h18v15H3zM1 21h22"/>',
    monitor: '<path d="M2 3h20v14H2zM12 17v4M7 21h10"/>',
    gear: '<path d="M9 2h6v4h4v3h3v6h-3v4h-4v3H9v-3H5v-4H2V9h3V6h4zM9 9h6v6H9z"/>',
    plus: '<path d="M10 3h4v7h7v4h-7v7h-4v-7H3v-4h7z"/>',
    exit: '<path d="M10 3H3v18h7M9 12h13l-6-6m6 6-6 6"/>',
    menu: '<path d="M3 5h18M3 12h13M3 19h18"/>',
    grid: '<path d="M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z"/>',
    inject: '<path d="M2 4h20v16H2zM6 8l5 4-5 4m8 0h5"/>',
    send: '<path d="M3 3l19 9-19 9 5-9z" fill="currentColor"/>',
    list: '<path d="M9 6h12M9 12h12M9 18h12M3 5h3v2H3zM3 11h3v2H3zM3 17h3v2H3z"/>',
    video: '<path d="M2 5h14v14H2zM16 10l6-3v10l-6-3z"/>',
    save: '<path d="M3 3h14l4 4v14H3z"/><path d="M7 3v5h8V3M7 21v-7h10v7"/>',
  },
  C: {
    photo: '<path d="M3 4h18v16H3zM3 16h4v-4h4v4h4v-6h3v4h3"/><path d="M6 7h3v3H6z" fill="currentColor" stroke="none"/>',
    camera: '<path d="M3 7h5V4h8v3h5v13H3zM9 10h6v6H9z"/>',
    folder: '<path d="M3 5h7v3h11v12H3zM6 12h12"/>',
    flash: '<path d="M12 2h5v7h4l-9 13H8v-8H4z"/>',
    laptop: '<path d="M3 3h18v15H3zM1 21h22M6 6h12v9H6z"/>',
    monitor: '<path d="M2 3h20v14H2zM12 17v4M7 21h10"/>',
    gear: '<path d="M9 2h6v4h4v3h3v6h-3v4h-4v3H9v-3H5v-4H2V9h3V6h4zM9 9h6v6H9z"/>',
    plus: '<path d="M10 3h4v7h7v4h-7v7h-4v-7H3v-4h7z"/>',
    exit: '<path d="M10 3H3v18h7M9 10h8V6l6 6-6 6v-4H9z"/>',
    close: '<path d="M5 5h3v3h3v3h2V8h3V5h3v3h-3v3h-3v2h3v3h3v3h-3v-3h-3v-3h-2v3H8v3H5v-3h3v-3h3v-2H8V8H5z" fill="currentColor" stroke="none"/>',
    arrow: '<path d="M8 4h3v4h4v4h4v1h-4v4h-4v3H8v-4h4v-7H8z" fill="currentColor" stroke="none"/>',
    down: '<path d="M4 8h4v4h8V8h4v4h-4v4H8v-4H4z" fill="currentColor" stroke="none"/>',
    back: '<path d="M16 4h-4v4H8v8h4v4h4v-4h-4V8h4z" fill="currentColor" stroke="none"/>',
    check: '<path d="M3 12h4v4h4v-4h4V8h4V4h3v7h-4v4h-4v4H7v-3H3z" fill="currentColor" stroke="none"/>',
    menu: '<path d="M3 4h18v16H3zM9 4v16M5 8h2M5 12h2M5 16h2"/>',
    grid: '<path d="M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z"/>',
    inject: '<path d="M2 4h20v16H2zM6 8h3v3h3v2H9v3H6M14 16h5"/>',
    send: '<path d="M3 3h4v3h5v3h5v2h5v2h-5v2h-5v3H7v3H3v-7h8v-4H3z"/>',
    more: '<path d="M3 10h4v4H3zM10 10h4v4h-4zM17 10h4v4h-4z" fill="currentColor" stroke="none"/>',
    disconnect: '<path d="M3 3l18 18M3 10h5v5H3zM16 4h5v5h-5zM8 18h4M12 6h4"/>',
    list: '<path d="M9 5h12v2H9zM9 11h12v2H9zM9 17h12v2H9zM3 5h3v3H3zM3 11h3v3H3zM3 17h3v3H3z" fill="currentColor" stroke="none"/>',
    video: '<path d="M2 5h14v14H2zM16 10l6-3v10l-6-3z"/>',
    save: '<path d="M3 3h14l4 4v14H3z"/><path d="M7 3v5h8V3M8 14h8v7H8z"/>',
  },
  D: {
    photo: '<path d="M5 4h15l-2 16H3z"/><circle cx="9" cy="9" r="1.6"/><path d="m4 17 5-5 4 4 5-6"/>',
    camera: '<path d="M6 7h3l2-3h4l2 3h2q3 0 3 3l-2 8q-1 2-4 2H5q-3 0-3-3l1-7q0-3 3-3z"/><circle cx="12" cy="13" r="4"/>',
    folder: '<path d="M3 7q0-2 2-2h5l3 3h7q2 0 2 2l-2 8q0 2-3 2H5q-2 0-2-2z"/>',
    flash: '<path d="M15 2 4 14h8l-3 8 12-14h-8z"/>',
    laptop: '<path d="M6 4h16l-4 13H2zM1 20h20"/>',
    monitor: '<path d="M5 3h17l-3 14H2zM12 17l-1 4M6 21h11"/>',
    gear: '<path d="M12 2l4 4 5 1-1 6 2 4-6 2-4 3-4-4-5-1 1-6-2-4 6-2z"/><circle cx="12" cy="12" r="3.5"/>',
    plus: '<path d="M15 3 9 21M3 12h18"/>',
    exit: '<path d="M12 3H6L2 21h7M10 12h12l-5-5m5 5-5 5"/>',
    menu: '<path d="M6 5h15M4 12h13M2 19h15"/>',
    grid: '<path d="M6 3h7l-2 8H4zM16 3h7l-2 8h-7zM3 14h7l-2 7H1zM13 14h7l-2 7h-7z"/>',
    inject: '<path d="M5 4h17l-4 16H1zM7 8l4 4-5 4m8 0h4"/>',
    send: '<path d="M2 4q11 1 20 8L2 21l6-9zM8 12h14"/>',
    list: '<path d="M10 6h11M9 12h11M8 18h11M4 6h2M3 12h2M2 18h2"/>',
    video: '<path d="M3 5h13l-1 14H2zM16 10l6-3-1 10-5-3z"/>',
    save: '<path d="M5 3h11l4 4v12q0 2-2 2H6q-2 0-2-2V5q0-2 2-2z"/><path d="M8 3v5h7V3M8 21v-6h8v6"/>',
  },
};

function toSvgDataUri(svg: string): string {
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

export function VectorIcon({
  name,
  theme,
  color,
  fillColor,
  size = 48,
}: {
  name: V18IconName;
  theme: MiniThemeSpec;
  color?: string;
  fillColor?: string;
  size?: number;
}) {
  const strokeHex = color || theme.fg;
  const rawBody = THEME_VARIANTS[theme.id]?.[name] || BASE_PATHS[name] || '';
  const resolvedBody = rawBody.replace(/currentColor/g, strokeHex);
  const linecap = theme.squareCaps ? 'square' : 'round';
  const linejoin = theme.squareCaps ? 'miter' : 'round';
  const h5SvgDims = process.env.TARO_ENV === 'h5' ? ' width="256" height="256"' : '';
  const svg = `<svg xmlns="http://www.w3.org/2000/svg"${h5SvgDims} viewBox="0 0 24 24" fill="${fillColor || 'none'}" stroke="${strokeHex}" stroke-width="${theme.strokeWidth}" stroke-linecap="${linecap}" stroke-linejoin="${linejoin}">${resolvedBody}</svg>`;

  return (
    <Image
      src={toSvgDataUri(svg)}
      mode='aspectFit'
      style={{ width: rpx(size), height: rpx(size), display: 'block', flexShrink: 0 }}
    />
  );
}

export function BrandMarkIcon({
  size = 50,
}: {
  theme?: MiniThemeSpec;
  size?: number;
}) {
  return (
    <Image
      src={wanfanLogo}
      mode='aspectFill'
      style={{
        width: rpx(size),
        height: rpx(size),
        display: 'block',
        flexShrink: 0,
      }}
    />
  );
}

const PIXEL_EYE = ['0111110', '1100011', '1001001', '1100011', '0111110']
  .map((r, y) =>
    [...r]
      .map((c, x) => (c === '1' ? `<rect x="${4.5 + x * 5}" y="${9.5 + y * 5}" width="5" height="5"/>` : ''))
      .join('')
  )
  .join('');

const HOME_TOOL_BODIES: Record<ThemeId, [string, string, string]> = {
  A: [
    '<g stroke="#b1ef43" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" fill="none"><path d="M3 22Q22 -1 41 22Q22 45 3 22Z"/><circle cx="22" cy="22" r="7"/></g>',
    '<g stroke="#ae9cff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" fill="none"><rect x="5" y="5" width="34" height="34" rx="5"/><circle cx="15" cy="15" r="3"/><path d="M6 35L17 24L24 30L37 16"/></g>',
    '<g fill="#82afff"><rect x="5" y="5" width="13" height="34" rx="3"/><rect x="24" y="5" width="15" height="15" rx="3"/><rect x="24" y="24" width="15" height="15" rx="3"/></g>',
  ],
  B: [
    '<g fill="#111111"><path d="M2 22L12 9H32L42 22L32 35H12Z"/><circle cx="22" cy="22" r="7" fill="#c3f849"/></g>',
    '<g fill="#111111"><rect x="3" y="3" width="38" height="38"/><circle cx="13" cy="13" r="4" fill="#c0adff"/><path d="M6 37L18 22L25 29L38 15V37Z" fill="#c0adff"/></g>',
    '<g fill="#111111"><path d="M4 4H17V40H4Z M23 4H40V20H23Z M23 24H40V40H23Z"/></g>',
  ],
  C: [
    `<g fill="#8df4a1">${PIXEL_EYE}</g>`,
    '<g stroke="#a1b8ff" stroke-width="4" stroke-linecap="round" stroke-linejoin="round" fill="none"><path d="M5 6H39V38H5Z M6 33L17 22L24 29L38 15"/><path d="M12 13h4v4h-4z"/></g>',
    '<g fill="#8df4a1"><rect x="5" y="5" width="13" height="34"/><rect x="24" y="5" width="15" height="15"/><rect x="24" y="24" width="15" height="15"/></g>',
  ],
  D: [
    '<g fill="#20291b"><path d="M1 27Q20 0 43 17Q25 43 1 27Z"/><circle cx="22" cy="22" r="8" fill="#c8fa6a"/><circle cx="22" cy="22" r="4"/></g>',
    '<g fill="#6b47e7"><path d="M3 29L15 5L41 17L29 41Z"/><path d="M8 28L17 20L25 28L36 19L28 35Z" fill="#e0d6ff"/><path d="M35 0Q35 8 43 8Q35 8 35 16Q35 8 27 8Q35 8 35 0Z"/></g>',
    '<g fill="#245fdb"><path d="M9 4H25L17 40H1Z M29 4H43L40 19H26Z M25 25H39L36 40H22Z"/></g>',
  ],
};

export function HomeToolGlyph({
  theme,
  index,
  size = 88,
}: {
  theme: MiniThemeSpec;
  index: 0 | 1 | 2;
  size?: number;
}) {
  const h5SvgDims = process.env.TARO_ENV === 'h5' ? ' width="256" height="256"' : '';
  const svg = `<svg xmlns="http://www.w3.org/2000/svg"${h5SvgDims} viewBox="0 0 44 44">${HOME_TOOL_BODIES[theme.id][index]}</svg>`;
  return (
    <Image
      src={toSvgDataUri(svg)}
      mode='aspectFit'
      style={{ width: rpx(size), height: rpx(size), display: 'block', flexShrink: 0 }}
    />
  );
}

const AGENT_MONOGRAM: Record<AgentId, string> = {
  codex: 'C',
  antigravity: 'A',
  workbuddy: 'W',
  claude: '✳',
};

export function AgentBadge({
  agentId,
  size = 44,
}: {
  agentId: AgentId;
  size?: number;
}) {
  const [failed, setFailed] = useState(false);
  const src = `https://raw.githubusercontent.com/lobehub/lobe-icons/refs/heads/master/packages/static-png/light/${agentId}-color.png`;

  return (
    <View
      className='v18-agent-badge'
      style={{ width: rpx(size), height: rpx(size) }}
    >
      {!failed ? (
        <Image
          src={src}
          mode='aspectFit'
          onError={() => setFailed(true)}
          style={{ width: rpx(size), height: rpx(size), display: 'block' }}
        />
      ) : (
        <Text className='v18-agent-fallback'>{AGENT_MONOGRAM[agentId] || 'A'}</Text>
      )}
    </View>
  );
}
