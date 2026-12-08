import React, { useCallback, useEffect, useMemo, useState } from 'react';
import type { AgentInfo, InboxBatch, InboxImage, ServerEvent } from '@aeye/protocol';
import type { CoreStatusSnapshot } from '@aeye/core';
import { AgentLogo, Icon, type IconName } from './icons.js';
import { Modals } from './Modals.js';
import { loadSavedThemeIndex, THEMES, THEME_STORAGE_KEY } from './themes.js';
import {
  buildMediaUrl,
  formatFileSize,
  formatFileTime,
  maskToken,
  PAGE_NAMES,
  type ModalState,
  type PageIndex,
  type SortMode,
  type ViewMode,
} from './types.js';

const NAV_ITEMS: Array<{ index: PageIndex; label: string; icon: IconName }> = [
  { index: 0, label: '概览', icon: 'grid' },
  { index: 1, label: '连接设备', icon: 'phone' },
  { index: 2, label: '本机 Agent', icon: 'agent' },
  { index: 3, label: '文件', icon: 'folder' },
];

export function App() {
  const [themeIndex, setThemeIndex] = useState<number>(loadSavedThemeIndex);
  const [page, setPage] = useState<PageIndex>(0);
  const [modal, setModal] = useState<ModalState>(null);
  const [status, setStatus] = useState<CoreStatusSnapshot | null>(null);
  const [agents, setAgents] = useState<AgentInfo[]>([]);
  const [batches, setBatches] = useState<InboxBatch[]>([]);
  const [totalImages, setTotalImages] = useState(0);
  const [axTrusted, setAxTrusted] = useState(true);
  const [autostart, setAutostart] = useState(false);
  const [hideOnClose, setHideOnClose] = useState(true);

  const [viewMode, setViewMode] = useState<ViewMode>('grid');
  const [sortMode, setSortMode] = useState<SortMode>('new');
  const [query, setQuery] = useState('');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [showToken, setShowToken] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 2200);
  }, []);

  const refreshAccessibility = useCallback(async () => {
    try {
      const ok = await window.aeyeDesktop.checkAccessibility();
      setAxTrusted(ok);
      return ok;
    } catch {
      return true;
    }
  }, []);

  const refreshInbox = useCallback(async () => {
    const ib = await window.aeyeDesktop.getInbox();
    setBatches(ib.batches);
    setTotalImages(ib.total);
  }, []);

  const refreshStatus = useCallback(async () => {
    const st = await window.aeyeDesktop.getStatus();
    setStatus(st);
  }, []);

  const loadAll = useCallback(async () => {
    const [st, ag, ib, auto, hide] = await Promise.all([
      window.aeyeDesktop.getStatus(),
      window.aeyeDesktop.getAgents(),
      window.aeyeDesktop.getInbox(),
      window.aeyeDesktop.getAutostart().catch(() => false),
      window.aeyeDesktop.getHideOnClose().catch(() => true),
    ]);
    setStatus(st);
    setAgents(ag);
    setBatches(ib.batches);
    setTotalImages(ib.total);
    setAutostart(auto);
    setHideOnClose(hide);
  }, []);

  useEffect(() => {
    void loadAll();
    void refreshAccessibility();

    const onFocus = () => {
      void refreshAccessibility();
      void refreshStatus();
    };
    window.addEventListener('focus', onFocus);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setModal(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);

    const unsubAx = window.aeyeDesktop.onAccessibilityRequired(() => {
      setAxTrusted(false);
      showToast('缺少辅助功能权限，无法自动贴图到输入框');
    });

    const unsubNav = window.aeyeDesktop.onNavigate((payload) => {
      const nextPage = payload.page;
      if (nextPage >= 0 && nextPage <= 4) {
        setPage(nextPage as PageIndex);
        setSelectedIds(new Set());
      }
      if (payload.modal === 'pair') {
        setModal({ type: 'pair' });
      } else {
        setModal(null);
      }
    });

    const unsubEvt = window.aeyeDesktop.onEvent((evt: ServerEvent) => {
      if (evt.type === 'inbox.updated') {
        void refreshInbox();
        if (evt.action === 'added') {
          showToast(evt.duplicate ? '收到重复图片（已自动去重）' : '已接收新文件并写入外挂目录');
        }
      } else if (evt.type === 'clients.updated') {
        void refreshStatus();
      } else if (evt.type === 'task.completed') {
        showToast(`Agent 任务已完成 (${evt.agentId})`);
      } else if (evt.type === 'task.error') {
        showToast(`Agent 任务失败: ${evt.message.slice(0, 32)}`);
      }
    });

    return () => {
      window.removeEventListener('focus', onFocus);
      window.removeEventListener('keydown', onKeyDown);
      unsubAx();
      unsubNav();
      unsubEvt();
    };
  }, [loadAll, refreshAccessibility, refreshInbox, refreshStatus, showToast]);

  const allImages = useMemo<InboxImage[]>(() => {
    const out: InboxImage[] = [];
    for (const b of batches) {
      for (const img of b.images) {
        out.push(img);
      }
    }
    return out.sort((a, b) => b.createdAt - a.createdAt);
  }, [batches]);

  const filteredImages = useMemo<InboxImage[]>(() => {
    const q = query.trim().toLowerCase();
    const list = q
      ? allImages.filter(
          (f) =>
            f.filename.toLowerCase().includes(q) ||
            f.relativePath.toLowerCase().includes(q)
        )
      : [...allImages];
    if (sortMode === 'old') {
      list.sort((a, b) => a.createdAt - b.createdAt);
    } else if (sortMode === 'name') {
      list.sort((a, b) => a.filename.localeCompare(b.filename));
    }
    return list;
  }, [allImages, query, sortMode]);

  const recentImages = useMemo(() => allImages.slice(0, 5), [allImages]);
  const availableAgents = useMemo(() => agents.filter((a) => a.available).length, [agents]);
  const clients = status?.clients ?? [];
  const primaryIp = status?.ips[0] ?? '127.0.0.1';
  const currentTheme = THEMES[themeIndex] ?? THEMES[2];

  const goPage = (next: PageIndex) => {
    setPage(next);
    setModal(null);
    setSelectedIds(new Set());
  };

  const selectTheme = (idx: number) => {
    setThemeIndex(idx);
    try {
      localStorage.setItem(THEME_STORAGE_KEY, String(idx));
    } catch {
      // ignore
    }
  };

  const handlePickFile = (e: React.MouseEvent, id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (e.metaKey || e.ctrlKey || e.shiftKey) {
        if (next.has(id)) next.delete(id);
        else next.add(id);
      } else {
        next.clear();
        next.add(id);
      }
      return next;
    });
  };

  const handleCopyText = async (text: string, msg: string) => {
    const ok = await window.aeyeDesktop.copyText(text);
    if (ok) showToast(msg);
  };

  const handleCopyImage = async (img: InboxImage) => {
    const ok = await window.aeyeDesktop.copyImage(img.absolutePath);
    if (ok) showToast('已复制图片，可直接粘贴进会话');
  };

  const handleRevealFile = async (img: InboxImage) => {
    await window.aeyeDesktop.revealFile(img.absolutePath);
  };

  const handleRotateToken = async () => {
    const next = await window.aeyeDesktop.rotateToken();
    setStatus(next);
    setModal(null);
    showToast('已重置配对密钥，请重新扫码');
  };

  const handleDisconnectClient = async (id?: string) => {
    const next = await window.aeyeDesktop.disconnectClient(id);
    setStatus(next);
    setModal(null);
    showToast('设备已断开连接');
  };

  const handleChooseInboxDir = async () => {
    const next = await window.aeyeDesktop.chooseInboxDir();
    if (next) {
      setStatus(next);
      await refreshInbox();
      setModal(null);
      showToast('已更换外挂目录');
    }
  };

  const handleSaveInboxDir = async (dir: string) => {
    const trimmed = dir.trim();
    if (!trimmed) return;
    try {
      const next = await window.aeyeDesktop.setInboxDir(trimmed);
      setStatus(next);
      await refreshInbox();
      setModal(null);
      showToast('已更新外挂目录');
    } catch (err) {
      showToast(err instanceof Error ? err.message : '目录更新失败');
    }
  };

  const handleSavePort = async (port: number) => {
    if (!Number.isInteger(port) || port < 1 || port > 65535) {
      showToast('端口号需为 1–65535 的整数');
      return;
    }
    try {
      const next = await window.aeyeDesktop.setPort(port);
      setStatus(next);
      setModal(null);
      showToast('端口已保存，重启 Aeye 后生效');
    } catch (err) {
      showToast(err instanceof Error ? err.message : '端口保存失败');
    }
  };

  const handleDeleteImages = async (ids: string[]) => {
    let deletedCount = 0;
    for (const id of ids) {
      const ok = await window.aeyeDesktop.deleteImage(id).catch(() => false);
      if (ok) deletedCount += 1;
    }
    setSelectedIds(new Set());
    setModal(null);
    await refreshInbox();
    if (deletedCount > 0) {
      showToast(`已删除 ${deletedCount} 个文件`);
    }
  };

  const handleRedetectAgents = async () => {
    const ag = await window.aeyeDesktop.getAgents();
    setAgents(ag);
    const avail = ag.filter((a) => a.available).length;
    if (modal?.type === 'agent') {
      const updated = ag.find((a) => a.id === modal.agent.id);
      if (updated) {
        setModal({ type: 'agent', agent: updated });
      }
    }
    showToast(`检测完成 · ${avail} / ${ag.length} 个 Agent 就绪`);
  };

  const handleToggleAutostart = async () => {
    try {
      const next = await window.aeyeDesktop.setAutostart(!autostart);
      setAutostart(next);
      showToast(next ? '已开启开机自动启动' : '已关闭开机自动启动');
    } catch (err) {
      showToast(err instanceof Error ? err.message : '设置自启动失败');
    }
  };

  const handleToggleHideOnClose = async () => {
    const next = await window.aeyeDesktop.setHideOnClose(!hideOnClose);
    setHideOnClose(next);
  };

  const renderFileTile = (img: InboxImage) => {
    const isSelected = selectedIds.has(img.id);
    const thumbUrl = status
      ? buildMediaUrl(status.port, status.token, img.thumbUrl)
      : '';
    return (
      <button
        key={img.id}
        type="button"
        draggable={true}
        className={`file ${isSelected ? 'selected' : ''}`}
        title={`${img.filename}\n• 拖入 Agent 对话框\n• 双击预览\n• 右键复制图片`}
        onDragStart={(e) => {
          e.preventDefault();
          window.aeyeDesktop.startDrag(img.absolutePath);
        }}
        onClick={(e) => handlePickFile(e, img.id)}
        onDoubleClick={() => setModal({ type: 'file', image: img })}
        onContextMenu={(e) => {
          e.preventDefault();
          void handleCopyImage(img);
        }}
      >
        {thumbUrl && <img src={thumbUrl} alt={img.filename} draggable={false} />}
        <span className="file-name tech">{img.filename}</span>
      </button>
    );
  };

  const renderDeviceRows = () => {
    if (!clients.length) {
      return <div className="muted">暂无已连接设备</div>;
    }
    return clients.map((client) => (
      <div key={client.id} className="device-row">
        <Icon name="phone" />
        <div>
          <b>{client.name}</b>
          <span className="muted small tech">{client.ip}</span>
        </div>
        <span className="spacer" />
        <span className="meta">
          <i className={`dot ${status?.running ? '' : 'off'}`} />
          {status?.running ? '在线' : '离线'}
        </span>
        <button
          className="btn"
          aria-label="设备操作"
          onClick={() =>
            setModal({
              type: 'device',
              clientId: client.id,
              clientName: client.name,
              clientIp: client.ip,
            })
          }
        >
          <Icon name="more" />
        </button>
      </div>
    ));
  };

  const renderOverview = () => (
    <>
      {!axTrusted && (
        <div className="warning">
          <Icon name="warn" />
          辅助功能权限未生效
          <span className="spacer" />
          <button onClick={() => setModal({ type: 'permission' })}>
            去设置 <Icon name="arrow" />
          </button>
        </div>
      )}

      <section className="section">
        <div className="section-head">
          <h3>已连接设备</h3>
          <span className="spacer" />
          <button className="btn primary" onClick={() => setModal({ type: 'pair' })}>
            <Icon name="plus" />
            连接设备
          </button>
        </div>
        {renderDeviceRows()}
      </section>

      <section className="section">
        <div className="section-head">
          <h3>本机 Agent</h3>
          <span className="spacer" />
          <span className="muted small">
            {availableAgents} / {agents.length} 可用
          </span>
        </div>
        <div className="agent-strip">
          {agents.map((ag) => (
            <button
              key={ag.id}
              type="button"
              className="agent"
              style={{ textAlign: 'left', padding: 4, borderRadius: 'var(--radius)' }}
              onClick={() => setModal({ type: 'agent', agent: ag })}
            >
              <AgentLogo id={ag.id} name={ag.name} />
              <div style={{ minWidth: 0 }}>
                <b>{ag.name}</b>
                <span className="meta">
                  <i className={`dot ${ag.available ? '' : 'off'}`} />
                  {ag.available ? '已就绪' : '未检测到'}
                </span>
              </div>
            </button>
          ))}
        </div>
      </section>

      <section className="section">
        <div className="section-head">
          <h3>最近接收</h3>
          <span className="spacer" />
          <button className="btn" onClick={() => goPage(3)}>
            打开目录
            <Icon name="arrow" />
          </button>
        </div>
        {recentImages.length > 0 ? (
          <div className="thumb-grid">{recentImages.map(renderFileTile)}</div>
        ) : (
          <div className="muted">
            尚未收到文件，使用手机万凡助手扫码拍照即可同步到这里
          </div>
        )}
      </section>
    </>
  );

  const renderDevices = () => (
    <>
      <section className="section">
        <div className="section-head">
          <h3>已连接设备</h3>
          <span className="spacer" />
          <button className="btn primary" onClick={() => setModal({ type: 'pair' })}>
            <Icon name="plus" />
            连接设备
          </button>
        </div>
        {renderDeviceRows()}
      </section>

      <section className="section">
        <div className="section-head">
          <h3>连接新设备</h3>
        </div>
        <div className="pair">
          <div className="qr">
            {status?.qrDataUrl ? (
              <img src={status.qrDataUrl} alt="Aeye 配对二维码" />
            ) : (
              <span className="muted small">加载中…</span>
            )}
          </div>
          <div>
            <b>使用万凡助手扫码配对</b>
            <p className="muted small">手机与电脑连接同一 Wi-Fi</p>
            <div className="muted">局域网地址</div>
            <div className="tech" title={status?.ips.join(', ')}>
              {primaryIp}:{status?.port ?? 19890}
            </div>
            <div className="muted">设备密钥</div>
            <div className="token-row">
              <div className="tech">
                {status ? (showToken ? status.token : maskToken(status.token)) : '—'}
              </div>
              {status?.token && (
                <button
                  type="button"
                  className="token-toggle"
                  title={showToken ? '隐藏密钥' : '显示密钥'}
                  aria-label={showToken ? '隐藏密钥' : '显示密钥'}
                  onClick={() => setShowToken((prev) => !prev)}
                >
                  <Icon name={showToken ? 'eyeOff' : 'eye'} />
                </button>
              )}
            </div>
            <button
              className="btn outline"
              style={{ marginRight: 8 }}
              disabled={!status?.pairingUri}
              onClick={() =>
                status && void handleCopyText(status.pairingUri, '已复制配对链接')
              }
            >
              <Icon name="copy" />
              复制配对码
            </button>
            <button className="btn outline" onClick={() => setModal({ type: 'reset' })}>
              重置密钥
            </button>
          </div>
        </div>
      </section>
    </>
  );

  const renderAgents = () => (
    <>
      <div className="toolbar">
        <span className="meta">
          <i className={`dot ${availableAgents > 0 ? '' : 'off'}`} />
          {availableAgents} / {agents.length} Agent 可用
        </span>
        <span className="spacer" />
        <button className="btn outline" onClick={() => void handleRedetectAgents()}>
          <Icon name="refresh" />
          重新检测
        </button>
      </div>
      <table className="table">
        <thead>
          <tr>
            <th>Agent</th>
            <th>状态</th>
            <th>最近会话</th>
            <th>接入标识</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {agents.map((ag) => (
            <tr key={ag.id}>
              <td>
                <div className="agent">
                  <AgentLogo id={ag.id} name={ag.name} />
                  <b>{ag.name}</b>
                </div>
              </td>
              <td>
                <span className="meta">
                  <i className={`dot ${ag.available ? '' : 'off'}`} />
                  {ag.available ? '已就绪' : '未检测到'}
                </span>
              </td>
              <td>{ag.sessionCount ?? 0}</td>
              <td className="tech muted">{ag.cliName}</td>
              <td>
                <button
                  className="btn outline"
                  onClick={() => setModal({ type: 'agent', agent: ag })}
                >
                  详情
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );

  const renderDirectory = () => (
    <>
      <div className="toolbar">
        <label className="search">
          <Icon name="search" />
          <input
            aria-label="搜索文件"
            value={query}
            placeholder="搜索文件"
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
        <span className="spacer" />
        {selectedIds.size > 0 && (
          <button
            className="btn outline"
            onClick={() => setModal({ type: 'delete', ids: Array.from(selectedIds) })}
          >
            <Icon name="trash" />
            删除 {selectedIds.size}
          </button>
        )}
        <select
          aria-label="排序"
          value={sortMode}
          onChange={(e) => setSortMode(e.target.value as SortMode)}
        >
          <option value="new">最新接收</option>
          <option value="old">最早接收</option>
          <option value="name">文件名称</option>
        </select>
        <button
          className={`btn ${viewMode === 'grid' ? 'primary' : 'outline'}`}
          aria-label="网格视图"
          onClick={() => setViewMode('grid')}
        >
          <Icon name="grid" />
        </button>
        <button
          className={`btn ${viewMode === 'list' ? 'primary' : 'outline'}`}
          aria-label="列表视图"
          onClick={() => setViewMode('list')}
        >
          <Icon name="list" />
        </button>
      </div>

      {filteredImages.length === 0 ? (
        <div className="empty">
          {query.trim() ? '没有匹配的文件' : '尚未收到文件，打开万凡助手拍照即可同步到这里'}
        </div>
      ) : viewMode === 'grid' ? (
        <div className="thumb-grid dirgrid">{filteredImages.map(renderFileTile)}</div>
      ) : (
        <table className="table">
          <thead>
            <tr>
              <th>文件名称</th>
              <th>大小</th>
              <th>接收时间</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {filteredImages.map((img) => {
              const thumbUrl = status
                ? buildMediaUrl(status.port, status.token, img.thumbUrl)
                : '';
              const isSelected = selectedIds.has(img.id);
              return (
                <tr
                  key={img.id}
                  draggable={true}
                  className={`file-row ${isSelected ? 'selected' : ''}`}
                  onDragStart={(e) => {
                    e.preventDefault();
                    window.aeyeDesktop.startDrag(img.absolutePath);
                  }}
                  onClick={(e) => handlePickFile(e, img.id)}
                  onDoubleClick={() => setModal({ type: 'file', image: img })}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    void handleCopyImage(img);
                  }}
                >
                  <td className="tech">
                    {thumbUrl && <img src={thumbUrl} alt="" draggable={false} />}
                    {img.filename}
                  </td>
                  <td>{formatFileSize(img.size)}</td>
                  <td>{formatFileTime(img.createdAt)}</td>
                  <td>
                    <button
                      className="btn outline"
                      onClick={(e) => {
                        e.stopPropagation();
                        setModal({ type: 'file', image: img });
                      }}
                    >
                      预览
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </>
  );

  const renderSettings = () => (
    <>
      <section className="section">
        <div className="section-head">
          <h3>外观主题</h3>
        </div>
        <div className="swatches">
          {THEMES.map((t) => (
            <button
              key={t.id}
              type="button"
              className={`swatch ${themeIndex === t.index ? 'chosen' : ''}`}
              onClick={() => selectTheme(t.index)}
            >
              <span className="swatch-preview" style={{ background: t.bg }}>
                <span style={{ background: t.side }}>
                  <i style={{ background: t.accent }} />
                  <i style={{ background: '#8888' }} />
                  <i style={{ background: '#8888' }} />
                </span>
                <div>
                  <em style={{ background: t.isDark ? '#eef1ef' : '#222222' }} />
                  <strong style={{ background: t.accent }} />
                </div>
              </span>
              <span className="small">{t.name}</span>
            </button>
          ))}
        </div>
      </section>

      <section className="section">
        <div className="section-head">
          <h3>常规</h3>
        </div>

        <div className="setting">
          <div>
            <b>开机自动启动</b>
          </div>
          <span className="spacer" />
          <button
            type="button"
            aria-label="开机自动启动"
            aria-pressed={autostart}
            className={`switch ${autostart ? 'on' : ''}`}
            onClick={() => void handleToggleAutostart()}
          >
            <i />
          </button>
        </div>

        <div className="setting">
          <div>
            <b>关闭窗口后继续运行</b>
          </div>
          <span className="spacer" />
          <button
            type="button"
            aria-label="后台运行"
            aria-pressed={hideOnClose}
            className={`switch ${hideOnClose ? 'on' : ''}`}
            onClick={() => void handleToggleHideOnClose()}
          >
            <i />
          </button>
        </div>

        <div className="setting">
          <div>
            <b>文件存储</b>
            <p className="tech">{status?.inboxDir ?? '—'}</p>
          </div>
          <span className="spacer" />
          <button className="btn outline" onClick={() => setModal({ type: 'folder' })}>
            更改存储位置
          </button>
        </div>

        <div className="setting">
          <div>
            <b>局域网服务端口</b>
            <p className="tech">{status?.port ?? 19890}</p>
          </div>
          <span className="spacer" />
          <button className="btn outline" onClick={() => setModal({ type: 'port' })}>
            修改
          </button>
        </div>

        <div className="setting">
          <div>
            <b>辅助功能权限</b>
            <p>{axTrusted ? '已授权' : '未授权'}</p>
          </div>
          <span className="spacer" />
          <button className="btn outline" onClick={() => setModal({ type: 'permission' })}>
            管理权限
          </button>
        </div>

        <div className="setting">
          <div>
            <b>关于 Aeye</b>
            <p>桌面端 · V0.1.0</p>
          </div>
          <span className="spacer" />
          <button className="btn outline" onClick={() => setModal({ type: 'about' })}>
            关于
          </button>
        </div>
      </section>
    </>
  );

  const pageBody = [
    renderOverview,
    renderDevices,
    renderAgents,
    renderDirectory,
    renderSettings,
  ][page]();

  return (
    <div className={`window ${currentTheme.id}`}>
      <aside className="side">
        <div className="traffic" data-tauri-drag-region />
        <div className="brand" data-tauri-drag-region>
          <Icon name="eye" />
          Aeye
        </div>

        {NAV_ITEMS.map((item) => (
          <button
            key={item.index}
            type="button"
            className={`navrow ${page === item.index ? 'on' : ''}`}
            onClick={() => goPage(item.index)}
          >
            <Icon name={item.icon} />
            {item.label}
          </button>
        ))}

        <span className="spacer" />

        <button
          type="button"
          className={`navrow ${page === 4 ? 'on' : ''}`}
          onClick={() => goPage(4)}
        >
          <Icon name="gear" />
          设置
        </button>

        <div className="service">
          <i className={`dot ${status?.running ? '' : 'off'}`} />
          {status?.running ? '服务运行中' : '服务启动中'}
          <span className="spacer" />
          <button
            type="button"
            className="btn"
            style={{ padding: 4 }}
            title="退出 Aeye"
            aria-label="退出 Aeye"
            onClick={() => setModal({ type: 'quit' })}
          >
            <Icon name="more" />
          </button>
        </div>
      </aside>

      <div className="content">
        <header className="top" data-tauri-drag-region>
          <h2 data-tauri-drag-region>{PAGE_NAMES[page]}</h2>
          <span className="spacer" data-tauri-drag-region />
          <span className="meta" data-tauri-drag-region>
            <i className={`dot ${status?.running ? '' : 'off'}`} />
            {status?.running ? `局域网 · ${status.port}` : '服务未就绪'}
          </span>
        </header>

        <main className="body">{pageBody}</main>

        <footer className="footer">
          <button
            type="button"
            className="footer-path"
            title="点击在 Finder 中打开"
            onClick={() => void window.aeyeDesktop.openInboxDir()}
          >
            <Icon name="folder" />
            <span className="tech">{status?.inboxDir ?? '—'}</span>
          </button>
          <span className="spacer" />
          <span>{totalImages} 个文件</span>
        </footer>
      </div>

      <Modals
        modal={modal}
        status={status}
        axTrusted={axTrusted}
        onClose={() => setModal(null)}
        onCopyText={(text, msg) => void handleCopyText(text, msg)}
        onCopyImage={(img) => void handleCopyImage(img)}
        onRevealFile={(img) => void handleRevealFile(img)}
        onOpenInboxDir={() => void window.aeyeDesktop.openInboxDir()}
        onChooseInboxDir={handleChooseInboxDir}
        onSaveInboxDir={handleSaveInboxDir}
        onSavePort={handleSavePort}
        onRotateToken={handleRotateToken}
        onDisconnectClient={handleDisconnectClient}
        onOpenAccessibilitySettings={async () => {
          await window.aeyeDesktop.openAccessibilitySettings();
        }}
        onRecheckAccessibility={async () => {
          const ok = await refreshAccessibility();
          showToast(ok ? '辅助功能权限已生效' : '仍未生效，请删掉旧项后重加并重启');
        }}
        onRedetectAgents={handleRedetectAgents}
        onDeleteImages={handleDeleteImages}
        onRequestDeleteSingle={(id) => setModal({ type: 'delete', ids: [id] })}
        onQuitApp={() => window.aeyeDesktop.quitApp()}
      />

      {toast && <div className="toast">{toast}</div>}
    </div>
  );
}
