import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Taro, { useDidShow } from '@tarojs/taro';
import { Camera, Text, View, type CommonEvent } from '@tarojs/components';
import type {
  AgentId,
  AgentInfo,
  AgentSession,
  AgentSessionMessage,
  CaptureMode,
  InboxImage,
  ServerEvent,
} from '@aeye/protocol';
import {
  buildImageUrl,
  checkHealth,
  clearConnection,
  deleteInboxImage,
  extractErrorMessage,
  fetchAgents,
  fetchInbox,
  fetchSessionMessages,
  fetchSessions,
  fetchTaskDetail,
  injectImages,
  loadCaptureMode,
  loadCopyToClipboard,
  loadSavedConnection,
  loadSelectedTarget,
  loadWaitAgentReply,
  pairFromUri,
  saveCaptureMode,
  saveCopyToClipboard,
  saveSelectedTarget,
  saveWaitAgentReply,
  stopTask,
  tryPairFromDevServer,
  tryPairFromUrlParams,
  uploadLocalImage,
  wsManager,
  type SavedConnection,
  type SelectedTarget,
} from '../../services/aeyeClient';
import {
  loadSavedThemeIndex,
  MINI_THEMES,
  saveThemeIndex,
  syncNativeBarTheme,
} from '../../services/theme';
import { ManualPairModal } from '../../components/ManualPairModal';
import { AgentBadge, VectorIcon } from '../../components/VectorIcon';
import { BottomTabs } from '../../components/v18/BottomTabs';
import { CaptureHud, type CaptureHudMode } from '../../components/v18/CaptureHud';
import { CaptureSettingsView } from '../../components/v18/CaptureSettingsView';
import {
  ChatView,
  type ChatAttachment,
  type ChatMessage,
  type QueuedChatItem,
} from '../../components/v18/ChatView';
import { FilesView } from '../../components/v18/FilesView';
import { HeaderBar, type V18Screen } from '../../components/v18/HeaderBar';
import { HomeViews } from '../../components/v18/HomeViews';
import { NavDrawer } from '../../components/v18/NavDrawer';
import {
  UiPracticeView,
  type PracticePhase,
} from '../../components/v18/UiPracticeView';
import './index.scss';

const DEFAULT_AGENTS: AgentInfo[] = [
  { id: 'codex', name: 'Codex', cliName: 'codex', available: false },
  { id: 'antigravity', name: 'Antigravity', cliName: 'agy', available: false },
  { id: 'workbuddy', name: 'WorkBuddy', cliName: 'workbuddy', available: false },
  { id: 'claude', name: 'Claude', cliName: 'claude', available: false },
];

const MODE_SHORT_LABEL: Record<CaptureMode, string> = {
  save_only: '仅保存',
  inject_input: '注入输入框',
  auto_send: '发送并执行',
};

const isH5Env = process.env.TARO_ENV === 'h5';

function formatDuration(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m < 10 ? '0' : ''}${m}:${s < 10 ? '0' : ''}${s}`;
}

export default function IndexPage() {
  const [themeIndex, setThemeIndex] = useState<number>(() => loadSavedThemeIndex());
  const theme = MINI_THEMES[themeIndex] ?? MINI_THEMES[2];

  const [conn, setConn] = useState<SavedConnection | null>(null);
  const [online, setOnline] = useState(false);
  const [reconnecting, setReconnecting] = useState(false);

  const [screen, setScreen] = useState<V18Screen>(() =>
    loadSavedConnection() ? 'capture' : 'scan'
  );
  const [workspaceMode, setWorkspaceMode] = useState<'capture' | 'chat'>('capture');
  const [settingsReturnTo, setSettingsReturnTo] = useState<V18Screen>('capture');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [captureHud, setCaptureHud] = useState<CaptureHudMode>(null);
  const [showManualPair, setShowManualPair] = useState(false);
  const [practicePhase, setPracticePhase] = useState<PracticePhase>('lobby');

  const [captureMode, setCaptureMode] = useState<CaptureMode>(() => loadCaptureMode());
  const [copyToClipboard, setCopyToClipboard] = useState<boolean>(() => loadCopyToClipboard());
  const [waitAgentReply, setWaitAgentReply] = useState<boolean>(() => loadWaitAgentReply());

  const [agents, setAgents] = useState<AgentInfo[]>(DEFAULT_AGENTS);
  const [target, setTarget] = useState<SelectedTarget>(() => loadSelectedTarget());
  const [sessionsMap, setSessionsMap] = useState<Record<string, AgentSession[]>>({
    codex: [],
    antigravity: [],
    workbuddy: [],
    claude: [],
  });

  // Camera & capture state
  const [flashOn, setFlashOn] = useState(false);
  const [cameraFallback, setCameraFallback] = useState(false);
  const [sendState, setSendState] = useState<'ready' | 'sending' | 'sent' | 'error'>('ready');
  const [sentCount, setSentCount] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isRecording, setIsRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [cancelRecording, setCancelRecording] = useState(false);
  const [chatCapture, setChatCapture] = useState(false);

  // Inbox files state
  const [inboxImages, setInboxImages] = useState<InboxImage[]>([]);
  const [inboxLoading, setInboxLoading] = useState(false);

  // Chat state keyed by `${agentId}::${sessionId}`
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [attachmentsMap, setAttachmentsMap] = useState<Record<string, ChatAttachment[]>>({});
  const [historyMap, setHistoryMap] = useState<Record<string, AgentSessionMessage[]>>({});
  const [historyLoadingMap, setHistoryLoadingMap] = useState<Record<string, boolean>>({});
  const [messagesMap, setMessagesMap] = useState<Record<string, ChatMessage[]>>({});
  const [queuedMap, setQueuedMap] = useState<Record<string, QueuedChatItem[]>>({});
  const [runningKeys, setRunningKeys] = useState<Record<string, boolean>>({});
  const taskToSessionKeyRef = useRef<Record<string, string>>({});
  const loadedHistoryKeysRef = useRef<Set<string>>(new Set());
  const bridgedSessionMapRef = useRef<Record<string, string>>({});
  const bridgedSessionToKeyRef = useRef<Record<string, string>>({});
  const targetRef = useRef(target);
  targetRef.current = target;
  const messagesMapRef = useRef(messagesMap);
  messagesMapRef.current = messagesMap;
  const screenRef = useRef<V18Screen>(screen);
  screenRef.current = screen;

  // Camera / Touch refs
  const cameraCtxRef = useRef<Taro.CameraContext | null>(null);
  const h5VideoRef = useRef<HTMLVideoElement | null>(null);
  const h5StreamRef = useRef<MediaStream | null>(null);
  const [h5CamActive, setH5CamActive] = useState(false);
  const urlPairCheckedRef = useRef(false);
  const pressTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const recordTickRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const isRecordingRef = useRef(false);
  const recordStartedRef = useRef(false);
  const pendingStopRef = useRef(false);
  const recordStartTsRef = useRef(0);
  const cancelRecordingRef = useRef(false);
  const touchStartYRef = useRef(0);
  const micAuthStateRef = useRef<'unknown' | 'granted' | 'denied'>('unknown');

  const currentKey = `${target.agentId}::${target.sessionId}`;

  useEffect(() => {
    syncNativeBarTheme(theme);
  }, [theme]);

  const refreshMicAuth = useCallback(() => {
    if (isH5Env) {
      micAuthStateRef.current = 'granted';
      return;
    }
    void Taro.getSetting({
      success: (res) => {
        const val = res.authSetting?.['scope.record'];
        if (val === true) micAuthStateRef.current = 'granted';
        else if (val === false) micAuthStateRef.current = 'denied';
        else micAuthStateRef.current = 'unknown';
      },
    });
  }, []);

  const ensureMicAuth = useCallback(async (): Promise<boolean> => {
    if (isH5Env) return true;
    if (micAuthStateRef.current === 'granted') return true;
    try {
      await Taro.authorize({ scope: 'scope.record' });
      micAuthStateRef.current = 'granted';
      return true;
    } catch {
      micAuthStateRef.current = 'denied';
      const modal = await Taro.showModal({
        title: '需要麦克风权限',
        content: '长按录像需要开启麦克风权限，是否前往设置开启？',
        confirmText: '去开启',
      });
      if (modal.confirm) {
        await Taro.openSetting();
        refreshMicAuth();
      }
      return false;
    }
  }, [refreshMicAuth]);

  const loadInboxList = useCallback(async (c: SavedConnection) => {
    setInboxLoading(true);
    try {
      const res = await fetchInbox(c, 80);
      const flat = res.batches
        .flatMap((b) => b.images)
        .sort((a, b) => b.createdAt - a.createdAt);
      setInboxImages(flat);
    } catch {
      // ignore transient error
    } finally {
      setInboxLoading(false);
    }
  }, []);

  const loadAllSessions = useCallback(async (c: SavedConnection, agentList: AgentInfo[]) => {
    const nextMap: Record<string, AgentSession[]> = {};
    await Promise.all(
      agentList.map(async (ag) => {
        if (ag.available) {
          try {
            nextMap[ag.id] = await fetchSessions(c, ag.id, 80);
          } catch {
            nextMap[ag.id] = [];
          }
        } else {
          nextMap[ag.id] = [];
        }
      })
    );
    setSessionsMap((prev) => ({ ...prev, ...nextMap }));
  }, []);

  const refreshChatHistory = useCallback(
    async (c: SavedConnection, tgt: SelectedTarget) => {
      if (!tgt.sessionId || tgt.sessionId === 'new') return;
      const key = `${tgt.agentId}::${tgt.sessionId}`;
      const hasCached = loadedHistoryKeysRef.current.has(key);
      if (!hasCached) {
        setHistoryLoadingMap((prev) => ({ ...prev, [key]: true }));
      }
      try {
        const msgs = await fetchSessionMessages(c, tgt.agentId, tgt.sessionId, 60);
        loadedHistoryKeysRef.current.add(key);
        setHistoryMap((prev) => {
          const existing = prev[key];
          if (
            existing &&
            existing.length === msgs.length &&
            existing[existing.length - 1]?.id === msgs[msgs.length - 1]?.id &&
            existing[existing.length - 1]?.text === msgs[msgs.length - 1]?.text
          ) {
            return prev;
          }
          return { ...prev, [key]: msgs };
        });
      } catch {
        // keep existing cache on transient error
      } finally {
        if (!hasCached) {
          setHistoryLoadingMap((prev) => ({ ...prev, [key]: false }));
        }
      }
    },
    []
  );

  const reconcileRunningTasks = useCallback((c: SavedConnection) => {
    const activeTasks: Array<{ sKey: string; taskId: string }> = [];
    for (const [sKey, list] of Object.entries(messagesMapRef.current)) {
      for (const m of list) {
        if (m.status === 'running' && m.taskId) {
          activeTasks.push({ sKey, taskId: m.taskId });
        }
      }
    }
    if (!activeTasks.length) return;

    for (const item of activeTasks) {
      void fetchTaskDetail(c, item.taskId)
        .then((task) => {
          if (!task) return;
          if (task.status === 'running') {
            if (task.output) {
              setMessagesMap((prev) => ({
                ...prev,
                [item.sKey]: (prev[item.sKey] || []).map((m) =>
                  m.taskId === item.taskId && m.status === 'running' && task.output.length > m.output.length
                    ? { ...m, output: task.output }
                    : m
                ),
              }));
            }
            return;
          }
          if (task.status === 'completed' && task.sessionId && task.sessionId !== 'new') {
            bridgedSessionMapRef.current[item.sKey] = task.sessionId;
          }
          setMessagesMap((prev) => ({
            ...prev,
            [item.sKey]: (prev[item.sKey] || []).map((m) => {
              if (m.taskId !== item.taskId || m.status !== 'running') return m;
              if (task.status === 'completed') {
                return { ...m, status: 'done', output: task.output || m.output };
              }
              if (task.status === 'stopped') {
                return { ...m, status: 'stopped' };
              }
              return { ...m, status: 'error', error: task.error || '执行失败' };
            }),
          }));
          setRunningKeys((prev) => ({ ...prev, [item.sKey]: false }));
        })
        .catch(() => {
          // ignore transient poll error
        });
    }
  }, []);

  const syncState = useCallback(
    async (nextScreenAfterConnect?: V18Screen) => {
      const saved = loadSavedConnection();
      setConn(saved);
      const savedTarget = loadSelectedTarget();
      setTarget(savedTarget);
      setCaptureMode(loadCaptureMode());
      setCopyToClipboard(loadCopyToClipboard());
      setWaitAgentReply(loadWaitAgentReply());

      if (!saved) {
        setOnline(false);
        return;
      }

      try {
        await checkHealth(saved.host, saved.port, saved.token, 2500);
        setOnline(true);
        wsManager.connect(saved);

        const detected = await fetchAgents(saved);
        const activeList = detected.length ? detected : DEFAULT_AGENTS;
        setAgents(activeList);

        const currentValid = activeList.find((a) => a.id === savedTarget.agentId && a.available);
        const firstAvailable = activeList.find((a) => a.available);
        const activeAgentId = (currentValid ?? firstAvailable)?.id ?? savedTarget.agentId;

        let resolvedTarget = savedTarget;
        if (activeAgentId !== savedTarget.agentId) {
          resolvedTarget = {
            agentId: activeAgentId,
            sessionId: 'new',
            sessionTitle: '默认新会话',
          };
          setTarget(resolvedTarget);
          saveSelectedTarget(resolvedTarget);
        }

        if (nextScreenAfterConnect) {
          setScreen(nextScreenAfterConnect);
        }

        void loadAllSessions(saved, activeList);
        void loadInboxList(saved);
        reconcileRunningTasks(saved);
        if ((nextScreenAfterConnect ?? screenRef.current) === 'chat') {
          void refreshChatHistory(saved, resolvedTarget);
        }
      } catch {
        setOnline(false);
      }
    },
    [loadAllSessions, loadInboxList, reconcileRunningTasks, refreshChatHistory]
  );

  useDidShow(() => {
    if (isH5Env && !urlPairCheckedRef.current) {
      urlPairCheckedRef.current = true;
      void (async () => {
        const fromUrl = await tryPairFromUrlParams();
        if (fromUrl) {
          Taro.showToast({ title: `已连接 ${fromUrl.deviceName}`, icon: 'success' });
          await syncState('capture');
          return;
        }
        if (!loadSavedConnection()) {
          const fromDev = await tryPairFromDevServer();
          if (fromDev) {
            Taro.showToast({ title: `已连接 ${fromDev.deviceName}`, icon: 'success' });
            await syncState('capture');
            return;
          }
        }
        await syncState();
      })();
    } else {
      void syncState();
    }
    refreshMicAuth();
  });

  // H5 live WebRTC preview on capture screen (gracefully falls back when blocked/unavailable)
  useEffect(() => {
    if (!isH5Env) return;
    const shouldStream = screen === 'capture' && !drawerOpen && !showManualPair;
    if (!shouldStream) {
      if (h5StreamRef.current) {
        h5StreamRef.current.getTracks().forEach((t) => t.stop());
        h5StreamRef.current = null;
      }
      setH5CamActive(false);
      return;
    }

    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setH5CamActive(false);
      return;
    }

    let cancelled = false;
    void navigator.mediaDevices
      .getUserMedia({ video: { facingMode: 'environment' }, audio: false })
      .then((stream) => {
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        h5StreamRef.current = stream;
        if (h5VideoRef.current) {
          h5VideoRef.current.srcObject = stream;
          void h5VideoRef.current.play().catch(() => {});
        }
        setH5CamActive(true);
      })
      .catch(() => {
        if (!cancelled) setH5CamActive(false);
      });

    return () => {
      cancelled = true;
      if (h5StreamRef.current) {
        h5StreamRef.current.getTracks().forEach((t) => t.stop());
        h5StreamRef.current = null;
      }
      setH5CamActive(false);
    };
  }, [screen, drawerOpen, showManualPair]);

  // Subscribe to live WS events for Chat streaming, Desktop session sync & Inbox refresh
  useEffect(() => {
    const unsub = wsManager.subscribe((evt: ServerEvent) => {
      if (evt.type === 'inbox.updated' && conn) {
        void loadInboxList(conn);
        return;
      }

      if (evt.type === 'session.messages') {
        const rawKey = `${evt.agentId}::${evt.sessionId}`;
        const sKey = bridgedSessionToKeyRef.current[rawKey] || rawKey;
        loadedHistoryKeysRef.current.add(sKey);
        setHistoryLoadingMap((prev) => (prev[sKey] ? { ...prev, [sKey]: false } : prev));
        setHistoryMap((prev) => {
          const existing = prev[sKey];
          if (
            existing &&
            existing.length === evt.messages.length &&
            existing[existing.length - 1]?.id === evt.messages[evt.messages.length - 1]?.id &&
            existing[existing.length - 1]?.text === evt.messages[evt.messages.length - 1]?.text
          ) {
            return prev;
          }
          return { ...prev, [sKey]: evt.messages };
        });

        // Remove settled local `done` bubbles once the full user+assistant turn is in desktop history
        const currentLocal = messagesMapRef.current[sKey];
        if (currentLocal && currentLocal.some((m) => m.status === 'done')) {
          const settledIds = new Set<string>();
          for (const localMsg of currentLocal) {
            if (localMsg.status !== 'done') continue;
            const trimmedText = localMsg.text.trim();
            const trimmedOut = localMsg.output.trim();
            let userIdx = -1;
            if (trimmedText) {
              const needle = trimmedText.slice(0, 32);
              for (let i = evt.messages.length - 1; i >= 0; i -= 1) {
                if (evt.messages[i]?.role === 'user' && evt.messages[i].text.includes(needle)) {
                  userIdx = i;
                  break;
                }
              }
            }
            const hasAssistantAfterUser =
              userIdx >= 0 && evt.messages.slice(userIdx + 1).some((m) => m.role === 'assistant');
            const matchesTailOutput =
              Boolean(trimmedOut) &&
              evt.messages
                .slice(-2)
                .some(
                  (m) =>
                    m.role === 'assistant' &&
                    m.text.trim().includes(trimmedOut.slice(0, 32)),
                );
            if (hasAssistantAfterUser || (!trimmedText && matchesTailOutput)) {
              settledIds.add(localMsg.id);
            }
          }
          if (settledIds.size > 0) {
            setMessagesMap((prev) => {
              const list = prev[sKey];
              if (!list) return prev;
              const filtered = list.filter((m) => !settledIds.has(m.id));
              if (filtered.length === list.length) return prev;
              return { ...prev, [sKey]: filtered };
            });
          }
        }
        return;
      }

      if (
        evt.type === 'task.delta' ||
        evt.type === 'task.completed' ||
        evt.type === 'task.error' ||
        evt.type === 'task.stopped'
      ) {
        const sKey = taskToSessionKeyRef.current[evt.taskId];
        if (!sKey) return;

        setMessagesMap((prev) => {
          const list = prev[sKey] || [];
          const nextList = list.map((msg) => {
            if (msg.taskId !== evt.taskId) return msg;
            if (msg.status === 'stopped') return msg;
            if (evt.type === 'task.delta') {
              return { ...msg, output: msg.output + evt.text };
            }
            if (evt.type === 'task.completed') {
              return {
                ...msg,
                status: 'done' as const,
                output: evt.finalText || msg.output,
              };
            }
            if (evt.type === 'task.stopped') {
              return { ...msg, status: 'stopped' as const };
            }
            return {
              ...msg,
              status: 'error' as const,
              error: evt.message,
            };
          });
          return { ...prev, [sKey]: nextList };
        });

        if (evt.type === 'task.completed' && evt.sessionId && evt.sessionId !== 'new') {
          bridgedSessionMapRef.current[sKey] = evt.sessionId;
          bridgedSessionToKeyRef.current[`${evt.agentId}::${evt.sessionId}`] = sKey;
          const activeKey = `${targetRef.current.agentId}::${targetRef.current.sessionId}`;
          if (screenRef.current === 'chat' && sKey === activeKey) {
            wsManager.watchSession(evt.agentId, evt.sessionId);
          }
        }

        if (
          evt.type === 'task.completed' ||
          evt.type === 'task.error' ||
          evt.type === 'task.stopped'
        ) {
          setRunningKeys((prev) => ({ ...prev, [sKey]: false }));
        }
      }
    });
    return unsub;
  }, [conn, loadInboxList]);

  // Fallback poll for any running chat tasks in case WebSocket events are missed
  useEffect(() => {
    if (!conn || !online) return;
    const hasRunning = Object.values(messagesMap).some((list) =>
      list.some((m) => m.status === 'running' && m.taskId)
    );
    if (!hasRunning) return;

    const timer = setInterval(() => {
      reconcileRunningTasks(conn);
    }, 2500);

    return () => clearInterval(timer);
  }, [conn, online, messagesMap, reconcileRunningTasks]);

  // Keep desktop session messages synced in real time whenever ChatView is visible
  useEffect(() => {
    const watchedId = bridgedSessionMapRef.current[currentKey] || target.sessionId;
    if (screen === 'chat' && conn && online && watchedId !== 'new') {
      wsManager.connect(conn);
      wsManager.watchSession(target.agentId, watchedId);
    } else {
      wsManager.watchSession(null, null);
    }
  }, [screen, conn, online, currentKey, target.agentId, target.sessionId]);

  useEffect(() => {
    return () => {
      if (pressTimerRef.current) clearTimeout(pressTimerRef.current);
      if (recordTickRef.current) clearInterval(recordTickRef.current);
    };
  }, []);

  const goScreen = useCallback(
    (next: V18Screen) => {
      if (next !== 'capture' && next !== 'chat') {
        setChatCapture(false);
      }
      setDrawerOpen(false);
      setCaptureHud(null);
      if (
        (!conn || !online) &&
        (next === 'capture' || next === 'chat' || next === 'files')
      ) {
        setScreen('scan');
        return;
      }
      if (next === 'capture' || next === 'chat') {
        setWorkspaceMode(next);
      }
      setScreen(next);
      if (next === 'files' && conn && online) {
        void loadInboxList(conn);
      } else if (next === 'chat' && conn && online) {
        void loadAllSessions(conn, agents);
      }
    },
    [conn, online, agents, loadInboxList, loadAllSessions]
  );

  const handleSelectTheme = (idx: number) => {
    setThemeIndex(idx);
    saveThemeIndex(idx);
  };

  const handleScanPair = async () => {
    if (isH5Env) {
      Taro.showLoading({ title: '连接本机中…' });
      const devPaired = await tryPairFromDevServer();
      Taro.hideLoading();
      if (devPaired) {
        Taro.showToast({ title: `已连接 ${devPaired.deviceName}`, icon: 'success' });
        await syncState('capture');
        return;
      }
      setShowManualPair(true);
      return;
    }
    try {
      const res = await Taro.scanCode({ onlyFromCamera: false });
      Taro.showLoading({ title: '连接中…' });
      const connected = await pairFromUri(res.result);
      Taro.hideLoading();
      Taro.showToast({ title: `已连接 ${connected.deviceName}`, icon: 'success' });
      await syncState('agents');
    } catch (err) {
      Taro.hideLoading();
      const msg = extractErrorMessage(err, '连接失败');
      if (!msg.toLowerCase().includes('cancel')) {
        Taro.showToast({ title: msg, icon: 'none' });
      }
    }
  };

  const handleManualPairSubmit = async (uri: string) => {
    try {
      Taro.showLoading({ title: '连接中…' });
      const connected = await pairFromUri(uri);
      Taro.hideLoading();
      setShowManualPair(false);
      Taro.showToast({ title: `已连接 ${connected.deviceName}`, icon: 'success' });
      await syncState('agents');
    } catch (err) {
      Taro.hideLoading();
      Taro.showToast({
        title: extractErrorMessage(err, '配对失败'),
        icon: 'none',
      });
    }
  };

  const handleDisconnect = () => {
    clearConnection();
    setConn(null);
    setOnline(false);
    setDrawerOpen(false);
    setScreen('scan');
    Taro.showToast({ title: '已断开连接', icon: 'none' });
  };

  const handleReconnect = async () => {
    if (!conn || reconnecting) return;
    setReconnecting(true);
    try {
      await checkHealth(conn.host, conn.port, conn.token, 2500);
      setOnline(true);
      wsManager.connect(conn);
      Taro.showToast({ title: '已重新连接', icon: 'success' });
    } catch {
      setOnline(false);
      Taro.showToast({ title: '连接仍不可达', icon: 'none' });
    } finally {
      setReconnecting(false);
    }
  };

  const handleSelectSession = (
    agentId: AgentId,
    sessionId: string,
    sessionTitle: string,
    cwd?: string
  ) => {
    const next: SelectedTarget = { agentId, sessionId, sessionTitle, cwd };
    setTarget(next);
    saveSelectedTarget(next);
    setDrawerOpen(false);
    setScreen(workspaceMode);
  };

  const handleNewSession = (agentId: AgentId, cwd?: string, projectName?: string) => {
    const next: SelectedTarget = {
      agentId,
      sessionId: 'new',
      sessionTitle: projectName ? `新会话 · ${projectName}` : '默认新会话',
      cwd,
    };
    setTarget(next);
    saveSelectedTarget(next);
    setDrawerOpen(false);
    setWorkspaceMode('chat');
    setScreen('chat');
  };

  // Capture Upload
  const uploadMediaFiles = useCallback(
    async (filePaths: string[]) => {
      if (!filePaths.length) return;

      if (chatCapture) {
        const added: ChatAttachment[] = filePaths.map((p, idx) => ({
          name: `IMG_${Date.now()}_${idx + 1}.jpg`,
          kind: 'image',
          localPath: p,
          previewUrl: p,
        }));
        setAttachmentsMap((prev) => ({
          ...prev,
          [currentKey]: [...(prev[currentKey] || []), ...added],
        }));
        setChatCapture(false);
        setWorkspaceMode('chat');
        setScreen('chat');
        return;
      }

      if (!conn || !online) {
        Taro.showToast({ title: '请先扫码连接电脑', icon: 'none' });
        return;
      }

      setSendState('sending');
      setErrorMsg(null);

      try {
        const batchId = `b_${Date.now().toString(36)}`;
        const uploadedIds: string[] = [];
        const desktopAutoSubmit = captureMode === 'auto_send' && !waitAgentReply;

        for (let i = 0; i < filePaths.length; i++) {
          const isLast = i === filePaths.length - 1;
          const res = await uploadLocalImage(
            conn,
            filePaths[i],
            batchId,
            target,
            captureMode,
            copyToClipboard,
            desktopAutoSubmit && isLast
          );
          uploadedIds.push(res.image.id);
        }

        if (captureMode === 'auto_send' && waitAgentReply) {
          await injectImages(conn, {
            agentId: target.agentId,
            sessionId: target.sessionId,
            cwd: target.cwd,
            imageIds: uploadedIds,
          });
        }

        setSentCount((prev) => prev + uploadedIds.length);
        setSendState('sent');
        void loadInboxList(conn);
      } catch (err) {
        const msg = extractErrorMessage(err, '发送失败');
        setErrorMsg(msg);
        setSendState('error');
        Taro.showToast({ title: msg, icon: 'none' });
      }
    },
    [
      chatCapture,
      currentKey,
      conn,
      online,
      captureMode,
      target,
      copyToClipboard,
      waitAgentReply,
      loadInboxList,
    ]
  );

  const handleChooseAlbumForCapture = async () => {
    try {
      const picked = await Taro.chooseMedia({
        count: chatCapture ? 4 : 9,
        mediaType: chatCapture ? ['image'] : ['image', 'video'],
        sourceType: ['album'],
        sizeType: ['original'],
        maxDuration: 15,
      });
      const paths = (picked.tempFiles ?? []).map((f) => f.tempFilePath).filter(Boolean);
      if (paths.length) {
        await uploadMediaFiles(paths);
      }
    } catch {
      // cancelled
    }
  };

  const handleChooseH5Capture = async () => {
    try {
      const picked = await Taro.chooseMedia({
        count: chatCapture ? 4 : 9,
        mediaType: ['image'],
        sourceType: ['camera', 'album'],
        sizeType: ['original'],
      });
      const paths = (picked.tempFiles ?? []).map((f) => f.tempFilePath).filter(Boolean);
      if (paths.length) {
        await uploadMediaFiles(paths);
      }
    } catch {
      // cancelled
    }
  };

  // Camera recording helpers
  const stopRecordingTimer = () => {
    if (recordTickRef.current) {
      clearInterval(recordTickRef.current);
      recordTickRef.current = null;
    }
  };

  const resetRecordingState = () => {
    stopRecordingTimer();
    isRecordingRef.current = false;
    recordStartedRef.current = false;
    pendingStopRef.current = false;
    cancelRecordingRef.current = false;
    setIsRecording(false);
    setCancelRecording(false);
  };

  const getActiveCameraContext = () => {
    if (!cameraCtxRef.current) {
      cameraCtxRef.current = Taro.createCameraContext();
    }
    return cameraCtxRef.current;
  };

  const takeLivePhoto = () => {
    if (isH5Env) {
      const videoEl = h5VideoRef.current;
      if (h5CamActive && videoEl && videoEl.videoWidth > 0 && videoEl.videoHeight > 0 && typeof document !== 'undefined') {
        const canvas = document.createElement('canvas');
        canvas.width = videoEl.videoWidth;
        canvas.height = videoEl.videoHeight;
        const ctx2d = canvas.getContext('2d');
        if (ctx2d) {
          ctx2d.drawImage(videoEl, 0, 0, canvas.width, canvas.height);
          canvas.toBlob(
            (blob) => {
              if (blob) {
                const url = URL.createObjectURL(blob);
                void uploadMediaFiles([url]);
              } else {
                void handleChooseH5Capture();
              }
            },
            'image/jpeg',
            0.92
          );
          return;
        }
      }
      void handleChooseH5Capture();
      return;
    }

    if (cameraFallback) {
      Taro.showToast({ title: '请先授权摄像头权限', icon: 'none' });
      return;
    }
    try {
      const ctx = getActiveCameraContext();
      ctx.takePhoto({
        quality: 'high',
        success: (res) => {
          if (res.tempImagePath) {
            void uploadMediaFiles([res.tempImagePath]);
          }
        },
        fail: () => {
          Taro.showToast({ title: '拍照失败，请重试', icon: 'none' });
        },
      });
    } catch {
      Taro.showToast({ title: '摄像头初始化失败', icon: 'none' });
    }
  };

  const invokeStopRecord = (shouldCancel: boolean) => {
    try {
      const ctx = getActiveCameraContext();
      ctx.stopRecord({
        success: (res) => {
          if (shouldCancel) {
            Taro.showToast({ title: '已取消录像', icon: 'none' });
            return;
          }
          if (res.tempVideoPath) {
            void uploadMediaFiles([res.tempVideoPath]);
          }
        },
        fail: () => {
          Taro.showToast({
            title: shouldCancel ? '已取消录像' : '录制时间太短',
            icon: 'none',
          });
        },
      });
    } catch {
      // ignore
    }
  };

  const startLiveRecording = () => {
    if (cameraFallback) {
      Taro.showToast({ title: '请先授权摄像头权限', icon: 'none' });
      return;
    }
    if (isRecordingRef.current) return;
    if (micAuthStateRef.current !== 'granted') {
      void ensureMicAuth();
      return;
    }

    isRecordingRef.current = true;
    recordStartedRef.current = false;
    pendingStopRef.current = false;
    cancelRecordingRef.current = false;

    try {
      const ctx = getActiveCameraContext();
      ctx.startRecord({
        success: () => {
          recordStartedRef.current = true;
          recordStartTsRef.current = Date.now();
          try {
            void Taro.vibrateShort({ type: 'medium' });
          } catch {
            // ignore
          }
          if (pendingStopRef.current) {
            const shouldCancel = cancelRecordingRef.current;
            resetRecordingState();
            setTimeout(() => invokeStopRecord(shouldCancel), 350);
            return;
          }
          setIsRecording(true);
          setCancelRecording(false);
          setRecordSeconds(0);
          stopRecordingTimer();
          recordTickRef.current = setInterval(() => {
            setRecordSeconds((s) => s + 1);
          }, 1000);
        },
        timeoutCallback: (res: { tempVideoPath?: string }) => {
          const shouldCancel = cancelRecordingRef.current;
          resetRecordingState();
          if (res?.tempVideoPath && !shouldCancel) {
            void uploadMediaFiles([res.tempVideoPath]);
          }
        },
        fail: (err) => {
          resetRecordingState();
          const msg = String(err?.errMsg || '').toLowerCase();
          if (msg.includes('auth') || msg.includes('perm') || msg.includes('record')) {
            micAuthStateRef.current = 'unknown';
            void ensureMicAuth();
          } else {
            Taro.showToast({ title: '录像启动失败', icon: 'none' });
          }
        },
      });
    } catch {
      resetRecordingState();
    }
  };

  const stopLiveRecording = () => {
    if (!isRecordingRef.current) return;
    if (!recordStartedRef.current) {
      pendingStopRef.current = true;
      return;
    }
    const shouldCancel = cancelRecordingRef.current;
    const elapsed = Date.now() - recordStartTsRef.current;
    resetRecordingState();
    const delay = elapsed < 450 ? 450 - elapsed : 0;
    if (delay > 0) {
      setTimeout(() => invokeStopRecord(shouldCancel), delay);
    } else {
      invokeStopRecord(shouldCancel);
    }
  };

  const handleShutterTouchStart = (e: CommonEvent) => {
    const touch = (e as unknown as { touches?: Array<{ clientY?: number }> }).touches?.[0];
    touchStartYRef.current = touch?.clientY ?? 0;
    isRecordingRef.current = false;
    cancelRecordingRef.current = false;

    if (pressTimerRef.current) clearTimeout(pressTimerRef.current);
    pressTimerRef.current = setTimeout(() => {
      pressTimerRef.current = null;
      if (chatCapture) {
        takeLivePhoto();
      } else {
        startLiveRecording();
      }
    }, 360);
  };

  const handleShutterTouchMove = (e: CommonEvent) => {
    if (!isRecordingRef.current) return;
    const touch = (e as unknown as { touches?: Array<{ clientY?: number }> }).touches?.[0];
    const currentY = touch?.clientY ?? touchStartYRef.current;
    const shouldCancel = touchStartYRef.current - currentY > 60;
    if (shouldCancel !== cancelRecordingRef.current) {
      cancelRecordingRef.current = shouldCancel;
      setCancelRecording(shouldCancel);
    }
  };

  const handleShutterTouchEnd = () => {
    if (pressTimerRef.current) {
      clearTimeout(pressTimerRef.current);
      pressTimerRef.current = null;
      takeLivePhoto();
      return;
    }
    if (isRecordingRef.current) {
      stopLiveRecording();
    }
  };

  // Chat Actions
  const executeChatSend = useCallback(
    async (text: string, files: ChatAttachment[], sKey: string, tgt: SelectedTarget) => {
      if (!conn || !online) return;
      wsManager.connect(conn);
      const msgId = `m_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const msgRecord: ChatMessage = {
        id: msgId,
        text,
        files,
        status: 'running',
        output: '',
      };

      setMessagesMap((prev) => ({
        ...prev,
        [sKey]: [...(prev[sKey] || []), msgRecord],
      }));
      setRunningKeys((prev) => ({ ...prev, [sKey]: true }));

      try {
        const imageIds: string[] = [];
        const batchId = `chat_${Date.now().toString(36)}`;
        for (const f of files) {
          if (f.inboxImageId) {
            imageIds.push(f.inboxImageId);
          } else if (f.localPath) {
            const up = await uploadLocalImage(conn, f.localPath, batchId, tgt, 'save_only');
            imageIds.push(up.image.id);
          }
        }

        const effectiveSessionId = bridgedSessionMapRef.current[sKey] || tgt.sessionId;
        const res = await injectImages(conn, {
          agentId: tgt.agentId,
          sessionId: effectiveSessionId,
          sessionTitle: tgt.sessionTitle,
          cwd: tgt.cwd,
          imageIds,
          prompt: text || undefined,
          syncDesktop: true,
        });

        taskToSessionKeyRef.current[res.taskId] = sKey;
        setMessagesMap((prev) => ({
          ...prev,
          [sKey]: (prev[sKey] || []).map((m) =>
            m.id === msgId ? { ...m, taskId: res.taskId } : m
          ),
        }));
      } catch (err) {
        const errMsg = extractErrorMessage(err, '发送失败');
        setMessagesMap((prev) => ({
          ...prev,
          [sKey]: (prev[sKey] || []).map((m) =>
            m.id === msgId ? { ...m, status: 'error', error: errMsg } : m
          ),
        }));
        setRunningKeys((prev) => ({ ...prev, [sKey]: false }));
      }
    },
    [conn, online]
  );

  // Auto-advance queued chat items when running becomes false
  useEffect(() => {
    const isRunning = Boolean(runningKeys[currentKey]);
    const queue = queuedMap[currentKey] || [];
    if (!isRunning && online && queue.length > 0) {
      const [nextItem, ...rest] = queue;
      setQueuedMap((prev) => ({ ...prev, [currentKey]: rest }));
      void executeChatSend(nextItem.text, nextItem.files, currentKey, target);
    }
  }, [runningKeys, queuedMap, currentKey, online, target, executeChatSend]);

  // Load latest PC session transcript history whenever entering Chat or switching target
  useEffect(() => {
    if (screen !== 'chat' || !conn || !online) return;
    if (!target.sessionId || target.sessionId === 'new') return;
    void refreshChatHistory(conn, target);
  }, [screen, conn, online, target, refreshChatHistory]);

  const handleSendChat = () => {
    const text = (drafts[currentKey] || '').trim();
    const files = attachmentsMap[currentKey] || [];
    if ((!text && !files.length) || runningKeys[currentKey] || !online) return;

    setDrafts((prev) => ({ ...prev, [currentKey]: '' }));
    setAttachmentsMap((prev) => ({ ...prev, [currentKey]: [] }));
    void executeChatSend(text, files, currentKey, target);
  };

  const handleStopChat = () => {
    const list = messagesMap[currentKey] || [];
    const last = list[list.length - 1];
    if (last?.status === 'running' && last.taskId && conn && online) {
      void stopTask(conn, last.taskId).catch(() => {
        // ignore transient stop request error
      });
    }
    setMessagesMap((prev) => {
      const curr = prev[currentKey] || [];
      if (!curr.length) return prev;
      const tail = curr[curr.length - 1];
      const nextList =
        tail.status === 'running'
          ? [...curr.slice(0, -1), { ...tail, status: 'stopped' as const }]
          : curr;
      return { ...prev, [currentKey]: nextList };
    });
    setRunningKeys((prev) => ({ ...prev, [currentKey]: false }));
  };

  const handlePickChatAlbum = async () => {
    try {
      const picked = await Taro.chooseMedia({
        count: 6,
        mediaType: ['image'],
        sourceType: ['album'],
        sizeType: ['original'],
      });
      const added: ChatAttachment[] = (picked.tempFiles ?? [])
        .filter((f) => Boolean(f.tempFilePath))
        .map((f, idx) => ({
          name: `IMG_${Date.now()}_${idx + 1}.jpg`,
          kind: 'image',
          localPath: f.tempFilePath,
          previewUrl: f.tempFilePath,
        }));
      if (added.length) {
        setAttachmentsMap((prev) => ({
          ...prev,
          [currentKey]: [...(prev[currentKey] || []), ...added],
        }));
      }
    } catch {
      // cancelled
    }
  };

  const handlePickChatFiles = async () => {
    try {
      const picked = await Taro.chooseMessageFile({
        count: 5,
        type: 'all',
      });
      const added: ChatAttachment[] = (picked.tempFiles ?? []).map((f) => ({
        name: f.name || '附件',
        kind: f.type === 'image' ? 'image' : 'file',
        localPath: f.path,
        previewUrl: f.type === 'image' ? f.path : undefined,
      }));
      if (added.length) {
        setAttachmentsMap((prev) => ({
          ...prev,
          [currentKey]: [...(prev[currentKey] || []), ...added],
        }));
      }
    } catch {
      await handlePickChatAlbum();
    }
  };

  const handleDeleteInboxFile = async (img: InboxImage) => {
    if (!conn) return;
    try {
      await deleteInboxImage(conn, img.id);
      setInboxImages((prev) => prev.filter((item) => item.id !== img.id));
      Taro.showToast({ title: '已删除', icon: 'success' });
    } catch {
      Taro.showToast({ title: '删除失败', icon: 'none' });
    }
  };

  const handleAttachInboxToChat = (img: InboxImage) => {
    const att: ChatAttachment = {
      name: img.filename,
      kind: /\.(mp4|mov|webm)$/i.test(img.filename) ? 'file' : 'image',
      previewUrl: conn ? buildImageUrl(conn, img.thumbUrl) : undefined,
      inboxImageId: img.id,
    };
    setAttachmentsMap((prev) => ({
      ...prev,
      [currentKey]: [...(prev[currentKey] || []), att],
    }));
    setWorkspaceMode('chat');
    setScreen('chat');
  };

  const currentAgent = useMemo(
    () => agents.find((a) => a.id === target.agentId) || DEFAULT_AGENTS[0],
    [agents, target.agentId]
  );

  const handleBack = () => {
    if (screen === 'about' || screen === 'theme_picker') {
      goScreen('home_settings');
    } else if (screen === 'terms' || screen === 'privacy') {
      goScreen('about');
    } else if (screen === 'capture_settings') {
      setScreen(settingsReturnTo);
      setDrawerOpen(true);
    } else if (screen === 'agents') {
      setScreen('scan');
    } else if (screen === 'scan') {
      setScreen('home_tools');
    } else if (screen === 'ui_practice') {
      if (practicePhase === 'review') {
        setPracticePhase('summary');
      } else if (practicePhase === 'play' || practicePhase === 'summary') {
        setPracticePhase('lobby');
      } else {
        setScreen('home_tools');
      }
    }
  };

  const noticeText = isRecording
    ? cancelRecording
      ? '松开取消录像'
      : '松开发送，上滑取消'
    : sendState === 'sending'
      ? '正在发送…'
      : sendState === 'error'
        ? errorMsg || '发送失败'
        : sendState === 'sent'
          ? `已发送 ${sentCount || 1} 张`
          : '';

  return (
    <View className={`v18-app theme-${theme.id}`}>
      <HeaderBar
        screen={screen}
        workspaceMode={workspaceMode}
        theme={theme}
        onBack={handleBack}
        onToggleDrawer={() => {
          setCaptureHud(null);
          setDrawerOpen((prev) => !prev);
        }}
        onSwitchWorkspace={(m) => goScreen(m)}
      />

      {screen === 'scan' && (
        <>
          <View className='v18-scan'>
            <View className='v18-scanbox' onClick={() => void handleScanPair()}>
              <View className='v18-corner v18-corner--tl' />
              <View className='v18-corner v18-corner--tr' />
              <View className='v18-corner v18-corner--bl' />
              <View className='v18-corner v18-corner--br' />
              <VectorIcon name='scan' theme={theme} size={128} />
            </View>
            <Text className='v18-scan-title'>
              {isH5Env ? '连接本机电脑' : '扫码连接电脑'}
            </Text>
            <View
              className='v18-primary-btn v18-scan-cta'
              onClick={() => void handleScanPair()}
            >
              <Text>{isH5Env ? '一键连接本机' : '扫码连接'}</Text>
            </View>
            <Text className='v18-scan-manual' onClick={() => setShowManualPair(true)}>
              手动输入配对码
            </Text>
          </View>
          <View className='v18-safe-bottom' />
        </>
      )}

      {screen === 'agents' && (
        <>
          <View className='v18-body'>
            <View className='v18-device-card'>
              <VectorIcon name='monitor' theme={theme} size={46} />
              <Text className='v18-device-name'>
                {conn ? conn.deviceName : 'MacBook Pro'}
              </Text>
              <View className={`v18-dot ${online ? '' : 'v18-dot--offline'}`} />
            </View>

            {agents.map((ag) => (
              <View
                key={ag.id}
                className='v18-agent-row-item'
                onClick={() => {
                  const nextTarget: SelectedTarget = {
                    agentId: ag.id,
                    sessionId: 'new',
                    sessionTitle: '默认新会话',
                  };
                  setTarget(nextTarget);
                  saveSelectedTarget(nextTarget);
                  goScreen('capture');
                }}
              >
                <AgentBadge agentId={ag.id} size={56} />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={{ display: 'block', fontWeight: 550 }}>{ag.name}</Text>
                  {!ag.available && (
                    <Text className='v18-agent-row-sub'>未检测到命令</Text>
                  )}
                </View>
                <VectorIcon name='arrow' theme={theme} color={theme.muted} size={34} />
              </View>
            ))}
          </View>
          <View className='v18-safe-bottom' />
        </>
      )}

      {screen === 'capture' && (
        <>
          <View className='v18-view'>
            {isH5Env ? (
              <>
                <video
                  ref={h5VideoRef}
                  autoPlay
                  playsInline
                  muted
                  className='v18-camera'
                  style={{
                    objectFit: 'cover',
                    display: h5CamActive ? 'block' : 'none',
                  }}
                />
                {!h5CamActive && (
                  <View
                    className='v18-view-fallback'
                    onClick={() => void handleChooseH5Capture()}
                  >
                    <View className='v18-fallback-pill'>
                      <Text>H5 调试模式 · 点击拍照或选图</Text>
                    </View>
                  </View>
                )}
              </>
            ) : !cameraFallback && !drawerOpen && !showManualPair ? (
              <Camera
                className='v18-camera'
                devicePosition='back'
                flash={flashOn ? 'torch' : 'off'}
                resolution='medium'
                onInitDone={() => {
                  cameraCtxRef.current = Taro.createCameraContext();
                  if (micAuthStateRef.current === 'unknown') {
                    void Taro.authorize({ scope: 'scope.record' })
                      .then(() => {
                        micAuthStateRef.current = 'granted';
                      })
                      .catch(() => refreshMicAuth());
                  }
                }}
                onError={() => setCameraFallback(true)}
              />
            ) : (
              <View
                className='v18-view-fallback'
                onClick={() => {
                  if (cameraFallback) {
                    void Taro.openSetting({
                      success: (res) => {
                        if (res.authSetting?.['scope.camera']) {
                          setCameraFallback(false);
                        }
                      },
                    });
                  }
                }}
              >
                {cameraFallback && (
                  <View className='v18-fallback-pill'>
                    <Text>点击授权实时取景</Text>
                  </View>
                )}
              </View>
            )}

            <View
              className={`v18-current-agent ${captureHud === 'agent' ? 'active' : ''}`}
              onClick={() => {
                if (!isRecording) {
                  setCaptureHud((prev) => (prev === 'agent' ? null : 'agent'));
                }
              }}
            >
              <AgentBadge agentId={currentAgent.id} size={40} />
              <Text className='mono-font'>{currentAgent.name}</Text>
              <View className={`v18-dot ${online ? '' : 'v18-dot--offline'}`} />
            </View>

            <View
              className={`v18-capture-settings-pill ${captureHud === 'settings' ? 'active' : ''}`}
              onClick={() => {
                if (!isRecording) {
                  setCaptureHud((prev) => (prev === 'settings' ? null : 'settings'));
                }
              }}
            >
              <VectorIcon name='gear' theme={theme} color='#ffffff' size={34} />
              <Text>拍摄设置</Text>
            </View>

            <CaptureHud
              hud={captureHud}
              theme={theme}
              agents={agents}
              target={target}
              sessionsMap={sessionsMap}
              captureMode={captureMode}
              copyToClipboard={copyToClipboard}
              waitAgentReply={waitAgentReply}
              onClose={() => setCaptureHud(null)}
              onSelectTarget={(next, closeHud) => {
                setTarget(next);
                saveSelectedTarget(next);
                if (closeHud) {
                  setCaptureHud(null);
                }
              }}
              onSelectMode={(nextMode) => {
                setCaptureMode(nextMode);
                saveCaptureMode(nextMode);
              }}
              onToggleCopyToClipboard={() => {
                setCopyToClipboard((prev) => {
                  const next = !prev;
                  saveCopyToClipboard(next);
                  return next;
                });
              }}
              onToggleWaitAgentReply={() => {
                setWaitAgentReply((prev) => {
                  const next = !prev;
                  saveWaitAgentReply(next);
                  return next;
                });
              }}
            />

            <View className='v18-focus'>
              <View className='v18-focus-corner v18-focus-corner--tl' />
              <View className='v18-focus-corner v18-focus-corner--tr' />
              <View className='v18-focus-corner v18-focus-corner--bl' />
              <View className='v18-focus-corner v18-focus-corner--br' />
            </View>

            {isRecording && (
              <View className='v18-rec mono-font'>
                <Text>● {formatDuration(recordSeconds)}</Text>
              </View>
            )}

            {Boolean(noticeText) && (
              <View className='v18-notice'>
                <Text
                  className={`v18-notice-text ${
                    cancelRecording || sendState === 'error'
                      ? 'v18-notice-text--danger'
                      : ''
                  }`}
                >
                  {noticeText}
                </Text>
              </View>
            )}
          </View>

          <View className='v18-controls'>
            <View
              className='v18-control-btn'
              onClick={() => void handleChooseAlbumForCapture()}
            >
              <VectorIcon name='photo' theme={theme} size={56} />
              <Text>相册</Text>
            </View>

            <View className='v18-control-center'>
              <View
                className={`v18-shutter ${isRecording ? 'recording' : ''}`}
                onClick={isH5Env ? () => takeLivePhoto() : undefined}
                onTouchStart={isH5Env ? undefined : handleShutterTouchStart}
                onTouchMove={isH5Env ? undefined : handleShutterTouchMove}
                onTouchEnd={isH5Env ? undefined : handleShutterTouchEnd}
                onTouchCancel={isH5Env ? undefined : handleShutterTouchEnd}
              >
                <View className='v18-shutter-core' />
              </View>
              <Text
                className='v18-mode-caption'
                onClick={() => {
                  if (!isRecording) {
                    setCaptureHud((prev) => (prev === 'settings' ? null : 'settings'));
                  }
                }}
              >
                {chatCapture ? '拍照添加到对话' : MODE_SHORT_LABEL[captureMode]}
              </Text>
            </View>

            <View
              className='v18-control-btn'
              style={{ opacity: flashOn ? 1 : 0.55 }}
              onClick={() => setFlashOn((prev) => !prev)}
            >
              <VectorIcon
                name='flash'
                theme={theme}
                color={flashOn ? theme.accent : theme.fg}
                size={56}
              />
              <Text>闪光灯</Text>
            </View>
          </View>

          <BottomTabs
            mode='workspace'
            activeIndex={0}
            theme={theme}
            onSelect={(idx) => goScreen(idx === 0 ? workspaceMode : 'files')}
          />
        </>
      )}

      {screen === 'chat' && (
        <ChatView
          theme={theme}
          agentId={currentAgent.id}
          agentName={currentAgent.name}
          sessionTitle={target.sessionTitle}
          online={online}
          reconnecting={reconnecting}
          agents={agents}
          target={target}
          sessionsMap={sessionsMap}
          history={historyMap[currentKey] || []}
          historyLoading={Boolean(historyLoadingMap[currentKey])}
          messages={messagesMap[currentKey] || []}
          draft={drafts[currentKey] || ''}
          attachments={attachmentsMap[currentKey] || []}
          queued={queuedMap[currentKey] || []}
          isRunning={Boolean(runningKeys[currentKey])}
          onSelectTarget={(next) => {
            setTarget(next);
            saveSelectedTarget(next);
          }}
          onReconnect={() => void handleReconnect()}
          onDraftChange={(val) =>
            setDrafts((prev) => ({ ...prev, [currentKey]: val }))
          }
          onTakePhotoAttachment={() => {
            setChatCapture(true);
            setScreen('capture');
          }}
          onPickAlbum={() => void handlePickChatAlbum()}
          onPickFiles={() => void handlePickChatFiles()}
          onRemoveAttachment={(i) =>
            setAttachmentsMap((prev) => ({
              ...prev,
              [currentKey]: (prev[currentKey] || []).filter((_, idx) => idx !== i),
            }))
          }
          onSend={handleSendChat}
          onStop={handleStopChat}
          onEnqueue={() => {
            const text = (drafts[currentKey] || '').trim();
            const files = attachmentsMap[currentKey] || [];
            if (!text && !files.length) return;
            setQueuedMap((prev) => ({
              ...prev,
              [currentKey]: [...(prev[currentKey] || []), { text, files }],
            }));
            setDrafts((prev) => ({ ...prev, [currentKey]: '' }));
            setAttachmentsMap((prev) => ({ ...prev, [currentKey]: [] }));
          }}
          onRemoveQueued={(i) =>
            setQueuedMap((prev) => ({
              ...prev,
              [currentKey]: (prev[currentKey] || []).filter((_, idx) => idx !== i),
            }))
          }
          onSelectTab={(idx) => goScreen(idx === 0 ? workspaceMode : 'files')}
        />
      )}

      {screen === 'files' && (
        <FilesView
          theme={theme}
          conn={conn}
          images={inboxImages}
          loading={inboxLoading}
          onRefresh={() => conn && void loadInboxList(conn)}
          onDelete={(img) => void handleDeleteInboxFile(img)}
          onAttachToChat={handleAttachInboxToChat}
          onSelectTab={(idx) => goScreen(idx === 0 ? workspaceMode : 'files')}
        />
      )}

      {screen === 'capture_settings' && (
        <CaptureSettingsView
          theme={theme}
          mode={captureMode}
          copyToClipboard={copyToClipboard}
          waitAgentReply={waitAgentReply}
          onSelectMode={(nextMode) => {
            setCaptureMode(nextMode);
            saveCaptureMode(nextMode);
          }}
          onToggleCopyToClipboard={() => {
            setCopyToClipboard((prev) => {
              const next = !prev;
              saveCopyToClipboard(next);
              return next;
            });
          }}
          onToggleWaitAgentReply={() => {
            setWaitAgentReply((prev) => {
              const next = !prev;
              saveWaitAgentReply(next);
              return next;
            });
          }}
        />
      )}

      {(screen === 'home_tools' ||
        screen === 'home_settings' ||
        screen === 'about' ||
        screen === 'terms' ||
        screen === 'privacy' ||
        screen === 'theme_picker') && (
        <HomeViews
          screen={screen}
          theme={theme}
          onNavigate={(next) => setScreen(next)}
          onEnterAeye={() => goScreen(conn && online ? workspaceMode : 'scan')}
          onEnterUiPractice={() => {
            setPracticePhase('lobby');
            setScreen('ui_practice');
          }}
          onSelectTheme={handleSelectTheme}
        />
      )}

      {screen === 'ui_practice' && (
        <UiPracticeView
          theme={theme}
          phase={practicePhase}
          onPhaseChange={setPracticePhase}
          onExit={() => setScreen('home_tools')}
        />
      )}

      <NavDrawer
        open={drawerOpen}
        theme={theme}
        conn={conn}
        online={online}
        agents={agents}
        target={target}
        sessionsMap={sessionsMap}
        runningKeys={runningKeys}
        onClose={() => setDrawerOpen(false)}
        onSelectSession={handleSelectSession}
        onNewSession={handleNewSession}
        onDisconnect={handleDisconnect}
        onConnectDevice={() => {
          setDrawerOpen(false);
      setCaptureHud(null);
          setScreen('scan');
        }}
        onOpenCaptureSettings={() => {
          setSettingsReturnTo(
            screen === 'files' ? 'files' : workspaceMode
          );
          setDrawerOpen(false);
      setCaptureHud(null);
          setScreen('capture_settings');
        }}
        onExitAeye={() => {
          setDrawerOpen(false);
      setCaptureHud(null);
          setScreen('home_tools');
        }}
      />

      <ManualPairModal
        visible={showManualPair}
        onClose={() => setShowManualPair(false)}
        onSubmit={handleManualPairSubmit}
      />
    </View>
  );
}
