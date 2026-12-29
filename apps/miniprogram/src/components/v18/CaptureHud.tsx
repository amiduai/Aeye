import { useState } from 'react';
import { ScrollView, Text, View } from '@tarojs/components';
import type { AgentInfo, AgentSession, CaptureMode } from '@aeye/protocol';
import type { SelectedTarget } from '../../services/aeyeClient';
import type { MiniThemeSpec, ThemeId } from '../../services/theme';
import { rpx } from '../../services/rpx';
import { getSessionProjectKey, groupSessionsByProject } from '../../services/sessionGroups';
import { AgentBadge, VectorIcon, type V18IconName } from '../VectorIcon';

export type CaptureHudMode = 'agent' | 'settings' | null;

const MODE_OPTIONS: Array<{ value: CaptureMode; label: string; icon: V18IconName }> = [
  { value: 'save_only', label: '仅保存文件', icon: 'save' },
  { value: 'inject_input', label: '注入 Agent 输入框', icon: 'inject' },
  { value: 'auto_send', label: '直接发送并执行', icon: 'flash' },
];

const HUD_COLORS: Record<ThemeId, { active: string; text: string; muted: string }> = {
  A: { active: '#ffffff', text: '#e6e8ea', muted: '#9499a0' },
  B: { active: '#c3f849', text: '#eaece8', muted: '#8f938a' },
  C: { active: '#8df4a1', text: '#e4eae6', muted: '#889690' },
  D: { active: '#a694ff', text: '#ecebf2', muted: '#9490a3' },
};

interface CaptureHudProps {
  hud: CaptureHudMode;
  theme: MiniThemeSpec;
  agents: AgentInfo[];
  target: SelectedTarget;
  sessionsMap: Record<string, AgentSession[]>;
  captureMode: CaptureMode;
  copyToClipboard: boolean;
  waitAgentReply: boolean;
  onClose: () => void;
  onSelectTarget: (next: SelectedTarget, closeHud?: boolean) => void;
  onSelectMode: (mode: CaptureMode) => void;
  onToggleCopyToClipboard: () => void;
  onToggleWaitAgentReply: () => void;
}

interface AgentSessionHudPanelProps {
  theme: MiniThemeSpec;
  agents: AgentInfo[];
  target: SelectedTarget;
  sessionsMap: Record<string, AgentSession[]>;
  onClose: () => void;
  onSelectTarget: (next: SelectedTarget, closeHud?: boolean) => void;
  topOffsetClass?: string;
}

export function AgentSessionHudPanel({
  theme,
  agents,
  target,
  sessionsMap,
  onClose,
  onSelectTarget,
  topOffsetClass = '',
}: AgentSessionHudPanelProps) {
  const sessions = sessionsMap[target.agentId] || [];
  const hudColors = HUD_COLORS[theme.id];
  const activeColor = hudColors.active;
  const [projectToggleMap, setProjectToggleMap] = useState<Record<string, boolean>>({});
  const [projectShowAllMap, setProjectShowAllMap] = useState<Record<string, boolean>>({});

  const activeTargetProjectKey = target.cwd
    ? getSessionProjectKey({ cwd: target.cwd })
    : undefined;

  const renderSessionRow = (s: AgentSession, nested: boolean) => {
    const active = target.sessionId === s.id;
    return (
      <View
        key={s.id}
        className={`v18-hud-row ${nested ? 'v18-hud-row--nested' : ''} ${active ? 'on' : ''}`}
        onClick={() =>
          onSelectTarget(
            {
              agentId: target.agentId,
              sessionId: s.id,
              sessionTitle: s.title || s.id,
              cwd: s.cwd,
            },
            true
          )
        }
      >
        <Text
          className='v18-hud-row-text'
          style={{ color: active ? activeColor : hudColors.text }}
        >
          {s.title || s.id}
        </Text>
        {active && (
          <VectorIcon name='check' theme={theme} color={activeColor} size={32} />
        )}
      </View>
    );
  };

  return (
    <View
      className={`v18-hud-panel v18-hud-panel--agent ${topOffsetClass}`}
      onClick={(e) => e.stopPropagation()}
    >
      <View className='v18-hud-head'>
        <Text className='v18-hud-label mono-font'>TARGET AGENT</Text>
        <View className='v18-hud-close' onClick={onClose}>
          <VectorIcon name='close' theme={theme} color={hudColors.muted} size={30} />
        </View>
      </View>

      <View className='v18-hud-agent-grid'>
        {agents.map((ag) => {
          const active = ag.id === target.agentId;
          return (
            <View
              key={ag.id}
              className={`v18-hud-agent-chip ${active ? 'on' : ''} ${
                !ag.available ? 'dim' : ''
              }`}
              onClick={() =>
                onSelectTarget(
                  {
                    agentId: ag.id,
                    sessionId: 'new',
                    sessionTitle: '默认新会话',
                  },
                  false
                )
              }
            >
              <AgentBadge agentId={ag.id} size={36} />
              <Text className='v18-hud-agent-name mono-font'>{ag.name}</Text>
            </View>
          );
        })}
      </View>

      <Text className='v18-hud-label mono-font' style={{ marginTop: rpx(18) }}>
        SESSION
      </Text>

      <ScrollView scrollY className='v18-hud-session-scroll'>
        <View className='v18-hud-list'>
          <View
            className={`v18-hud-row ${target.sessionId === 'new' ? 'on' : ''}`}
            onClick={() =>
              onSelectTarget(
                {
                  agentId: target.agentId,
                  sessionId: 'new',
                  sessionTitle: '默认新会话',
                },
                true
              )
            }
          >
            <Text
              className='v18-hud-row-text mono-font'
              style={{
                color: target.sessionId === 'new' ? activeColor : hudColors.text,
              }}
            >
              默认新会话
            </Text>
            {target.sessionId === 'new' && (
              <VectorIcon name='check' theme={theme} color={activeColor} size={32} />
            )}
          </View>

          {(() => {
            const groups = groupSessionsByProject(sessions);
            const hasNamedProject = groups.some((g) => !g.isFallback);

            if (!hasNamedProject) {
              return sessions.map((s) => renderSessionRow(s, false));
            }

            return groups.map((group, gIdx) => {
              const toggleId = `${target.agentId}::${group.key}`;
              const hasActiveChild =
                group.sessions.some((s) => s.id === target.sessionId) ||
                (activeTargetProjectKey !== undefined &&
                  activeTargetProjectKey === group.key);
              const defaultOpen = hasActiveChild || gIdx === 0;
              const isGroupOpen =
                toggleId in projectToggleMap ? projectToggleMap[toggleId] : defaultOpen;
              const showAll = Boolean(projectShowAllMap[toggleId]);
              const limitPerGroup = 6;
              const visibleSessions = showAll
                ? group.sessions
                : group.sessions.slice(0, limitPerGroup);
              const hiddenCount = group.sessions.length - visibleSessions.length;

              return (
                <View key={group.key} className='v18-hud-project-group'>
                  <View
                    className='v18-hud-project-head'
                    onClick={() =>
                      setProjectToggleMap((prev) => ({
                        ...prev,
                        [toggleId]: !isGroupOpen,
                      }))
                    }
                  >
                    <VectorIcon
                      name='folder'
                      theme={theme}
                      color={hasActiveChild ? activeColor : hudColors.muted}
                      size={24}
                    />
                    <Text
                      className='v18-hud-project-name'
                      style={{ color: hasActiveChild ? activeColor : hudColors.muted }}
                    >
                      {group.name}
                    </Text>
                    <Text
                      className='v18-hud-project-count mono-font'
                      style={{ color: hudColors.muted }}
                    >
                      {group.sessions.length}
                    </Text>
                    <VectorIcon
                      name={isGroupOpen ? 'down' : 'arrow'}
                      theme={theme}
                      color={hudColors.muted}
                      size={24}
                    />
                  </View>
                  {isGroupOpen && (
                    <>
                      {visibleSessions.map((s) => renderSessionRow(s, true))}
                      {hiddenCount > 0 && (
                        <View
                          className='v18-hud-project-more'
                          style={{ color: hudColors.muted }}
                          onClick={() =>
                            setProjectShowAllMap((prev) => ({
                              ...prev,
                              [toggleId]: true,
                            }))
                          }
                        >
                          <Text>显示其余 {hiddenCount} 条</Text>
                        </View>
                      )}
                    </>
                  )}
                </View>
              );
            });
          })()}
        </View>
      </ScrollView>
    </View>
  );
}

export function CaptureHud({
  hud,
  theme,
  agents,
  target,
  sessionsMap,
  captureMode,
  copyToClipboard,
  waitAgentReply,
  onClose,
  onSelectTarget,
  onSelectMode,
  onToggleCopyToClipboard,
  onToggleWaitAgentReply,
}: CaptureHudProps) {
  if (!hud) return null;

  const hudColors = HUD_COLORS[theme.id];
  const activeColor = hudColors.active;

  return (
    <View className='v18-hud-backdrop' onClick={onClose}>
      {hud === 'agent' ? (
        <AgentSessionHudPanel
          theme={theme}
          agents={agents}
          target={target}
          sessionsMap={sessionsMap}
          onClose={onClose}
          onSelectTarget={onSelectTarget}
        />
      ) : (
        <View
          className='v18-hud-panel v18-hud-panel--settings'
          onClick={(e) => e.stopPropagation()}
        >
          <View className='v18-hud-head'>
            <Text className='v18-hud-label'>拍摄后</Text>
            <View className='v18-hud-close' onClick={onClose}>
              <VectorIcon name='close' theme={theme} color={hudColors.muted} size={30} />
            </View>
          </View>

          <View className='v18-hud-list'>
            {MODE_OPTIONS.map((item) => {
              const chosen = captureMode === item.value;
              const color = chosen ? activeColor : hudColors.text;
              return (
                <View
                  key={item.value}
                  className={`v18-hud-row ${chosen ? 'on' : ''}`}
                  onClick={() => onSelectMode(item.value)}
                >
                  <VectorIcon name={item.icon} theme={theme} color={color} size={34} />
                  <Text className='v18-hud-row-text' style={{ color }}>
                    {item.label}
                  </Text>
                  {chosen && (
                    <VectorIcon name='check' theme={theme} color={activeColor} size={32} />
                  )}
                </View>
              );
            })}
          </View>

          <Text className='v18-hud-label' style={{ marginTop: rpx(20) }}>
            附加选项
          </Text>

          <View className='v18-hud-list'>
            <View
              className={`v18-hud-row ${copyToClipboard ? 'on' : ''}`}
              onClick={onToggleCopyToClipboard}
            >
              <VectorIcon
                name='copy'
                theme={theme}
                color={copyToClipboard ? activeColor : hudColors.text}
                size={34}
              />
              <Text
                className='v18-hud-row-text'
                style={{ color: copyToClipboard ? activeColor : hudColors.text }}
              >
                同时复制到剪切板
              </Text>
              <Text className={`v18-hud-pill-state ${copyToClipboard ? 'on' : ''}`}>
                {copyToClipboard ? '开' : '关'}
              </Text>
            </View>

            <View
              className={`v18-hud-row ${waitAgentReply ? 'on' : ''}`}
              onClick={onToggleWaitAgentReply}
            >
              <VectorIcon
                name='arrow'
                theme={theme}
                color={waitAgentReply ? activeColor : hudColors.text}
                size={34}
              />
              <Text
                className='v18-hud-row-text'
                style={{ color: waitAgentReply ? activeColor : hudColors.text }}
              >
                手机端同步等待回复
              </Text>
              <Text className={`v18-hud-pill-state ${waitAgentReply ? 'on' : ''}`}>
                {waitAgentReply ? '开' : '关'}
              </Text>
            </View>
          </View>
        </View>
      )}
    </View>
  );
}
