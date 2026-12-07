import React, { useState } from 'react';
import type { AgentId } from '@aeye/protocol';

export type IconName =
  | 'eye'
  | 'eyeOff'
  | 'grid'
  | 'phone'
  | 'agent'
  | 'folder'
  | 'gear'
  | 'plus'
  | 'more'
  | 'warn'
  | 'arrow'
  | 'search'
  | 'list'
  | 'close'
  | 'check'
  | 'refresh'
  | 'trash'
  | 'copy'
  | 'back';

export function Icon({ name, className = '' }: { name: IconName; className?: string }) {
  const cls = className ? `icon ${className}` : 'icon';
  switch (name) {
    case 'eye':
      return (
        <svg className={cls} viewBox="0 0 24 24" aria-hidden="true">
          <path d="M2 12Q12 1 22 12Q12 23 2 12Z" />
          <circle cx="12" cy="12" r="4" />
        </svg>
      );
    case 'eyeOff':
      return (
        <svg className={cls} viewBox="0 0 24 24" aria-hidden="true">
          <path d="M2 12Q12 1 22 12Q12 23 2 12Z" />
          <circle cx="12" cy="12" r="4" />
          <path d="M4 20 20 4" />
        </svg>
      );
    case 'grid':
      return (
        <svg className={cls} viewBox="0 0 24 24" aria-hidden="true">
          <rect x="3" y="3" width="7" height="7" rx="1" />
          <rect x="14" y="3" width="7" height="7" rx="1" />
          <rect x="3" y="14" width="7" height="7" rx="1" />
          <rect x="14" y="14" width="7" height="7" rx="1" />
        </svg>
      );
    case 'phone':
      return (
        <svg className={cls} viewBox="0 0 24 24" aria-hidden="true">
          <rect x="6" y="2" width="12" height="20" rx="3" />
          <path d="M10 18h4" />
        </svg>
      );
    case 'agent':
      return (
        <svg className={cls} viewBox="0 0 24 24" aria-hidden="true">
          <rect x="3" y="4" width="18" height="16" rx="2" />
          <path d="m7 9 4 3-4 3m7 0h3" />
        </svg>
      );
    case 'folder':
      return (
        <svg className={cls} viewBox="0 0 24 24" aria-hidden="true">
          <path d="M3 5h7l3 3h8v12H3Z" />
        </svg>
      );
    case 'gear':
      return (
        <svg className={cls} viewBox="0 0 24 24" aria-hidden="true">
          <circle cx="12" cy="12" r="7" />
          <circle cx="12" cy="12" r="3" />
          <path d="M12 2v3m0 14v3M2 12h3m14 0h3M5 5l2 2m10 10 2 2M5 19l2-2M17 7l2-2" />
        </svg>
      );
    case 'plus':
      return (
        <svg className={cls} viewBox="0 0 24 24" aria-hidden="true">
          <path d="M12 5v14M5 12h14" />
        </svg>
      );
    case 'warn':
      return (
        <svg className={cls} viewBox="0 0 24 24" aria-hidden="true">
          <path d="M12 3 22 20H2Z M12 9v5m0 3v1" />
        </svg>
      );
    case 'arrow':
      return (
        <svg className={cls} viewBox="0 0 24 24" aria-hidden="true">
          <path d="M7 17 17 7M7 7h10v10" />
        </svg>
      );
    case 'search':
      return (
        <svg className={cls} viewBox="0 0 24 24" aria-hidden="true">
          <circle cx="10" cy="10" r="6" />
          <path d="m15 15 5 5" />
        </svg>
      );
    case 'list':
      return (
        <svg className={cls} viewBox="0 0 24 24" aria-hidden="true">
          <path d="M4 5h16M4 12h16M4 19h16" />
        </svg>
      );
    case 'close':
      return (
        <svg className={cls} viewBox="0 0 24 24" aria-hidden="true">
          <path d="m6 6 12 12M18 6 6 18" />
        </svg>
      );
    case 'check':
      return (
        <svg className={cls} viewBox="0 0 24 24" aria-hidden="true">
          <path d="m5 12 4 4L19 6" />
        </svg>
      );
    case 'refresh':
      return (
        <svg className={cls} viewBox="0 0 24 24" aria-hidden="true">
          <path d="M20 10a8 8 0 1 0-2 8M20 4v6h-6" />
        </svg>
      );
    case 'trash':
      return (
        <svg className={cls} viewBox="0 0 24 24" aria-hidden="true">
          <path d="M4 6h16M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7" />
        </svg>
      );
    case 'copy':
      return (
        <svg className={cls} viewBox="0 0 24 24" aria-hidden="true">
          <rect x="8" y="8" width="12" height="13" rx="2" />
          <path d="M16 8V3H3v13h5" />
        </svg>
      );
    case 'back':
      return (
        <svg className={cls} viewBox="0 0 24 24" aria-hidden="true">
          <path d="m14 5-7 7 7 7" />
        </svg>
      );
    case 'more':
    default:
      return (
        <svg className={cls} viewBox="0 0 24 24" aria-hidden="true">
          <circle cx="5" cy="12" r="1" />
          <circle cx="12" cy="12" r="1" />
          <circle cx="19" cy="12" r="1" />
        </svg>
      );
  }
}

const AGENT_GLYPHS: Record<AgentId, string> = {
  antigravity: '∧',
  codex: 'C',
  workbuddy: 'W',
  claude: '✳',
};

export function AgentLogo({ id, name }: { id: AgentId; name: string }) {
  const [failed, setFailed] = useState(false);
  const src = `https://raw.githubusercontent.com/lobehub/lobe-icons/refs/heads/master/packages/static-png/light/${id}-color.png`;

  return (
    <span className="agent-logo">
      {!failed ? (
        <img src={src} alt={name} onError={() => setFailed(true)} draggable={false} />
      ) : (
        <span>{AGENT_GLYPHS[id] ?? name.slice(0, 1)}</span>
      )}
    </span>
  );
}
