import { useEffect, useRef, useState } from 'react';
import Taro from '@tarojs/taro';
import { Image, ScrollView, Text, Textarea, View } from '@tarojs/components';
import type { AgentId, AgentInfo, AgentSession, AgentSessionMessage } from '@aeye/protocol';
import type { SelectedTarget } from '../../services/aeyeClient';
import type { MiniThemeSpec } from '../../services/theme';
import { AgentBadge, VectorIcon } from '../VectorIcon';
import { BottomTabs } from './BottomTabs';
import { AgentSessionHudPanel } from './CaptureHud';
import { MarkdownText } from './MarkdownText';

export interface ChatAttachment {
  name: string;
  kind: 'image' | 'file';
  localPath?: string;
  previewUrl?: string;
  inboxImageId?: string;
}

export interface ChatMessage {
  id: string;
  taskId?: string;
  text: string;
  files: ChatAttachment[];
  status: 'running' | 'done' | 'error' | 'stopped';
  output: string;
  error?: string;
}

export interface QueuedChatItem {
  text: string;
  files: ChatAttachment[];
}

interface ChatViewProps {
  theme: MiniThemeSpec;
  agentId: AgentId;
  agentName: string;
  sessionTitle: string;
  online: boolean;
  reconnecting: boolean;
  agents: AgentInfo[];
  target: SelectedTarget;
  sessionsMap: Record<string, AgentSession[]>;
  history: AgentSessionMessage[];
  historyLoading: boolean;
  messages: ChatMessage[];
  draft: string;
  attachments: ChatAttachment[];
  queued: QueuedChatItem[];
  isRunning: boolean;
  onSelectTarget: (next: SelectedTarget, closeHud?: boolean) => void;
  onReconnect: () => void;
  onDraftChange: (val: string) => void;
  onTakePhotoAttachment: () => void;
  onPickAlbum: () => void;
  onPickFiles: () => void;
  onRemoveAttachment: (index: number) => void;
  onSend: () => void;
  onStop: () => void;
  onEnqueue: () => void;
  onRemoveQueued: (index: number) => void;
  onSelectTab: (idx: 0 | 1) => void;
}

export function ChatView({
  theme,
  agentId,
  agentName,
  sessionTitle,
  online,
  reconnecting,
  agents,
  target,
  sessionsMap,
  history,
  historyLoading,
  messages,
  draft,
  attachments,
  queued,
  isRunning,
  onSelectTarget,
  onReconnect,
  onDraftChange,
  onTakePhotoAttachment,
  onPickAlbum,
  onPickFiles,
  onRemoveAttachment,
  onSend,
  onStop,
  onEnqueue,
  onRemoveQueued,
  onSelectTab,
}: ChatViewProps) {
  const [attachOpen, setAttachOpen] = useState(false);
  const [hudOpen, setHudOpen] = useState(false);
  const [scrollTarget, setScrollTarget] = useState('');
  const [scrollAnimated, setScrollAnimated] = useState(false);
  const prevMsgCountRef = useRef(messages.length);

  const canSend = isRunning || Boolean(draft.trim()) || attachments.length > 0;
  const lastHist = history[history.length - 1];
  const lastMsg = messages[messages.length - 1];
  const hasConversationContent = history.length > 0 || messages.length > 0;
  const contentSignature = `${target.agentId}::${target.sessionId}::${history.length}:${lastHist?.id || ''}:${lastHist?.text?.length || 0}::${messages.length}:${lastMsg?.id || ''}:${lastMsg?.status || ''}:${lastMsg?.output?.length || 0}`;

  useEffect(() => {
    const isNewLiveMessage = messages.length > prevMsgCountRef.current;
    prevMsgCountRef.current = messages.length;

    if (!hasConversationContent) {
      setScrollTarget('');
      return;
    }

    setScrollAnimated(isNewLiveMessage);
    setScrollTarget('');

    let cancelled = false;
    let settleTimer: ReturnType<typeof setTimeout> | null = null;

    Taro.nextTick(() => {
      if (cancelled) return;
      setScrollTarget('v18-chat-bottom');
      settleTimer = setTimeout(() => {
        if (cancelled) return;
        setScrollTarget('');
        Taro.nextTick(() => {
          if (!cancelled) {
            setScrollTarget('v18-chat-bottom');
          }
        });
      }, 100);
    });

    return () => {
      cancelled = true;
      if (settleTimer) clearTimeout(settleTimer);
    };
  }, [contentSignature, hasConversationContent, messages.length]);

  const handleCopyReply = (text: string) => {
    if (!text) return;
    void Taro.setClipboardData({ data: text });
  };

  return (
    <>
      <View className='v18-chat-target'>
        <View
          className='v18-chat-target-btn'
          onClick={() => setHudOpen((prev) => !prev)}
        >
          <AgentBadge agentId={agentId} size={44} />
          <Text className='v18-chat-target-text mono-font'>
            {agentName} / {sessionTitle}
          </Text>
          <View className={`v18-dot ${online ? '' : 'v18-dot--offline'}`} />
          <VectorIcon
            name={hudOpen ? 'up' : 'down'}
            theme={theme}
            color={theme.muted}
            size={28}
          />
        </View>
      </View>

      {!online && (
        <View className='v18-network-banner' onClick={onReconnect}>
          <Text>{reconnecting ? '重连中…' : '连接断开 · 点击重连'}</Text>
        </View>
      )}

      <View className='v18-chat-stage'>
        <ScrollView
          scrollY
          scrollIntoView={scrollTarget}
          scrollWithAnimation={scrollAnimated}
          className='v18-chat-history'
        >
          <View className='v18-chat-history-inner'>
            {history.length === 0 && messages.length === 0 ? (
              <View className='v18-chat-empty'>
                <AgentBadge agentId={agentId} size={88} />
                <Text className='v18-chat-empty-name mono-font'>{agentName}</Text>
                {historyLoading && (
                  <Text className='v18-chat-loading-hint'>正在加载历史对话…</Text>
                )}
              </View>
            ) : (
              <>
                {history.map((h) =>
                  h.role === 'user' ? (
                    <View
                      key={h.id}
                      id={`hist-${h.id}`}
                      className='v18-chat-user'
                    >
                      {Boolean(h.text) && <Text selectable>{h.text}</Text>}
                      {h.attachments?.map((name, idx) => (
                        <View key={`${h.id}-att-${idx}`} className='v18-chat-file'>
                          <VectorIcon name='photo' theme={theme} size={32} />
                          <Text className='v18-chat-file-name'>{name}</Text>
                        </View>
                      ))}
                    </View>
                  ) : (
                    <View
                      key={h.id}
                      id={`hist-${h.id}`}
                      className='v18-chat-reply'
                    >
                      <View className='v18-reply-head'>
                        <AgentBadge agentId={agentId} size={42} />
                        <Text className='mono-font'>{agentName}</Text>
                      </View>
                      <MarkdownText text={h.text} />
                      <View className='v18-reply-actions'>
                        <View
                          className='v18-iconbtn'
                          onClick={() => handleCopyReply(h.text)}
                        >
                          <VectorIcon
                            name='copy'
                            theme={theme}
                            color={theme.muted}
                            size={34}
                          />
                        </View>
                      </View>
                    </View>
                  )
                )}

                {history.length > 0 && messages.length > 0 && (
                  <View className='v18-chat-divider'>
                    <Text>以上为电脑端历史记录</Text>
                  </View>
                )}

                {messages.map((m) => (
                  <View key={m.id} id={`msg-${m.id}`} className='v18-chat-turn'>
                    <View className='v18-chat-user'>
                      {Boolean(m.text) && <Text selectable>{m.text}</Text>}
                      {m.files.map((f, idx) => (
                        <View key={`${m.id}-f-${idx}`} className='v18-chat-file'>
                          {f.previewUrl ? (
                            <Image
                              className='v18-chat-file-thumb'
                              mode='aspectFill'
                              src={f.previewUrl}
                            />
                          ) : (
                            <VectorIcon
                              name={f.kind === 'image' ? 'photo' : 'folder'}
                              theme={theme}
                              size={32}
                            />
                          )}
                          <Text className='v18-chat-file-name'>{f.name}</Text>
                        </View>
                      ))}
                    </View>

                    <View className='v18-chat-reply'>
                      <View className='v18-reply-head'>
                        <AgentBadge agentId={agentId} size={42} />
                        <Text className='mono-font'>{agentName}</Text>
                      </View>

                      {m.status === 'running' &&
                        (m.output ? (
                          <MarkdownText text={m.output} />
                        ) : (
                          <Text className='v18-reply-text' selectable>
                            正在读取上下文并执行…
                          </Text>
                        ))}

                      {m.status === 'done' && (
                        <>
                          <MarkdownText text={m.output || '已完成执行。'} />
                          <View className='v18-reply-actions'>
                            <View
                              className='v18-iconbtn'
                              onClick={() => handleCopyReply(m.output)}
                            >
                              <VectorIcon
                                name='copy'
                                theme={theme}
                                color={theme.muted}
                                size={34}
                              />
                            </View>
                          </View>
                        </>
                      )}

                      {m.status === 'error' && (
                        <Text className='v18-reply-text v18-reply-text--danger' selectable>
                          {m.error || '执行失败'}
                        </Text>
                      )}

                      {m.status === 'stopped' && (
                        <Text className='v18-reply-text'>已停止执行。</Text>
                      )}
                    </View>
                  </View>
                ))}
                <View id='v18-chat-bottom' className='v18-chat-bottom-anchor' />
              </>
            )}
          </View>
        </ScrollView>

        {hudOpen && (
          <View className='v18-hud-backdrop' onClick={() => setHudOpen(false)}>
            <AgentSessionHudPanel
              theme={theme}
              agents={agents}
              target={target}
              sessionsMap={sessionsMap}
              topOffsetClass='v18-hud-panel--chat'
              onClose={() => setHudOpen(false)}
              onSelectTarget={(next, closeHud) => {
                onSelectTarget(next, closeHud);
                if (closeHud) setHudOpen(false);
              }}
            />
          </View>
        )}
      </View>

      <View className='v18-composer'>
        {queued.map((q, i) => (
          <View key={`q-${i}`} className='v18-queued'>
            <Text className='v18-queued-text'>
              排队 · {q.text || q.files[0]?.name || '附件'}
            </Text>
            <View className='v18-iconbtn-sm' onClick={() => onRemoveQueued(i)}>
              <VectorIcon name='close' theme={theme} size={30} />
            </View>
          </View>
        ))}

        {attachments.map((f, i) => (
          <View key={`att-${i}`} className='v18-chat-file'>
            {f.previewUrl ? (
              <Image
                className='v18-chat-file-thumb'
                mode='aspectFill'
                src={f.previewUrl}
              />
            ) : (
              <VectorIcon
                name={f.kind === 'image' ? 'photo' : 'folder'}
                theme={theme}
                size={32}
              />
            )}
            <Text className='v18-chat-file-name'>{f.name}</Text>
            <View className='v18-iconbtn-sm' onClick={() => onRemoveAttachment(i)}>
              <VectorIcon name='close' theme={theme} size={30} />
            </View>
          </View>
        ))}

        <Textarea
          className='v18-chat-input'
          value={draft}
          onInput={(e) => onDraftChange(e.detail.value)}
          placeholder='输入指令'
          placeholderStyle={`color: ${theme.muted};`}
          maxlength={2000}
          disableDefaultPadding
          confirmType='send'
          onConfirm={() => {
            if (!isRunning && canSend) onSend();
          }}
        />

        <View className='v18-composer-actions'>
          {isRunning && (Boolean(draft.trim()) || attachments.length > 0) && (
            <View className='v18-queue-action' onClick={onEnqueue}>
              <Text>排队发送</Text>
            </View>
          )}
          <View
            className='v18-iconbtn'
            onClick={() => setAttachOpen((prev) => !prev)}
          >
            <VectorIcon name={attachOpen ? 'close' : 'plus'} theme={theme} size={42} />
          </View>
          <View className='v18-spacer' />
          <View
            className={`v18-chat-send ${!canSend ? 'disabled' : ''}`}
            onClick={() => {
              if (!canSend) return;
              if (isRunning) {
                onStop();
              } else {
                setAttachOpen(false);
                onSend();
              }
            }}
          >
            <VectorIcon
              name={isRunning ? 'stop' : 'up'}
              theme={theme}
              color={theme.on}
              size={36}
            />
          </View>
        </View>

        {attachOpen && (
          <View className='v18-attach-menu'>
            <View
              className='v18-attach-item'
              onClick={() => {
                setAttachOpen(false);
                onTakePhotoAttachment();
              }}
            >
              <VectorIcon name='camera' theme={theme} size={44} />
              <Text>拍照</Text>
            </View>
            <View
              className='v18-attach-item'
              onClick={() => {
                setAttachOpen(false);
                onPickAlbum();
              }}
            >
              <VectorIcon name='photo' theme={theme} size={44} />
              <Text>相册</Text>
            </View>
            <View
              className='v18-attach-item'
              onClick={() => {
                setAttachOpen(false);
                onPickFiles();
              }}
            >
              <VectorIcon name='folder' theme={theme} size={44} />
              <Text>文件</Text>
            </View>
          </View>
        )}
      </View>

      <BottomTabs
        mode='workspace'
        activeIndex={0}
        theme={theme}
        onSelect={onSelectTab}
      />
    </>
  );
}
