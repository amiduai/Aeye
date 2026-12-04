import React, { useCallback, useEffect, useMemo, useState } from 'react';
import type { AgentInfo, InboxBatch, InboxImage, ServerEvent } from '@aeye/protocol';
import type { CoreStatusSnapshot } from '@aeye/core';

export function App() {
  const [status, setStatus] = useState<CoreStatusSnapshot | null>(null);
  const [agents, setAgents] = useState<AgentInfo[]>([]);
  const [batches, setBatches] = useState<InboxBatch[]>([]);
  const [totalImages, setTotalImages] = useState(0);
  const [toast, setToast] = useState<string | null>(null);
  const [axTrusted, setAxTrusted] = useState<boolean>(true);

  const refreshAccessibility = useCallback(async () => {
    try {
      const ok = await window.aeyeDesktop.checkAccessibility();
      setAxTrusted(ok);
      return ok;
    } catch {
      return true;
    }
  }, []);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 2000);
  }, []);

  const loadAll = useCallback(async () => {
    const [st, ag, ib] = await Promise.all([
      window.aeyeDesktop.getStatus(),
      window.aeyeDesktop.getAgents(),
      window.aeyeDesktop.getInbox(),
    ]);
    setStatus(st);
    setAgents(ag);
    setBatches(ib.batches);
    setTotalImages(ib.total);
  }, []);

  useEffect(() => {
    void loadAll();
    void refreshAccessibility();
    const onFocus = () => void refreshAccessibility();
    window.addEventListener('focus', onFocus);
    const unsubAx = window.aeyeDesktop.onAccessibilityRequired(() => {
      setAxTrusted(false);
      showToast('缺少辅助功能权限，无法自动贴图到输入框');
    });
    const unsub = window.aeyeDesktop.onEvent((evt: ServerEvent) => {
      if (evt.type === 'inbox.updated') {
        void window.aeyeDesktop.getInbox().then((ib) => {
          setBatches(ib.batches);
          setTotalImages(ib.total);
        });
        if (evt.action === 'added') {
          showToast(evt.duplicate ? '收到重复图片（已自动去重）' : '已接收新图片并写入外挂目录');
        }
      } else if (evt.type === 'task.completed') {
        showToast(`Agent 任务已完成 (${evt.agentId})`);
      } else if (evt.type === 'task.error') {
        showToast(`Agent 任务失败: ${evt.message.slice(0, 32)}`);
      }
    });
    return () => {
      window.removeEventListener('focus', onFocus);
      unsubAx();
      unsub();
    };
  }, [loadAll, refreshAccessibility, showToast]);

  const recentImages = useMemo<InboxImage[]>(() => {
    const list: InboxImage[] = [];
    for (const b of batches) {
      for (const img of b.images) {
        list.push(img);
        if (list.length >= 8) return list;
      }
    }
    return list;
  }, [batches]);

  const handleRotateToken = async () => {
    const next = await window.aeyeDesktop.rotateToken();
    setStatus(next);
    showToast('已刷新配对密钥，请重新扫码');
  };

  const handleChooseInbox = async () => {
    const next = await window.aeyeDesktop.chooseInboxDir();
    if (next) {
      setStatus(next);
      const ib = await window.aeyeDesktop.getInbox();
      setBatches(ib.batches);
      setTotalImages(ib.total);
      showToast('已更换外挂目录');
    }
  };

  const handleCopyUri = async () => {
    if (!status) return;
    await window.aeyeDesktop.copyText(status.pairingUri);
    showToast('已复制配对链接');
  };

  const primaryIp = status?.ips[0] ?? '127.0.0.1';

  return (
    <>
      <div className="drag-region" data-tauri-drag-region />
      <main className="app">
        <header className="header">
          <div className="brand">
            <svg
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="#3b82f6"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z" />
              <circle cx="12" cy="12" r="3" />
            </svg>
            <span className="brand-title">Aeye</span>
          </div>
          <div className="pill">
            <span className="dot" />
            <span>
              局域网 :{status?.port ?? 19890}
              {status && status.connectedClients > 0 ? ` · ${status.connectedClients} 已连` : ''}
            </span>
          </div>
        </header>

        {!axTrusted && (
          <section className="card warn-card">
            <div className="section-head">
              <span className="section-title warn-title">辅助功能权限未生效</span>
            </div>
            <div className="agent-sub">
              自动粘贴图片到对话输入框需要 macOS「辅助功能」授权。若列表中已有旧版 Aeye，请先点「-」移除再重新添加，并重启 Aeye。
            </div>
            <div className="btn-row">
              <button
                className="btn primary sm"
                onClick={() => void window.aeyeDesktop.openAccessibilitySettings()}
              >
                打开辅助功能设置
              </button>
              <button
                className="btn sm"
                onClick={async () => {
                  const ok = await refreshAccessibility();
                  showToast(ok ? '辅助功能权限已生效' : '仍未生效，请删掉旧项后重加并重启');
                }}
              >
                重新检测
              </button>
            </div>
          </section>
        )}

        {/* Pairing QR Card */}
        <section className="card">
          <div className="section-head">
            <span className="section-title">扫码配对（同 Wi-Fi）</span>
            <button className="btn sm" onClick={() => void loadAll()}>
              刷新状态
            </button>
          </div>
          <div className="qr-layout">
            <div className="qr-box">
              {status?.qrDataUrl ? (
                <img src={status.qrDataUrl} alt="Aeye 配对二维码" />
              ) : (
                <span className="agent-sub">加载中…</span>
              )}
            </div>
            <div className="qr-meta">
              <div className="meta-row">
                <span className="meta-label">局域网地址</span>
                <span className="mono" title={status?.ips.join(', ')}>
                  {primaryIp}:{status?.port ?? 19890}
                </span>
              </div>
              <div className="meta-row">
                <span className="meta-label">设备密钥</span>
                <span className="mono">
                  {status ? `${status.token.slice(0, 8)}••••${status.token.slice(-4)}` : '—'}
                </span>
              </div>
              <div className="btn-row">
                <button className="btn sm" onClick={() => void handleCopyUri()}>
                  复制配对码
                </button>
                <button className="btn sm" onClick={() => void handleRotateToken()}>
                  重置密钥
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* External Inbox Directory */}
        <section className="card">
          <div className="section-head">
            <span className="section-title">外挂目录</span>
            <span className="agent-sub">共 {totalImages} 张图</span>
          </div>
          <div className="path-box">
            <div className="mono" title={status?.inboxDir}>
              {status?.inboxDir ?? '—'}
            </div>
          </div>
          <div className="btn-row">
            <button
              className="btn primary"
              style={{ flex: 1 }}
              onClick={() => void window.aeyeDesktop.openInboxDir()}
            >
              打开外挂目录
            </button>
            <button className="btn" onClick={() => void handleChooseInbox()}>
              更换目录
            </button>
          </div>
        </section>

        {/* Detected Local Agents */}
        <section className="card">
          <div className="section-head">
            <span className="section-title">本机 AI Agent</span>
            <span className="agent-sub">
              {agents.filter((a) => a.available).length}/{agents.length} 可用
            </span>
          </div>
          <div className="agent-list">
            {agents.map((agent) => (
              <div key={agent.id} className="agent-item">
                <div className="agent-left">
                  <span className={`dot ${agent.available ? '' : 'off'}`} />
                  <div>
                    <div className="agent-name">{agent.name}</div>
                    <div className="agent-sub">
                      {agent.available
                        ? `已就绪 · 最近 ${agent.sessionCount ?? 0} 个会话`
                        : agent.reason ?? '未检测到命令'}
                    </div>
                  </div>
                </div>
                <span className="mono" style={{ color: 'var(--muted)' }}>
                  {agent.cliName}
                </span>
              </div>
            ))}
          </div>
        </section>

        {/* Recent Received Photos */}
        <section className="card">
          <div className="section-head">
            <span className="section-title">最近接收</span>
            <span className="agent-sub">可直接拖拽至会话 · 点击访达定位</span>
          </div>
          {recentImages.length > 0 && status ? (
            <div className="thumb-grid">
              {recentImages.map((img) => (
                <div
                  key={img.id}
                  className="thumb-item"
                  draggable={true}
                  title={`${img.filename}\n• 按住直接拖入聊天窗口/会话\n• 单击在访达中定位\n• 右键复制图片到剪贴板`}
                  onDragStart={(e) => {
                    e.preventDefault();
                    window.aeyeDesktop.startDrag(img.absolutePath);
                  }}
                  onClick={() => void window.aeyeDesktop.revealFile(img.absolutePath)}
                  onContextMenu={async (e) => {
                    e.preventDefault();
                    const copied = await window.aeyeDesktop.copyImage(img.absolutePath);
                    if (copied) showToast('已复制图片，可直接粘贴进会话');
                  }}
                >
                  <img
                    src={`http://127.0.0.1:${status.port}${img.thumbUrl}?token=${encodeURIComponent(status.token)}`}
                    alt={img.filename}
                    draggable={false}
                  />
                  <div className="thumb-drag-badge">可拖动</div>
                </div>
              ))}
            </div>
          ) : (
            <div className="empty-state">尚未收到图片，打开微信小程序扫码拍照即可同步到这里</div>
          )}
        </section>
      </main>

      {toast && <div className="toast">{toast}</div>}
    </>
  );
}
