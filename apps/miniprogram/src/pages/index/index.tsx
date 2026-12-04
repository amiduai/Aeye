import { useCallback, useEffect, useRef, useState } from 'react';
import Taro, { useDidShow } from '@tarojs/taro';
import { Camera, ScrollView, Text, View, type CommonEvent } from '@tarojs/components';
import type { AgentId, AgentInfo, AgentSession, CaptureMode, ServerEvent } from '@aeye/protocol';
import {
  checkHealth,
  fetchAgents,
  fetchSessions,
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
  uploadLocalImage,
  wsManager,
  type SavedConnection,
  type SelectedTarget,
} from '../../services/aeyeClient';
import { AppIcon, type AppIconName } from '../../components/AppIcon';
import { BrandHeader } from '../../components/BrandHeader';
import { ManualPairModal } from '../../components/ManualPairModal';
import { getCaptureModeOption, SettingsSheet } from '../../components/SettingsSheet';
import './index.scss';

const DEFAULT_AGENTS: AgentInfo[] = [
  { id: 'codex', name: 'Codex', cliName: 'codex', available: false },
  { id: 'antigravity', name: 'Antigravity', cliName: 'agy', available: false },
  { id: 'workbuddy', name: 'WorkBuddy', cliName: 'workbuddy', available: false },
  { id: 'claude', name: 'Claude', cliName: 'claude', available: false },
];

const WAVEFORM_BARS = [
  14, 26, 40, 22, 12, 32, 48, 20, 30, 42, 24, 14, 34, 26, 38, 18, 12, 28, 36, 16,
];

type ScreenView = 'camera' | 'agent_picker';
type SendState = 'ready' | 'sending' | 'sent' | 'error';

function formatRelativeTime(timestamp?: number): string {
  if (!timestamp) return '';
  const diffSec = Math.floor((Date.now() - timestamp) / 1000);
  if (diffSec < 60) return '刚刚';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}分钟前`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}小时前`;
  return `${Math.floor(diffSec / 86400)}天前`;
}

function formatDuration(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m < 10 ? '0' : ''}${m}:${s < 10 ? '0' : ''}${s}`;
}

function getAgentIcon(agentId: AgentId, active: boolean): AppIconName {
  if (agentId === 'codex') return active ? 'bot-accent' : 'bot-light';
  if (agentId === 'antigravity') return active ? 'sparkles-accent' : 'sparkles-light';
  if (agentId === 'claude') return active ? 'sparkles-accent' : 'sparkles-light';
  return active ? 'briefcase-accent' : 'briefcase-light';
}

export default function IndexPage() {
  const [conn, setConn] = useState<SavedConnection | null>(null);
  const [online, setOnline] = useState(false);
  const [screenView, setScreenView] = useState<ScreenView>('camera');
  const [captureMode, setCaptureMode] = useState<CaptureMode>(() => loadCaptureMode());
  const [copyToClipboard, setCopyToClipboard] = useState<boolean>(() => loadCopyToClipboard());
  const [waitAgentReply, setWaitAgentReply] = useState<boolean>(() => loadWaitAgentReply());
  const [showSettings, setShowSettings] = useState(false);
  const [showManualPair, setShowManualPair] = useState(false);

  const [agents, setAgents] = useState<AgentInfo[]>(DEFAULT_AGENTS);
  const [target, setTarget] = useState<SelectedTarget>(() => loadSelectedTarget());
  const [expandedAgentId, setExpandedAgentId] = useState<AgentId | null>(null);
  const [agentSessionsMap, setAgentSessionsMap] = useState<Record<string, AgentSession[]>>({
    antigravity: [],
    codex: [],
    workbuddy: [],
    claude: [],
  });

  // Camera & capture state
  const [flashOn, setFlashOn] = useState(false);
  const [cameraFallback, setCameraFallback] = useState(false);
  const [sendState, setSendState] = useState<SendState>('ready');
  const [sentCount, setSentCount] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Recording state (Screen 10)
  const [isRecording, setIsRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [cancelRecording, setCancelRecording] = useState(false);

  // Latest task notification (for auto_send mode)
  const [latestTask, setLatestTask] = useState<{
    taskId: string;
    agentId: AgentId;
    status: 'running' | 'completed' | 'error';
    summary: string;
  } | null>(null);

  // Touch & timer refs
  const cameraCtxRef = useRef<Taro.CameraContext | null>(null);
  const cameraReadyRef = useRef(false);
  const pressTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const recordTickRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const isRecordingRef = useRef(false);
  const recordStartedRef = useRef(false);
  const pendingStopRef = useRef(false);
  const recordStartTsRef = useRef(0);
  const cancelRecordingRef = useRef(false);
  const touchStartYRef = useRef(0);
  const micAuthStateRef = useRef<'unknown' | 'granted' | 'denied'>('unknown');

  const refreshMicAuth = useCallback(() => {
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
    if (micAuthStateRef.current === 'granted') return true;
    try {
      await Taro.authorize({ scope: 'scope.record' });
      micAuthStateRef.current = 'granted';
      return true;
    } catch {
      micAuthStateRef.current = 'denied';
      const modal = await Taro.showModal({
        title: '需要麦克风权限',
        content: '页内长按录像需要开启麦克风权限，是否前往设置开启？',
        confirmText: '去开启',
      });
      if (modal.confirm) {
        await Taro.openSetting();
        refreshMicAuth();
      }
      return false;
    }
  }, [refreshMicAuth]);

  const syncTabBarVisibility = useCallback((shouldShow: boolean) => {
    try {
      if (shouldShow) {
        void Taro.showTabBar({ animation: false });
      } else {
        void Taro.hideTabBar({ animation: false });
      }
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    // 录像时不切换 TabBar，避免 iOS 按住期间页面高度跳动触发 onTouchCancel 中断录像
    const visible = Boolean(conn && online && screenView === 'camera' && !showSettings);
    syncTabBarVisibility(visible);
  }, [conn, online, screenView, showSettings, syncTabBarVisibility]);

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

  const syncState = useCallback(
    async (openPickerOnConnect = false) => {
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

        if (activeAgentId !== savedTarget.agentId) {
          const nextTarget: SelectedTarget = {
            agentId: activeAgentId,
            sessionId: 'new',
            sessionTitle: '新建会话',
          };
          setTarget(nextTarget);
          saveSelectedTarget(nextTarget);
        }

        if (openPickerOnConnect) {
          setExpandedAgentId(activeAgentId);
          setScreenView('agent_picker');
        }

        await loadAllSessions(saved, activeList);
      } catch {
        setOnline(false);
      }
    },
    [loadAllSessions]
  );

  useDidShow(() => {
    void syncState(false);
    refreshMicAuth();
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
            ? {
                ...prev,
                summary: (prev.summary === '正在分析图片…' ? '' : prev.summary) + evt.text,
              }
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

  useEffect(() => {
    return () => {
      if (pressTimerRef.current) clearTimeout(pressTimerRef.current);
      if (recordTickRef.current) clearInterval(recordTickRef.current);
    };
  }, []);

  const handleScanPair = async () => {
    try {
      const res = await Taro.scanCode({ onlyFromCamera: false });
      Taro.showLoading({ title: '连接中…' });
      const connected = await pairFromUri(res.result);
      Taro.hideLoading();
      Taro.showToast({ title: `已连接 ${connected.deviceName}`, icon: 'success' });
      await syncState(true);
    } catch (err) {
      Taro.hideLoading();
      const msg = err instanceof Error ? err.message : '连接失败';
      if (!msg.includes('cancel')) {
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
      await syncState(true);
    } catch (err) {
      Taro.hideLoading();
      Taro.showToast({
        title: err instanceof Error ? err.message : '配对失败',
        icon: 'none',
      });
    }
  };

  const handleSelectMode = (nextMode: CaptureMode) => {
    setCaptureMode(nextMode);
    saveCaptureMode(nextMode);
  };

  const handleToggleCopyToClipboard = () => {
    setCopyToClipboard((prev) => {
      const next = !prev;
      saveCopyToClipboard(next);
      return next;
    });
  };

  const handleToggleWaitAgentReply = () => {
    setWaitAgentReply((prev) => {
      const next = !prev;
      saveWaitAgentReply(next);
      if (!next) setLatestTask(null);
      return next;
    });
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
    setScreenView('camera');
  };

  const uploadMediaFiles = useCallback(
    async (filePaths: string[]) => {
      if (!conn || !online) {
        Taro.showToast({ title: '请先扫码连接电脑', icon: 'none' });
        return;
      }
      if (!filePaths.length) return;

      setSendState('sending');
      setErrorMsg(null);

      try {
        const batchId = `b_${Date.now().toString(36)}`;
        const uploadedIds: string[] = [];
        const desktopAutoSubmit = captureMode === 'auto_send' && !waitAgentReply;

        for (let i = 0; i < filePaths.length; i++) {
          const isLastInBatch = i === filePaths.length - 1;
          const res = await uploadLocalImage(
            conn,
            filePaths[i],
            batchId,
            target,
            captureMode,
            copyToClipboard,
            desktopAutoSubmit && isLastInBatch
          );
          uploadedIds.push(res.image.id);
        }

        if (captureMode === 'auto_send' && waitAgentReply) {
          const injectRes = await injectImages(conn, {
            agentId: target.agentId,
            sessionId: target.sessionId,
            cwd: target.cwd,
            imageIds: uploadedIds,
          });
          setLatestTask({
            taskId: injectRes.taskId,
            agentId: injectRes.agentId,
            status: 'running',
            summary: '已送达会话，正在等待响应…',
          });
        } else {
          setLatestTask(null);
        }

        setSentCount((prev) => prev + uploadedIds.length);
        setSendState('sent');
      } catch (err) {
        const msg = err instanceof Error ? err.message : '发送失败';
        setErrorMsg(msg);
        setSendState('error');
        Taro.showToast({ title: msg, icon: 'none' });
      }
    },
    [conn, online, target, captureMode, copyToClipboard, waitAgentReply]
  );

  const fallbackCapture = useCallback(
    async (source: 'camera' | 'album', mediaType: 'image' | 'video') => {
      try {
        let filePaths: string[] = [];
        if (source === 'camera' && mediaType === 'video') {
          try {
            const vid = await Taro.chooseVideo({
              sourceType: ['camera'],
              maxDuration: 15,
              camera: 'back',
            });
            if (vid.tempFilePath) filePaths.push(vid.tempFilePath);
          } catch {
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

        if (filePaths.length) {
          await uploadMediaFiles(filePaths);
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : '';
        if (msg && !msg.includes('cancel')) {
          Taro.showToast({ title: msg, icon: 'none' });
        }
      }
    },
    [uploadMediaFiles]
  );

  const handleChooseAlbum = async () => {
    try {
      const res = await Taro.showActionSheet({
        itemList: ['从相册选照片', '从相册选短视频'],
      });
      if (res.tapIndex === 0) {
        await fallbackCapture('album', 'image');
      } else if (res.tapIndex === 1) {
        await fallbackCapture('album', 'video');
      }
    } catch {
      // cancelled
    }
  };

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
    if (cameraFallback) {
      Taro.showToast({ title: '请先在右上角设置中开启摄像头权限', icon: 'none' });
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
        fail: (err) => {
          const msg = err?.errMsg || '拍照失败';
          Taro.showToast({ title: msg.includes('auth') ? '请授权摄像头权限' : '拍照失败，请重试', icon: 'none' });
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
          if (shouldCancel) {
            Taro.showToast({ title: '已取消录像', icon: 'none' });
          } else {
            Taro.showToast({ title: '录制时间太短', icon: 'none' });
          }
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
        timeoutCallback: (res: any) => {
          const shouldCancel = cancelRecordingRef.current;
          resetRecordingState();
          if (res?.tempVideoPath && !shouldCancel) {
            void uploadMediaFiles([res.tempVideoPath]);
          }
        },
        fail: (err) => {
          resetRecordingState();
          const msg = String(err?.errMsg || JSON.stringify(err || ''));
          const lower = msg.toLowerCase();
          if (
            lower.includes('auth') ||
            lower.includes('perm') ||
            lower.includes('deny') ||
            lower.includes('record')
          ) {
            micAuthStateRef.current = 'unknown';
            void ensureMicAuth();
          } else {
            void Taro.showModal({
              title: '录像启动失败',
              content: `微信底层返回：${msg}\n\n(cameraReady=${cameraReadyRef.current}, mic=${micAuthStateRef.current})`,
              showCancel: false,
            });
          }
        },
      });
    } catch (e) {
      resetRecordingState();
      void Taro.showModal({
        title: '录像异常',
        content: String(e),
        showCancel: false,
      });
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

    // 避免极短按住立即 stopRecord 失败，确保至少延迟至安全窗口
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
      startLiveRecording();
    }, 360);
  };

  const handleShutterTouchMove = (e: CommonEvent) => {
    if (!isRecordingRef.current) return;
    const touch = (e as unknown as { touches?: Array<{ clientY?: number }> }).touches?.[0];
    const currentY = touch?.clientY ?? touchStartYRef.current;
    const deltaUp = touchStartYRef.current - currentY;
    const shouldCancel = deltaUp > 60;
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

  const currentAgent = agents.find((a) => a.id === target.agentId) || DEFAULT_AGENTS[0];
  const activeModeOpt = getCaptureModeOption(captureMode);

  // =========================================================================
  // Screen 01 (U6AGam): 未连接 / 扫码连接
  // =========================================================================
  if (!conn || !online) {
    return (
      <View className='screen-container scan-screen'>
        <BrandHeader showLogoMark />

        <View className='scan-area'>
          <View className='scan-box' onClick={() => void handleScanPair()}>
            <View className='scan-mark'>
              <View className='scan-corner scan-corner--tl' />
              <View className='scan-corner scan-corner--tr' />
              <View className='scan-corner scan-corner--bl' />
              <View className='scan-corner scan-corner--br' />
              <View className='scan-dash' />
            </View>
          </View>

          <View className='scan-copy' onClick={() => void handleScanPair()}>
            <Text className='scan-title'>扫码连接电脑</Text>
            <Text className='scan-subtitle'>扫描电脑端二维码，连接 Aeye</Text>
          </View>
        </View>

        <View className='scan-footer'>
          <Text className='scan-manual-link' onClick={() => setShowManualPair(true)}>
            手动输入配对码
          </Text>
        </View>

        <ManualPairModal
          visible={showManualPair}
          onClose={() => setShowManualPair(false)}
          onSubmit={handleManualPairSubmit}
        />
      </View>
    );
  }

  // =========================================================================
  // Screen 02 (iqxCL): 已连接 / 选择 Agent 与会话
  // =========================================================================
  if (screenView === 'agent_picker') {
    return (
      <View className='screen-container agent-screen'>
        <BrandHeader
          showLogoMark
          rightSlot={
            <View className='header-icon-btn' onClick={() => setScreenView('camera')}>
              <AppIcon name='x-muted' size={40} />
            </View>
          }
        />

        <ScrollView scrollY className='agent-scroll'>
          <View className='agent-content'>
            {/* Connected Device Card */}
            <View
              className='connected-card'
              onClick={() => void Taro.navigateTo({ url: '/pages/connect/index' })}
            >
              <View className='connected-check'>
                <AppIcon name='check-white' size={36} />
              </View>
              <View className='connected-text'>
                <Text className='connected-device'>{conn.deviceName}</Text>
                <Text className='connected-ip mono-font'>已连接 · {conn.host}</Text>
              </View>
              <AppIcon name='chevron-right-accent' size={32} />
            </View>

            {/* Available Agents Section */}
            <View className='agents-section'>
              <Text className='agents-section-title'>可用 Agent</Text>

              <View className='agent-rows'>
                {agents.map((agent) => {
                  const isSelected = target.agentId === agent.id;
                  const isExpanded = expandedAgentId === agent.id;
                  const sessions = agentSessionsMap[agent.id] || [];

                  return (
                    <View key={agent.id} className='agent-group'>
                      <View
                        className={`agent-row ${isSelected ? 'agent-row--active' : ''}`}
                        onClick={() => {
                          if (isExpanded) {
                            setExpandedAgentId(null);
                          } else {
                            setExpandedAgentId(agent.id);
                          }
                        }}
                      >
                        <AppIcon name={getAgentIcon(agent.id, isSelected)} size={48} />
                        <View className='agent-row-mid'>
                          <Text className='agent-row-name'>{agent.name}</Text>
                          {!agent.available && (
                            <Text className='agent-row-offline'>未启动</Text>
                          )}
                        </View>
                        <View className={`agent-chevron ${isExpanded ? 'agent-chevron--expanded' : ''}`}>
                          <AppIcon
                            name={isSelected ? 'chevron-right-accent' : 'chevron-right-muted'}
                            size={34}
                          />
                        </View>
                      </View>

                      {isExpanded && (
                        <View className='session-sublist'>
                          <View
                            className={`session-item ${
                              isSelected && target.sessionId === 'new' ? 'session-item--active' : ''
                            }`}
                            onClick={() => handleSelectSession(agent.id, 'new', '新建会话')}
                          >
                            <Text className='session-item-title session-item-title--new'>
                              + 新建会话
                            </Text>
                            {isSelected && target.sessionId === 'new' && (
                              <AppIcon name='check-green' size={28} />
                            )}
                          </View>

                          {sessions.map((session) => {
                            const sessionActive = isSelected && target.sessionId === session.id;
                            return (
                              <View
                                key={session.id}
                                className={`session-item ${sessionActive ? 'session-item--active' : ''}`}
                                onClick={() =>
                                  handleSelectSession(
                                    agent.id,
                                    session.id,
                                    session.title || session.id,
                                    session.cwd
                                  )
                                }
                              >
                                <Text className='session-item-title'>
                                  {session.title || session.id}
                                </Text>
                                <View className='session-item-right'>
                                  {session.updatedAt && (
                                    <Text className='session-item-time mono-font'>
                                      {formatRelativeTime(session.updatedAt)}
                                    </Text>
                                  )}
                                  {sessionActive && <AppIcon name='check-green' size={28} />}
                                </View>
                              </View>
                            );
                          })}
                        </View>
                      )}
                    </View>
                  );
                })}
              </View>
            </View>
          </View>
        </ScrollView>
      </View>
    );
  }

  // =========================================================================
  // Screens 04–10: Live Camera Capture + Screen 11: Settings Sheet
  // =========================================================================
  return (
    <View className='screen-container camera-screen'>
      <BrandHeader
        title='Aeye'
        rightSlot={
          <View className='header-icon-btn' onClick={() => setShowSettings(true)}>
            <AppIcon name='settings-white' size={42} />
          </View>
        }
      />

      {/* Session Chip Row */}
      <View className='session-chip-row'>
        <View
          className='session-chip'
          onClick={() => {
            setExpandedAgentId(target.agentId);
            setScreenView('agent_picker');
          }}
        >
          <View className={`chip-live-dot ${isRecording ? 'chip-live-dot--rec' : ''}`} />
          <Text className='chip-device'>{conn.deviceName}</Text>
          <Text className='chip-sep'>›</Text>
          <Text className='chip-agent'>{currentAgent.name}</Text>
          <Text className='chip-sep'>›</Text>
          <Text className='chip-session'>
            {target.sessionId === 'new' ? '新建会话' : target.sessionTitle}
          </Text>
          <View className='chip-chevron'>
            <AppIcon name='chevron-down-muted' size={28} />
          </View>
        </View>
      </View>

      {/* Live Viewfinder */}
      <View className='viewfinder-wrap'>
        <View className='viewfinder'>
          {!cameraFallback ? (
            <Camera
              className='viewfinder-camera'
              devicePosition='back'
              flash={flashOn ? 'torch' : 'off'}
              resolution='medium'
              onInitDone={() => {
                cameraReadyRef.current = true;
                cameraCtxRef.current = Taro.createCameraContext();
                if (micAuthStateRef.current === 'unknown') {
                  void Taro.authorize({ scope: 'scope.record' })
                    .then(() => {
                      micAuthStateRef.current = 'granted';
                    })
                    .catch(() => {
                      refreshMicAuth();
                    });
                }
              }}
              onStop={() => {
                cameraReadyRef.current = false;
              }}
              onError={() => {
                cameraReadyRef.current = false;
                setCameraFallback(true);
              }}
            />
          ) : (
            <View
              className='viewfinder-fallback'
              onClick={() => {
                void Taro.openSetting({
                  success: (res) => {
                    if (res.authSetting?.['scope.camera']) {
                      setCameraFallback(false);
                    }
                  },
                });
              }}
            >
              <View className='reticle-box'>
                <View className='reticle-corner reticle-corner--tl' />
                <View className='reticle-corner reticle-corner--tr' />
                <View className='reticle-corner reticle-corner--bl' />
                <View className='reticle-corner reticle-corner--br' />
              </View>
              <View className='live-pill'>
                <Text className='live-pill-text'>点击授权实时取景</Text>
              </View>
            </View>
          )}

          {/* Subtle corner marks over live camera */}
          {!cameraFallback && (
            <View className='reticle-overlay'>
              <View className='reticle-box'>
                <View className='reticle-corner reticle-corner--tl' />
                <View className='reticle-corner reticle-corner--tr' />
                <View className='reticle-corner reticle-corner--bl' />
                <View className='reticle-corner reticle-corner--br' />
              </View>
            </View>
          )}

          {/* Top Bar inside Viewfinder: Capture Tag OR Recording Timer */}
          {isRecording ? (
            <View className='rec-timer-wrap'>
              <View className='rec-timer-pill'>
                <View className='rec-dot' />
                <Text className='rec-timer-text mono-font'>{formatDuration(recordSeconds)}</Text>
              </View>
            </View>
          ) : (
            <View className='vf-top-bar'>
              <View className='capture-tag'>
                <AppIcon name='video-white' size={22} />
                <Text className='capture-tag-text'>采集</Text>
              </View>
              <View className='vf-glass-actions'>
                <View
                  className='vf-glass-btn'
                  onClick={() => void handleChooseAlbum()}
                >
                  <AppIcon name='upload-white' size={30} />
                </View>
                <View
                  className='vf-glass-btn'
                  onClick={() => void handleScanPair()}
                >
                  <AppIcon name='scan-white' size={30} />
                </View>
              </View>
            </View>
          )}

          {/* Bottom Waveform inside Viewfinder while Recording (Screen 10) */}
          {isRecording && (
            <View className='rec-bottom-overlay'>
              {cancelRecording && (
                <View className='rec-cancel-badge'>
                  <Text className='rec-cancel-text'>松开即可取消</Text>
                </View>
              )}
              <View className='waveform-row'>
                <AppIcon name='mic-green' size={26} />
                <View className='waveform-bars'>
                  {WAVEFORM_BARS.map((h, i) => (
                    <View
                      key={i}
                      className='waveform-bar'
                      style={{
                        height: `${h}rpx`,
                        animationDelay: `${(i % 6) * 0.08}s`,
                      }}
                    />
                  ))}
                </View>
                <AppIcon name='infinity-green' size={26} />
              </View>
            </View>
          )}
        </View>
      </View>

      {/* Send Status Row (Screens 05/06/07) + Optional Task Notice */}
      <View className='status-strip'>
        {sendState === 'sending' ? (
          <View className='status-inner'>
            <AppIcon name='loader-success' size={26} className='spin-icon' />
            <Text className='status-text'>正在发送...</Text>
          </View>
        ) : sendState === 'error' ? (
          <View className='status-inner'>
            <Text className='status-text status-text--danger'>{errorMsg || '发送失败'}</Text>
          </View>
        ) : sentCount > 0 ? (
          <View className='status-inner'>
            <AppIcon name='circle-check-success' size={28} />
            <Text className='status-text status-text--success'>已发送 {sentCount} 张</Text>
          </View>
        ) : (
          <View className='status-inner'>
            <Text className='status-text'>等待拍摄</Text>
          </View>
        )}

        {latestTask && (
          <View
            className='task-mini-chip'
            onClick={() =>
              void Taro.navigateTo({
                url: `/pages/task/index?taskId=${encodeURIComponent(latestTask.taskId)}`,
              })
            }
          >
            <View
              className={`task-mini-dot task-mini-dot--${latestTask.status}`}
            />
            <Text className='task-mini-text'>
              {latestTask.status === 'completed'
                ? '查看回复'
                : latestTask.status === 'error'
                  ? '执行失败'
                  : '分析中…'}
            </Text>
          </View>
        )}
      </View>

      {/* Camera Controls Dock (Screens 08/09/10) */}
      <View className='camera-controls'>
        <View className='control-side' onClick={() => void handleChooseAlbum()}>
          <AppIcon name='images-light' size={44} />
          <Text className='control-label'>相册</Text>
        </View>

        <View className='shutter-col'>
          <View className='shutter-slot'>
            <View
              className={`shutter-trigger ${isRecording ? 'shutter-trigger--rec' : ''}`}
              onTouchStart={handleShutterTouchStart}
              onTouchMove={handleShutterTouchMove}
              onTouchEnd={handleShutterTouchEnd}
              onTouchCancel={handleShutterTouchEnd}
            >
              {isRecording ? (
                <View className='shutter-stop-square' />
              ) : (
                <View className='shutter-inner-disc' />
              )}
            </View>
          </View>
          <Text
            className={`shutter-hint ${cancelRecording ? 'shutter-hint--danger' : ''}`}
            onClick={() => !isRecording && setShowSettings(true)}
          >
            {isRecording
              ? cancelRecording
                ? '松开取消录像'
                : '松开发送，上滑取消'
              : `${activeModeOpt.shortLabel} · 轻触拍照长按录像`}
          </Text>
        </View>

        <View className='control-side' onClick={() => setFlashOn((prev) => !prev)}>
          <AppIcon name={flashOn ? 'zap-green' : 'zap-off-light'} size={44} />
          <Text className={`control-label ${flashOn ? 'control-label--active' : ''}`}>
            闪光灯
          </Text>
        </View>
      </View>

      {/* Screen 11: Settings Sheet Overlay */}
      <SettingsSheet
        visible={showSettings}
        mode={captureMode}
        copyToClipboard={copyToClipboard}
        waitAgentReply={waitAgentReply}
        inboxDir={conn.inboxDir}
        onSelectMode={handleSelectMode}
        onToggleCopyToClipboard={handleToggleCopyToClipboard}
        onToggleWaitAgentReply={handleToggleWaitAgentReply}
        onClose={() => setShowSettings(false)}
      />
    </View>
  );
}
