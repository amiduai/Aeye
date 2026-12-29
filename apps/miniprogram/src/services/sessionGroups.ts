import type { AgentSession } from '@aeye/protocol';

export interface ProjectSessionGroup {
  key: string;
  name: string;
  cwd?: string;
  isFallback: boolean;
  sessions: AgentSession[];
  latestUpdatedAt: number;
}

export function getSessionProjectName(session: Pick<AgentSession, 'projectName' | 'cwd'>): string {
  const explicit = session.projectName?.trim();
  if (explicit) return explicit;
  const cwd = session.cwd?.trim().replace(/[\\/]+$/, '');
  if (cwd) {
    const parts = cwd.split(/[\\/]/).filter(Boolean);
    if (parts.length) return parts[parts.length - 1];
  }
  return '其他会话';
}

export function getSessionProjectKey(session: Pick<AgentSession, 'projectName' | 'cwd'>): string {
  const cwd = session.cwd?.trim().replace(/[\\/]+$/, '');
  if (cwd) return `cwd:${cwd}`;
  const explicit = session.projectName?.trim();
  if (explicit) return `name:${explicit}`;
  return '__other__';
}

export function groupSessionsByProject(sessions: AgentSession[]): ProjectSessionGroup[] {
  const map = new Map<string, ProjectSessionGroup>();

  for (const s of sessions) {
    const key = getSessionProjectKey(s);
    const name = getSessionProjectName(s);
    const isFallback = key === '__other__';
    let group = map.get(key);
    if (!group) {
      group = {
        key,
        name,
        cwd: s.cwd?.trim() || undefined,
        isFallback,
        sessions: [],
        latestUpdatedAt: s.updatedAt || 0,
      };
      map.set(key, group);
    }
    group.sessions.push(s);
    if ((s.updatedAt || 0) > group.latestUpdatedAt) {
      group.latestUpdatedAt = s.updatedAt || 0;
    }
  }

  return Array.from(map.values())
    .map((g) => ({
      ...g,
      sessions: g.sessions.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0)),
    }))
    .sort((a, b) => {
      if (a.isFallback !== b.isFallback) return a.isFallback ? 1 : -1;
      return b.latestUpdatedAt - a.latestUpdatedAt;
    });
}
