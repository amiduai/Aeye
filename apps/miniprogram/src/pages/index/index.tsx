import { useCallback, useEffect, useRef, useState } from 'react';
import Taro, { useDidShow } from '@tarojs/taro';
import { ScrollView, Text, View } from '@tarojs/components';
import type { AgentId, AgentInfo, AgentSession, ServerEvent } from '@aeye/protocol';
import {
  checkHealth,
  fetchAgents,
  fetchSessions,
  injectImages,
  loadSavedConnection,
  loadSelectedTarget,
  pairFromUri,
  saveSelectedTarget,
  uploadLocalImage,
  wsManager,
  type SavedConnection,
  type SelectedTarget,
} from '../../services/aeyeClient';
import './index.scss';

const AGENT_LIST: AgentInfo[] = [
  { id: 'antigravity', name: 'Antigravity', cliName: 'agy', available: false },
  { id: 'codex', name: 'Codex', cliName: 'codex', available: false },
  { id: 'workbuddy', name: 'WorkBuddy', cliName: 'workbuddy', available: false },
  { id: 'claude', name: 'Claude', cliName: 'claude', available: false },
];

function formatTime(timestamp?: number): string {
  if (!timestamp) return '';
  const diffSec = Math.floor((Date.now() - timestamp) / 1000);
  if (diffSec < 60) return '刚刚';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}分钟前`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}小时前`;
  return `${Math.floor(diffSec / 86400)}天前`;
}

export default function IndexPage() {
  const [conn, setConn] = useState<SavedConnection | null>(null);
  const [online, setOnline] = useState(false);
  const [autoInject, setAutoInject] = useState(false);
  const [agents, setAgents] = useState<AgentInfo[]>(AGENT_LIST);
  const [target, setTarget] = useState<SelectedTarget>(() => loadSelectedTarget());
  const [agentSessionsMap, setAgentSessionsMap] = useState<Record<string, AgentSession[]>>({
    antigravity: [],
    codex: [],
    workbuddy: [],
    claude: [],
  });
  const [expandedMap, setExpandedMap] = useState<Record<string, boolean>>({
    antigravity: true,
    codex: false,
    workbuddy: false,
    claude: false,
    gallery: false,
  });
  const [statusText, setStatusText] = useState<string | null>(null);
  const [latestTask, setLatestTask] = useState<{
    taskId: string;
    agentId: AgentId;
    status: 'running' | 'completed' | 'error';
    summary: string;
  } | null>(null);

  const loadAllSessions = useCallback(async (c: SavedConnection, agentList: AgentInfo[]) => {
    const nextMap: Record<string, AgentSession[]> = {};
    await Promise.all(
      agentList.map(async (agent) => {
        if (agent.available) {
          try {
            const list = await fetchSessions(c, agent.id, 10);
            nextMap[agent.id] = list;
          } catch {
            nextMap[agent.id] = [];
          }
        } else {
          nextMap[agent.id] = [];
        }
      })
    );
    setAgentSessionsMap((prev) => ({ ...prev, ...nextMap }));
  }, []);

  const syncState = useCallback(async () => {
    const saved = loadSavedConnection();
    setConn(saved);
    const savedTarget = loadSelectedTarget();
    setTarget(savedTarget);

    if (!saved) {
      setOnline(false);
      try {
        await Taro.hideTabBar({ animation: false });
      } catch {
        // ignore
      }
      return;
    }

    try {
      await checkHealth(saved.host, saved.port, saved.token, 2500);
      setOnline(true);
      try {
        await Taro.showTabBar({ animation: true });
      } catch {
        // ignore
      }
      wsManager.connect(saved);

      const detected = await fetchAgents(saved);
      const activeList = detected.length ? detected : AGENT_LIST;
      setAgents(activeList);

      const currentValid = activeList.find((a) => a.id === savedTarget.agentId && a.available);
      const firstAvailable = activeList.find((a) => a.available);
      const activeAgentId = (currentValid ?? firstAvailable)?.id ?? savedTarget.agentId;

      if (activeAgentId !== savedTarget.agentId) {
        const nextTarget: SelectedTarget = {
          agentId: activeAgentId,
          sessionId: 'new',
          sessionTitle: '新建会话',
        };
        setTarget(nextTarget);
        saveSelectedTarget(nextTarget);
      }

      await loadAllSessions(saved, activeList);
    } catch {
      setOnline(false);
      try {
        await Taro.hideTabBar({ animation: false });
      } catch {
        // ignore
      }
    }
  }, [loadAllSessions]);

  useDidShow(() => {
    void syncState();
  });

  useEffect(() => {
    const unsub = wsManager.subscribe((evt: ServerEvent) => {
      if (evt.type === 'task.started') {
        setLatestTask({
          taskId: evt.taskId,
          agentId: evt.agentId,
          status: 'running',
          summary: '正在分析图片…',
        });
      } else if (evt.type === 'task.delta') {
        setLatestTask((prev) =>
          prev && prev.taskId === evt.taskId
            ? { ...prev, summary: (prev.summary === '正在分析图片…' ? '' : prev.summary) + evt.text }
            : prev
        );
      } else if (evt.type === 'task.completed') {
        setLatestTask((prev) =>
          prev && prev.taskId === evt.taskId
            ? { ...prev, status: 'completed', summary: evt.finalText || '执行完成' }
            : prev
        );
      } else if (evt.type === 'task.error') {
        setLatestTask((prev) =>
          prev && prev.taskId === evt.taskId
            ? { ...prev, status: 'error', summary: evt.message }
            : prev
        );
      }
    });
    return unsub;
  }, []);

  const handleScanPair = async () => {
    try {
      const res = await Taro.scanCode({ onlyFromCamera: false });
      Taro.showLoading({ title: '连接中…' });
      const connected = await pairFromUri(res.result);
      Taro.hideLoading();
      Taro.showToast({ title: `已连接 ${connected.deviceName}`, icon: 'success' });
      await syncState();
    } catch (err) {
      Taro.hideLoading();
      const msg = err instanceof Error ? err.message : '连接失败';
      if (!msg.includes('cancel')) {
        Taro.showToast({ title: msg, icon: 'none' });
      }
    }
  };

  const handleManualPairPrompt = () => {
    (Taro.showModal as any)({
      title: '手动连接',
      content: '',
      editable: true,
      placeholderText: '粘贴电脑端 aeye://pair?...',
      success: (res: any) => {
        if (res.confirm && res.content?.trim()) {
          Taro.showLoading({ title: '连接中…' });
          pairFromUri(res.content.trim())
            .then(async (connected) => {
              Taro.hideLoading();
              Taro.showToast({ title: `已连接 ${connected.deviceName}`, icon: 'success' });
              await syncState();
            })
            .catch((err: unknown) => {
              Taro.hideLoading();
              Taro.showToast({
                title: err instanceof Error ? err.message : '配对失败',
                icon: 'none',
              });
            });
        }
      },
    });
  };

  const toggleExpand = (key: string) => {
    setExpandedMap((prev) => ({
      ...prev,
      [key]: !prev[key],
    }));
  };

  const handleSelectSession = (
    agentId: AgentId,
    sessionId: string,
    sessionTitle: string,
    cwd?: string
  ) => {
    const next: SelectedTarget = {
      agentId,
      sessionId,
      sessionTitle,
      cwd,
    };
    setTarget(next);
    saveSelectedTarget(next);
    const agent = agents.find((a) => a.id === agentId);
    Taro.showToast({
      title: `已选定 ${agent?.name || agentId} · ${sessionTitle}`,
      icon: 'none',
    });
  };

  const isLongPressRef = useRef(false);
  const pressTimerRef = useRef<any>(null);

  const startPressTimer = () => {
    isLongPressRef.current = false;
    if (pressTimerRef.current) clearTimeout(pressTimerRef.current);
    pressTimerRef.current = setTimeout(() => {
      isLongPressRef.current = true;
      void handleCapture('camera', 'video');
    }, 450);
  };

  const cancelPressTimer = () => {
    if (pressTimerRef.current) {
      clearTimeout(pressTimerRef.current);
      pressTimerRef.current = null;
    }
  };

  const handleLongPress = () => {
    cancelPressTimer();
    isLongPressRef.current = true;
    void handleCapture('camera', 'video');
  };

  const handleShutterClick = () => {
    cancelPressTimer();
    if (isLongPressRef.current) {
      isLongPressRef.current = false;
      return;
    }
    void handleCapture('camera', 'image');
  };

  const handleCapture = async (
    source: 'camera' | 'album',
    mediaType: 'image' | 'video' = 'image'
  ) => {
    if (!conn || !online) {
      Taro.showToast({ title: '请先扫码连接电脑', icon: 'none' });
      return;
    }

    try {
      let filePaths: string[] = [];

      if (source === 'camera' && mediaType === 'video') {
        try {
          await Taro.vibrateShort({ type: 'medium' });
        } catch {
          // ignore
        }

        try {
          // 优先使用专用录制短视频 API，直通微信原生录屏
          const vid = await Taro.chooseVideo({
            sourceType: ['camera'],
            maxDuration: 15,
            camera: 'back',
          });
          if (vid.tempFilePath) {
            filePaths.push(vid.tempFilePath);
          }
        } catch {
          // 降级使用 chooseMedia
          const picked = await Taro.chooseMedia({
            count: 1,
            mediaType: ['video'],
            sourceType: ['camera'],
            maxDuration: 15,
            camera: 'back',
          });
          filePaths = (picked.tempFiles ?? []).map((f) => f.tempFilePath).filter(Boolean);
        }
      } else {
        const picked = await Taro.chooseMedia({
          count: source === 'camera' ? 1 : 9,
          mediaType: [mediaType],
          sourceType: [source],
          sizeType: ['original'],
          maxDuration: 15,
          camera: 'back',
        });
        filePaths = (picked.tempFiles ?? []).map((f) => f.tempFilePath).filter(Boolean);
      }

      if (!filePaths.length) return;

      const batchId = `b_${Date.now().toString(36)}`;
      const uploadedIds: string[] = [];

      for (let i = 0; i < filePaths.length; i++) {
        const isVid = mediaType === 'video';
        setStatusText(`正在传输${isVid ? '视频' : '图片'} ${i + 1}/${filePaths.length}…`);
        const res = await uploadLocalImage(conn, filePaths[i], batchId, target);
        uploadedIds.push(res.image.id);
      }

      if (!autoInject) {
        setStatusText(null);
        const isVid = mediaType === 'video';
        Taro.showToast({
          title: isVid ? '视频已送入电脑输入框' : `已送入电脑输入框 (${uploadedIds.length}张)`,
          icon: 'success',
        });
        return;
      }

      setStatusText(`正在唤醒 ${target.agentId}…`);
      const injectRes = await injectImages(conn, {
        agentId: target.agentId,
        sessionId: target.sessionId,
        cwd: target.cwd,
        imageIds: uploadedIds,
      });

      setStatusText(null);
      setLatestTask({
        taskId: injectRes.taskId,
        agentId: injectRes.agentId,
        status: 'running',
        summary: '已送达会话，正在等待响应…',
      });
      Taro.showToast({ title: '已注入会话', icon: 'success' });
    } catch (err) {
      setStatusText(null);
      const msg = err instanceof Error ? err.message : '操作中断';
      if (!msg.includes('cancel')) {
        Taro.showToast({ title: msg, icon: 'none' });
      }
    }
  };

  const handleChooseAlbum = async () => {
    try {
      const res = await Taro.showActionSheet({
        itemList: ['从相册选照片', '从相册选短视频'],
      });
      if (res.tapIndex === 0) {
        void handleCapture('album', 'image');
      } else if (res.tapIndex === 1) {
        void handleCapture('album', 'video');
      }
    } catch {
      // cancel
    }
  };

  // 1. 未配对：整屏就一个核心扫码入口，没有任何多余杂质
  if (!conn || !online) {
    return (
      <View className='screen-container unbonded-screen'>
        <View className='unbonded-top'>
          <Text className='brand-title'>Aeye</Text>
          <Text className='brand-tagline'>手机作为电脑 Agent 的无线眼睛</Text>
        </View>

        <View className='unbonded-center'>
          <View className='scan-viewfinder' onClick={() => void handleScanPair()}>
            <View className='viewfinder-corner corner-tl' />
            <View className='viewfinder-corner corner-tr' />
            <View className='viewfinder-corner corner-bl' />
            <View className='viewfinder-corner corner-br' />
            <View className='viewfinder-pulse' />
            <View className='viewfinder-center-dot' />
          </View>
          <View className='scan-action-btn' onClick={() => void handleScanPair()}>
            <Text className='scan-action-btn-text'>扫码连接电脑</Text>
          </View>
          <Text className='scan-action-hint'>电脑打开 Aeye 点击托盘图标扫码</Text>
        </View>

        <View className='unbonded-bottom'>
          <Text className='manual-link' onClick={handleManualPairPrompt}>
            手动输入配对码
          </Text>
        </View>
      </View>
    );
  }

  // 2. 扫码配对成功后：展示当前支持的 AI Agent 与 会话/绘画 目录树
  return (
    <View className='screen-container home-screen'>
      {/* 顶部状态与设备胶囊 */}
      <View className='top-bar'>
        <View className='brand-group'>
          <Text className='brand-text'>Aeye</Text>
          <Text className='brand-badge-tag'>已配对</Text>
        </View>
        <View
          className='status-capsule'
          onClick={() => void Taro.switchTab({ url: '/pages/connect/index' })}
        >
          <View className='state-dot' />
          <Text className='state-text'>{conn.deviceName}</Text>
        </View>
      </View>

      {/* 核心操作栏：拍照快门与目标信息 */}
      <View className='capture-action-card'>
        <View className='capture-card-left'>
          <View className='target-indicator-row'>
            <Text className='target-label'>当前注入目标</Text>
            <Text className='target-val mono-font'>
              {target.agentId} / {target.sessionId === 'new' ? '新建会话' : target.sessionTitle}
            </Text>
          </View>
          <Text className='capture-hint'>
            {statusText ||
              (autoInject
                ? '轻触拍照 · 长按录视频 (自动提交)'
                : '轻触拍照 · 长按录视频 (送入输入框)')}
          </Text>
        </View>

        <View className='capture-card-right'>
          <View
            className='shutter-btn-mini'
            onTouchStart={startPressTimer}
            onTouchEnd={cancelPressTimer}
            onLongPress={handleLongPress}
            onClick={handleShutterClick}
          >
            <View className='shutter-btn-inner' />
          </View>
          <View className='capture-sub-buttons'>
            <Text
              className='shutter-btn-caption'
              onClick={() => void handleCapture('camera', 'video')}
            >
              录像
            </Text>
            <Text className='shutter-btn-caption' onClick={() => void handleChooseAlbum()}>
              相册
            </Text>
          </View>
        </View>
      </View>

      {/* 最新任务通知条（有回复时展示） */}
      {latestTask && (
        <View
          className='task-bar-notice'
          onClick={() =>
            void Taro.navigateTo({
              url: `/pages/task/index?taskId=${encodeURIComponent(latestTask.taskId)}`,
            })
          }
        >
          <Text className='task-bar-title'>
            {latestTask.agentId}: {latestTask.summary.slice(0, 18)}…
          </Text>
          <Text
            className='task-bar-state'
            style={{
              color:
                latestTask.status === 'completed'
                  ? 'var(--status-ok)'
                  : latestTask.status === 'error'
                    ? 'var(--status-error)'
                    : 'var(--status-warn)',
            }}
          >
            {latestTask.status === 'completed'
              ? '已完成'
              : latestTask.status === 'error'
                ? '失败'
                : '分析中'}
          </Text>
        </View>
      )}

      {/* AI Agent 与 会话 / 绘画 目录树 */}
      <View className='tree-card'>
        <View className='tree-header-row'>
          <Text className='tree-header-title'>AI Agent 与 会话目录</Text>
          <View className='tree-header-actions'>
            <Text className='tree-mode-toggle' onClick={() => setAutoInject(!autoInject)}>
              {autoInject ? '模式: 后台直接提交' : '模式: 实时送进输入框'}
            </Text>
          </View>
        </View>

        <ScrollView scrollY className='tree-scroll-body'>
          <View className='tree-content-list'>
            {/* 1. 支持的 AI Agent 节点分支 */}
            {agents.map((agent) => {
              const isExpanded = !!expandedMap[agent.id];
              const agentSessions = agentSessionsMap[agent.id] || [];
              const isCurrentAgent = target.agentId === agent.id;

              return (
                <View key={agent.id} className='tree-agent-node'>
                  {/* 一级节点：Agent 根节点 */}
                  <View
                    className={`tree-agent-row ${isCurrentAgent ? 'tree-agent-row--selected' : ''}`}
                    onClick={() => toggleExpand(agent.id)}
                  >
                    <View className='tree-agent-left'>
                      <Text className='tree-chevron-icon'>{isExpanded ? '▾' : '▸'}</Text>
                      <Text className='tree-agent-name'>{agent.name}</Text>
                      <Text className='tree-agent-cli mono-font'>({agent.cliName})</Text>
                    </View>

                    <View className='tree-agent-right'>
                      <View
                        className={`status-pill ${agent.available ? 'status-pill--active' : 'status-pill--off'}`}
                      >
                        <Text className='status-pill-text'>
                          {agent.available ? '在线' : '未启动'}
                        </Text>
                      </View>
                      <Text className='tree-count-text'>{agentSessions.length} 个会话</Text>
                    </View>
                  </View>

                  {/* 二级节点：展开时的会话叶子列表 */}
                  {isExpanded && (
                    <View className='tree-children-container'>
                      {/* 固定选项：新建会话 */}
                      <View
                        className={`tree-leaf-row ${isCurrentAgent && target.sessionId === 'new' ? 'tree-leaf-row--active' : ''}`}
                        onClick={() => handleSelectSession(agent.id, 'new', '新建会话')}
                      >
                        <View className='tree-leaf-left'>
                          <Text className='tree-branch-line'>├─</Text>
                          <Text className='tree-leaf-title tree-leaf-title--new'>+ 新建会话</Text>
                        </View>
                        {isCurrentAgent && target.sessionId === 'new' && (
                          <Text className='tree-leaf-badge'>已选定</Text>
                        )}
                      </View>

                      {/* 活跃历史会话 */}
                      {agentSessions.map((session, idx) => {
                        const isLast = idx === agentSessions.length - 1;
                        const isSelected = isCurrentAgent && target.sessionId === session.id;
                        return (
                          <View
                            key={session.id}
                            className={`tree-leaf-row ${isSelected ? 'tree-leaf-row--active' : ''}`}
                            onClick={() =>
                              handleSelectSession(agent.id, session.id, session.title, session.cwd)
                            }
                          >
                            <View className='tree-leaf-left'>
                              <Text className='tree-branch-line'>{isLast ? '└─' : '├─'}</Text>
                              <Text className='tree-leaf-title'>{session.title || session.id}</Text>
                            </View>
                            <View className='tree-leaf-right'>
                              {session.updatedAt && (
                                <Text className='tree-leaf-time mono-font'>
                                  {formatTime(session.updatedAt)}
                                </Text>
                              )}
                              {isSelected && <Text className='tree-leaf-badge'>已选定</Text>}
                            </View>
                          </View>
                        );
                      })}

                      {agent.available && agentSessions.length === 0 && (
                        <View className='tree-leaf-row tree-leaf-row--empty'>
                          <Text className='tree-branch-line'>└─</Text>
                          <Text className='tree-empty-hint'>暂无历史会话，点击新建会话开始</Text>
                        </View>
                      )}
                    </View>
                  )}
                </View>
              );
            })}

            {/* 2. 绘画与落盘相册节点分支 */}
            <View className='tree-agent-node'>
              <View
                className='tree-agent-row'
                onClick={() => void Taro.switchTab({ url: '/pages/inbox/index' })}
              >
                <View className='tree-agent-left'>
                  <Text className='tree-chevron-icon'>▸</Text>
                  <Text className='tree-agent-name'>绘画落盘与外挂图库</Text>
                </View>
                <View className='tree-agent-right'>
                  <Text className='tree-link-text'>查看目录</Text>
                </View>
              </View>
            </View>
          </View>
        </ScrollView>
      </View>
    </View>
  );
}
