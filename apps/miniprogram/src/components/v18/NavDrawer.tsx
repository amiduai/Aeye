import { useMemo, useState } from 'react';
import { ScrollView, Text, View } from '@tarojs/components';
import type { AgentId, AgentInfo, AgentSession } from '@aeye/protocol';
import type { SavedConnection, SelectedTarget } from '../../services/aeyeClient';
import { getCapsuleMetrics } from '../../services/capsule';
import { getSessionProjectKey, groupSessionsByProject } from '../../services/sessionGroups';
import type { MiniThemeSpec } from '../../services/theme';
import { AgentBadge, VectorIcon } from '../VectorIcon';

interface NavDrawerProps {
  open: boolean;
  theme: MiniThemeSpec;
  conn: SavedConnection | null;
  online: boolean;
  agents: AgentInfo[];
  target: SelectedTarget;
  sessionsMap: Record<string, AgentSession[]>;
  runningKeys: Record<string, boolean>;
  onClose: () => void;
  onSelectSession: (agentId: AgentId, sessionId: string, sessionTitle: string, cwd?: string) => void;
  onNewSession: (agentId: AgentId, cwd?: string, projectName?: string) => void;
  onDisconnect: () => void;
  onConnectDevice: () => void;
  onOpenCaptureSettings: () => void;
  onExitAeye: () => void;
}

export function NavDrawer({
  open,
  theme,
  conn,
  online,
  agents,
  target,
  sessionsMap,
  runningKeys,
  onClose,
  onSelectSession,
  onNewSession,
  onDisconnect,
  onConnectDevice,
  onOpenCaptureSettings,
  onExitAeye,
}: NavDrawerProps) {
  const [expandedAgent, setExpandedAgent] = useState<AgentId | null>(target.agentId);
  const [projectToggleMap, setProjectToggleMap] = useState<Record<string, boolean>>({});
  const [projectShowAllMap, setProjectShowAllMap] = useState<Record<string, boolean>>({});
  const [deviceMenuOpen, setDeviceMenuOpen] = useState(false);
  const metrics = useMemo(() => getCapsuleMetrics(), []);

  if (!open) return null;

  const activeTargetProjectKey = target.cwd
    ? getSessionProjectKey({ cwd: target.cwd })
    : undefined;

  return (
    <View
      className='v18-drawer-scrim'
      onClick={() => {
        setDeviceMenuOpen(false);
        onClose();
      }}
    >
      <View
        className='v18-drawer'
        style={{
          paddingTop: `${metrics.statusBarHeight}px`,
          maxWidth: `${metrics.drawerMaxWidth}px`,
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <View
          className='v18-drawer-title'
          style={{ height: `${metrics.navBarHeight}px` }}
        >
          <Text>Aeye</Text>
          <View
            className='v18-iconbtn'
            onClick={() => {
              setDeviceMenuOpen(false);
              onClose();
            }}
          >
            <VectorIcon name='close' theme={theme} size={42} />
          </View>
        </View>

        <View className='v18-drawer-device'>
          <VectorIcon name='laptop' theme={theme} size={46} />
          <Text className='v18-drawer-device-name mono-font'>
            {conn ? conn.deviceName : '未连接电脑'}
          </Text>
          <View className={`v18-dot ${conn && online ? '' : 'v18-dot--offline'}`} />
          {conn && (
            <View
              className='v18-device-more'
              onClick={() => setDeviceMenuOpen((prev) => !prev)}
            >
              <VectorIcon name='more' theme={theme} size={40} />
            </View>
          )}

          {deviceMenuOpen && conn && (
            <View className='v18-device-menu'>
              <View
                className='v18-device-menu-btn'
                onClick={() => {
                  setDeviceMenuOpen(false);
                  onDisconnect();
                }}
              >
                <VectorIcon name='disconnect' theme={theme} size={38} />
                <Text>断开连接</Text>
              </View>
            </View>
          )}
        </View>

        <ScrollView scrollY className='v18-agent-tree-scroll'>
          <View className='v18-agent-tree'>
            {agents.map((ag) => {
              const isExpanded = expandedAgent === ag.id;
              const isCurrentAgent = target.agentId === ag.id;
              const sessions = sessionsMap[ag.id] || [];

              return (
                <View key={ag.id} className='v18-tree-branch'>
                  <View
                    className='v18-drawer-agent'
                    onClick={() => setExpandedAgent((prev) => (prev === ag.id ? null : ag.id))}
                  >
                    <AgentBadge agentId={ag.id} size={48} />
                    <Text className='v18-drawer-agent-name mono-font'>
                      {ag.name}
                    </Text>
                    <VectorIcon
                      name={isExpanded ? 'down' : 'arrow'}
                      theme={theme}
                      color={theme.muted}
                      size={32}
                    />
                  </View>

                  {isExpanded && (
                    <View className='v18-tree-sessions'>
                      <View
                        className='v18-session-tools'
                        onClick={() => onNewSession(ag.id)}
                      >
                        <VectorIcon name='plus' theme={theme} size={32} />
                        <Text>新建会话</Text>
                      </View>

                      <View
                        className='v18-drawer-session'
                        onClick={() => onSelectSession(ag.id, 'new', '默认新会话')}
                      >
                        <Text
                          className={`v18-drawer-session-name mono-font ${
                            isCurrentAgent && target.sessionId === 'new' ? 'active' : ''
                          }`}
                        >
                          默认新会话
                        </Text>
                        {runningKeys[`${ag.id}::new`] && <View className='v18-dot' />}
                        {isCurrentAgent && target.sessionId === 'new' && (
                          <VectorIcon
                            name='check'
                            theme={theme}
                            color={theme.success}
                            size={34}
                          />
                        )}
                      </View>

                      {(() => {
                        const groups = groupSessionsByProject(sessions);
                        const hasNamedProject = groups.some((g) => !g.isFallback);

                        if (!hasNamedProject) {
                          return sessions.map((s) => {
                            const active = isCurrentAgent && target.sessionId === s.id;
                            const isRunning = Boolean(runningKeys[`${ag.id}::${s.id}`]);
                            return (
                              <View
                                key={s.id}
                                className='v18-drawer-session'
                                onClick={() =>
                                  onSelectSession(ag.id, s.id, s.title || s.id, s.cwd)
                                }
                              >
                                <Text
                                  className={`v18-drawer-session-name mono-font ${
                                    active ? 'active' : ''
                                  }`}
                                >
                                  {s.title || s.id}
                                </Text>
                                {isRunning && <View className='v18-dot' />}
                                {active && (
                                  <VectorIcon
                                    name='check'
                                    theme={theme}
                                    color={theme.success}
                                    size={34}
                                  />
                                )}
                              </View>
                            );
                          });
                        }

                        return groups.map((group, gIdx) => {
                          const toggleId = `${ag.id}::${group.key}`;
                          const hasActiveChild =
                            isCurrentAgent &&
                            (group.sessions.some((s) => s.id === target.sessionId) ||
                              (activeTargetProjectKey !== undefined &&
                                activeTargetProjectKey === group.key));
                          const defaultOpen = hasActiveChild || gIdx === 0;
                          const isGroupOpen =
                            toggleId in projectToggleMap
                              ? projectToggleMap[toggleId]
                              : defaultOpen;

                          return (
                            <View key={group.key} className='v18-drawer-project-group'>
                              <View
                                className='v18-drawer-project'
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
                                  color={hasActiveChild ? theme.accent : theme.muted}
                                  size={28}
                                />
                                <Text
                                  className={`v18-drawer-project-name ${
                                    hasActiveChild ? 'active' : ''
                                  }`}
                                >
                                  {group.name}
                                </Text>
                                {group.cwd && (
                                  <View
                                    className='v18-drawer-project-plus'
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      onNewSession(ag.id, group.cwd, group.name);
                                    }}
                                  >
                                    <VectorIcon
                                      name='plus'
                                      theme={theme}
                                      color={theme.muted}
                                      size={26}
                                    />
                                  </View>
                                )}
                                <VectorIcon
                                  name={isGroupOpen ? 'down' : 'arrow'}
                                  theme={theme}
                                  color={theme.muted}
                                  size={26}
                                />
                              </View>

                              {isGroupOpen && (() => {
                                const showAll = Boolean(projectShowAllMap[toggleId]);
                                const limitPerGroup = 6;
                                const visibleSessions = showAll
                                  ? group.sessions
                                  : group.sessions.slice(0, limitPerGroup);
                                const hiddenCount = group.sessions.length - visibleSessions.length;

                                return (
                                  <>
                                    {visibleSessions.map((s) => {
                                      const active = isCurrentAgent && target.sessionId === s.id;
                                      const isRunning = Boolean(runningKeys[`${ag.id}::${s.id}`]);
                                      return (
                                        <View
                                          key={s.id}
                                          className='v18-drawer-session v18-drawer-session--nested'
                                          onClick={() =>
                                            onSelectSession(ag.id, s.id, s.title || s.id, s.cwd)
                                          }
                                        >
                                          <Text
                                            className={`v18-drawer-session-name ${
                                              active ? 'active' : ''
                                            }`}
                                          >
                                            {s.title || s.id}
                                          </Text>
                                          {isRunning && <View className='v18-dot' />}
                                          {active && (
                                            <VectorIcon
                                              name='check'
                                              theme={theme}
                                              color={theme.success}
                                              size={34}
                                            />
                                          )}
                                        </View>
                                      );
                                    })}
                                    {hiddenCount > 0 && (
                                      <View
                                        className='v18-drawer-project-more'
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
                                );
                              })()}
                            </View>
                          );
                        });
                      })()}
                    </View>
                  )}
                </View>
              );
            })}
          </View>
        </ScrollView>

        <View className='v18-drawer-footer'>
          <View className='v18-drawer-footer-row' onClick={onConnectDevice}>
            <VectorIcon name='plus' theme={theme} size={44} />
            <Text>连接设备</Text>
          </View>
          <View className='v18-drawer-footer-row' onClick={onOpenCaptureSettings}>
            <VectorIcon name='gear' theme={theme} size={44} />
            <Text>拍摄设置</Text>
          </View>
          <View className='v18-drawer-footer-row exit' onClick={onExitAeye}>
            <VectorIcon name='exit' theme={theme} color={theme.muted} size={44} />
            <Text>退出 Aeye</Text>
          </View>
        </View>
        <View className='v18-safe-bottom' />
      </View>
    </View>
  );
}
