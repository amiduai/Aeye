import { useState } from 'react';
import Taro, { useDidShow } from '@tarojs/taro';
import { Text, View } from '@tarojs/components';
import {
  clearConnection,
  loadSavedConnection,
  pairFromUri,
  type SavedConnection,
} from '../../services/aeyeClient';
import './index.scss';

export default function ConnectPage() {
  const [conn, setConn] = useState<SavedConnection | null>(null);
  const [showTroubleshooting, setShowTroubleshooting] = useState(false);

  const refresh = () => {
    const saved = loadSavedConnection();
    setConn(saved);
  };

  useDidShow(() => {
    refresh();
  });

  const handleScan = async () => {
    try {
      const res = await Taro.scanCode({ onlyFromCamera: false });
      Taro.showLoading({ title: '连接中…' });
      const connected = await pairFromUri(res.result);
      Taro.hideLoading();
      refresh();
      Taro.showToast({ title: `已连接 ${connected.deviceName}`, icon: 'success' });
      setTimeout(() => {
        void Taro.switchTab({ url: '/pages/index/index' });
      }, 500);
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
            .then((connected) => {
              Taro.hideLoading();
              refresh();
              Taro.showToast({ title: `已连接 ${connected.deviceName}`, icon: 'success' });
              setTimeout(() => {
                void Taro.switchTab({ url: '/pages/index/index' });
              }, 500);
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

  const handleDisconnect = () => {
    clearConnection();
    setConn(null);
    Taro.showToast({ title: '已断开连接', icon: 'none' });
    setTimeout(() => {
      void Taro.switchTab({ url: '/pages/index/index' });
    }, 400);
  };

  // 1. 未连接状态：极简单个扫码按钮与极轻排查引导
  if (!conn) {
    return (
      <View className='screen-container connect-screen'>
        <View className='connect-header'>
          <Text className='connect-title'>设备连接</Text>
          <Text className='connect-subtitle'>将手机接入电脑端 Aeye 视觉服务</Text>
        </View>

        <View className='connect-card'>
          <View className='scan-btn-primary' onClick={() => void handleScan()}>
            <Text className='scan-btn-primary-text'>扫码连接电脑</Text>
          </View>
          <Text className='connect-tip'>电脑端点击菜单栏 Aeye 图标展示二维码</Text>
        </View>

        <View className='connect-footer'>
          <Text className='footer-link' onClick={handleManualPairPrompt}>
            手动输入配对码
          </Text>
          <Text
            className='footer-link footer-link--muted'
            onClick={() => setShowTroubleshooting(!showTroubleshooting)}
          >
            {showTroubleshooting ? '收起排查说明' : '连接遇到问题？'}
          </Text>
          {showTroubleshooting && (
            <View className='trouble-card'>
              <Text className='trouble-item'>1. 手机与电脑需连接同一 Wi-Fi。</Text>
              <Text className='trouble-item'>
                2. iOS 首次使用需在「设置 → 微信 → 本地网络」开启权限。
              </Text>
              <Text className='trouble-item'>3. 确保电脑防火墙放行 19890 端口。</Text>
            </View>
          )}
        </View>
      </View>
    );
  }

  // 2. 已连接状态：展示已绑定电脑与管理操作
  return (
    <View className='screen-container connect-screen'>
      <View className='connect-header'>
        <Text className='connect-title'>已连接电脑</Text>
        <Text className='connect-subtitle'>局域网通道正常，随时可以拍照注入</Text>
      </View>

      <View className='device-card'>
        <View className='device-card-header'>
          <View className='device-status-badge'>
            <View className='status-dot-active' />
            <Text className='device-status-text'>在线</Text>
          </View>
          <Text className='device-name-text'>{conn.deviceName}</Text>
        </View>

        <View className='device-info-list'>
          <View className='device-info-row'>
            <Text className='info-label'>局域网地址</Text>
            <Text className='info-value mono-font'>
              {conn.host}:{conn.port}
            </Text>
          </View>
          <View className='device-info-row'>
            <Text className='info-label'>外挂落盘目录</Text>
            <Text className='info-value mono-font'>{conn.inboxDir || '默认外挂目录'}</Text>
          </View>
        </View>

        <View className='device-actions'>
          <View className='btn-unit' onClick={() => void handleScan()}>
            重新扫码
          </View>
          <View
            className='btn-unit'
            style={{
              color: 'var(--status-error)',
              backgroundColor: 'rgba(239, 68, 68, 0.08)',
              borderColor: 'transparent',
            }}
            onClick={handleDisconnect}
          >
            断开连接
          </View>
        </View>
      </View>

      <View className='connect-footer'>
        <Text
          className='footer-link footer-link--muted'
          onClick={() => setShowTroubleshooting(!showTroubleshooting)}
        >
          {showTroubleshooting ? '收起排查说明' : '局域网连不上？排查指南'}
        </Text>
        {showTroubleshooting && (
          <View className='trouble-card'>
            <Text className='trouble-item'>1. 手机与电脑需连接同一 Wi-Fi。</Text>
            <Text className='trouble-item'>
              2. iOS 首次使用需在「设置 → 微信 → 本地网络」开启权限。
            </Text>
            <Text className='trouble-item'>3. 电脑防火墙放行 19890 端口。</Text>
          </View>
        )}
      </View>
    </View>
  );
}
