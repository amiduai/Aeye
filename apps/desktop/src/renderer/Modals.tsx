import React, { useEffect, useState } from 'react';
import type { AgentSession, InboxImage } from '@aeye/protocol';
import type { CoreStatusSnapshot } from '@aeye/core';
import { AgentLogo, Icon } from './icons.js';
import { buildMediaUrl, formatFileSize, formatFileTime, type ModalState } from './types.js';

interface ModalsProps {
  modal: ModalState;
  status: CoreStatusSnapshot | null;
  axTrusted: boolean;
  onClose: () => void;
  onCopyText: (text: string, toastMsg: string) => void;
  onCopyImage: (img: InboxImage) => void;
  onRevealFile: (img: InboxImage) => void;
  onOpenInboxDir: () => void;
  onChooseInboxDir: () => Promise<void>;
  onSaveInboxDir: (dir: string) => Promise<void>;
  onSavePort: (port: number) => Promise<void>;
  onRotateToken: () => Promise<void>;
  onDisconnectClient: (id?: string) => Promise<void>;
  onOpenAccessibilitySettings: () => Promise<void>;
  onRecheckAccessibility: () => Promise<void>;
  onRedetectAgents: () => Promise<void>;
  onDeleteImages: (ids: string[]) => Promise<void>;
  onRequestDeleteSingle: (id: string) => void;
  onQuitApp: () => Promise<void>;
}

export function Modals({
  modal,
  status,
  axTrusted,
  onClose,
  onCopyText,
  onCopyImage,
  onRevealFile,
  onOpenInboxDir,
  onChooseInboxDir,
  onSaveInboxDir,
  onSavePort,
  onRotateToken,
  onDisconnectClient,
  onOpenAccessibilitySettings,
  onRecheckAccessibility,
  onRedetectAgents,
  onDeleteImages,
  onRequestDeleteSingle,
  onQuitApp,
}: ModalsProps) {
  const [editValue, setEditValue] = useState('');
  const [sessions, setSessions] = useState<AgentSession[]>([]);
  const [sessionsLoading, setSessionsLoading] = useState(false);

  useEffect(() => {
    if (!modal) return;
    if (modal.type === 'folder') {
      setEditValue(status?.inboxDir ?? '');
    } else if (modal.type === 'port') {
      setEditValue(String(status?.port ?? 19890));
    } else if (modal.type === 'agent') {
      setSessions([]);
      setSessionsLoading(true);
      void window.aeyeDesktop
        .getAgentSessions(modal.agent.id)
        .then((list) => setSessions(list))
        .catch(() => setSessions([]))
        .finally(() => setSessionsLoading(false));
    }
  }, [modal, status?.inboxDir, status?.port]);

  if (!modal) return null;

  const primaryIp = status?.ips[0] ?? '127.0.0.1';
  const port = status?.port ?? 19890;
  let title = '';
  let wide = false;
  let body: React.ReactNode = null;
  let actions: React.ReactNode = null;

  const closeBtn = (
    <button className="btn outline" onClick={onClose}>
      关闭
    </button>
  );

  switch (modal.type) {
    case 'pair': {
      title = '连接设备';
      body = (
        <div className="pair">
          <div className="qr">
            {status?.qrDataUrl ? (
              <img src={status.qrDataUrl} alt="Aeye 配对二维码" />
            ) : (
              <span className="muted small">生成中…</span>
            )}
          </div>
          <div>
            <b>使用万凡助手扫码配对</b>
            <p>手机与电脑连接同一 Wi-Fi 后，打开万凡助手扫描左侧二维码即可连接。</p>
            <div className="tech">
              {primaryIp}:{port}
            </div>
          </div>
        </div>
      );
      actions = (
        <>
          {status?.pairingUri && (
            <button
              className="btn outline"
              onClick={() => onCopyText(status.pairingUri, '已复制配对链接')}
            >
              <Icon name="copy" />
              复制配对码
            </button>
          )}
          <button className="btn primary" onClick={onClose}>
            完成
          </button>
        </>
      );
      break;
    }

    case 'device': {
      title = modal.clientName;
      body = (
        <>
          <p>设备地址：<span className="tech">{modal.clientIp}</span></p>
          <p>断开连接将结束当前设备的访问，重新扫码配对后可恢复。</p>
        </>
      );
      actions = (
        <>
          {closeBtn}
          <button
            className="btn primary"
            onClick={() => void onDisconnectClient(modal.clientId)}
          >
            断开连接
          </button>
        </>
      );
      break;
    }

    case 'permission': {
      title = '辅助功能权限';
      body = (
        <>
          <p>
            当前状态：<b>{axTrusted ? '已授权' : '未授权'}</b>
          </p>
          <p>
            自动将图片注入 Agent 对话输入框需要 macOS「辅助功能」授权。仅保存文件到外挂目录不受该权限影响。
          </p>
          <p>
            若系统设置列表中已有旧版 Aeye 仍未生效，请先点「-」移除再重新添加，并重启 Aeye。
          </p>
        </>
      );
      actions = (
        <>
          {closeBtn}
          <button className="btn outline" onClick={() => void onRecheckAccessibility()}>
            重新检测
          </button>
          <button className="btn primary" onClick={() => void onOpenAccessibilitySettings()}>
            打开系统设置
          </button>
        </>
      );
      break;
    }

    case 'reset': {
      title = '重置设备密钥';
      body = <p>重置密钥后，所有已配对设备需要重新扫码连接才能继续上传文件。</p>;
      actions = (
        <>
          {closeBtn}
          <button className="btn primary" onClick={() => void onRotateToken()}>
            确认重置
          </button>
        </>
      );
      break;
    }

    case 'agent': {
      const ag = modal.agent;
      title = ag.name;
      body = (
        <>
          <div className="agent" style={{ marginBottom: 12 }}>
            <AgentLogo id={ag.id} name={ag.name} />
            <div>
              <b>{ag.name}</b>
              <span className="meta">
                <i className={`dot ${ag.available ? '' : 'off'}`} />
                {ag.available ? '已就绪' : ag.reason ?? '未检测到命令'}
              </span>
            </div>
          </div>
          <p>
            最近 {ag.sessionCount ?? sessions.length} 个会话 · 接入标识{' '}
            <span className="tech">{ag.cliName}</span>
          </p>
          {ag.binaryPath && (
            <p className="small">
              路径：<span className="tech">{ag.binaryPath}</span>
            </p>
          )}
          <div className="session-list">
            {sessionsLoading ? (
              <div className="session-item muted">正在读取会话列表…</div>
            ) : sessions.length > 0 ? (
              sessions.slice(0, 8).map((s) => (
                <div key={s.id} className="session-item">
                  <span className="session-title">{s.title || s.id}</span>
                  <span className="muted tech">{formatFileTime(s.updatedAt)}</span>
                </div>
              ))
            ) : (
              <div className="session-item muted">暂无最近会话记录</div>
            )}
          </div>
        </>
      );
      actions = (
        <>
          {closeBtn}
          <button className="btn primary" onClick={() => void onRedetectAgents()}>
            重新检测
          </button>
        </>
      );
      break;
    }

    case 'file': {
      const img = modal.image;
      wide = true;
      title = img.filename;
      const previewUrl = status
        ? buildMediaUrl(status.port, status.token, img.rawUrl)
        : '';
      body = (
        <>
          {previewUrl && (
            <img className="preview-img" src={previewUrl} alt={img.filename} />
          )}
          <p className="preview-label">
            {formatFileSize(img.size)} · {formatFileTime(img.createdAt)} ·{' '}
            <span className="tech">{img.relativePath}</span>
          </p>
        </>
      );
      actions = (
        <>
          <button className="btn outline" onClick={() => onCopyImage(img)}>
            <Icon name="copy" />
            复制图片
          </button>
          <button className="btn outline" onClick={() => onRevealFile(img)}>
            <Icon name="folder" />
            在 Finder 中显示
          </button>
          <button className="btn outline" onClick={() => onRequestDeleteSingle(img.id)}>
            <Icon name="trash" />
            删除
          </button>
          {closeBtn}
        </>
      );
      break;
    }

    case 'delete': {
      title = '删除文件';
      body = (
        <p>确认从外挂目录中永久删除选中的 {modal.ids.length} 个文件？此操作不可恢复。</p>
      );
      actions = (
        <>
          {closeBtn}
          <button className="btn primary" onClick={() => void onDeleteImages(modal.ids)}>
            确认删除
          </button>
        </>
      );
      break;
    }

    case 'folder': {
      title = '更改存储位置';
      body = (
        <>
          <p>选择或输入外挂目录路径，新接收的照片与视频将保存在该目录下。</p>
          <label className="search" style={{ marginTop: 12 }}>
            <Icon name="folder" />
            <input
              aria-label="外挂目录路径"
              value={editValue}
              onChange={(e) => setEditValue(e.target.value)}
            />
          </label>
        </>
      );
      actions = (
        <>
          <button className="btn outline" onClick={onOpenInboxDir}>
            打开目录
          </button>
          <button className="btn outline" onClick={() => void onChooseInboxDir()}>
            选择文件夹…
          </button>
          {closeBtn}
          <button
            className="btn primary"
            onClick={() => void onSaveInboxDir(editValue)}
          >
            保存
          </button>
        </>
      );
      break;
    }

    case 'port': {
      title = '修改服务端口';
      body = (
        <>
          <p>修改局域网监听端口（1–65535）。保存后将在下次启动 Aeye 时生效。</p>
          <label className="search" style={{ marginTop: 12 }}>
            <input
              aria-label="局域网端口"
              type="number"
              min={1}
              max={65535}
              value={editValue}
              onChange={(e) => setEditValue(e.target.value)}
            />
          </label>
        </>
      );
      actions = (
        <>
          {closeBtn}
          <button
            className="btn primary"
            onClick={() => {
              const parsed = Number(editValue.trim());
              void onSavePort(parsed);
            }}
          >
            保存
          </button>
        </>
      );
      break;
    }

    case 'about': {
      title = '关于 Aeye';
      body = (
        <>
          <p>万凡助手 · 桌面连接网关</p>
          <p className="tech small">Desktop V0.1.0 · Tauri v2 + Core Sidecar</p>
        </>
      );
      actions = closeBtn;
      break;
    }

    case 'quit': {
      title = '退出 Aeye';
      body = <p>退出后局域网连接服务将停止，手机端将无法继续同步文件。</p>;
      actions = (
        <>
          {closeBtn}
          <button className="btn primary" onClick={() => void onQuitApp()}>
            退出应用
          </button>
        </>
      );
      break;
    }
  }

  return (
    <div className="modal-layer" onClick={onClose}>
      <div
        className={`modal ${wide ? 'wide' : ''}`}
        role="dialog"
        aria-modal="true"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-head">
          <h3>{title}</h3>
          <span className="spacer" />
          <button className="btn" aria-label="关闭弹窗" onClick={onClose}>
            <Icon name="close" />
          </button>
        </div>
        {body}
        <div className="modal-actions">{actions}</div>
      </div>
    </div>
  );
}
