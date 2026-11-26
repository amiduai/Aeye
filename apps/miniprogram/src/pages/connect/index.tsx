import { useState } from 'react';
import Taro, { useDidShow } from '@tarojs/taro';
import { Text, View } from '@tarojs/components';
import {
  clearConnection,
  loadSavedConnection,
  pairFromUri,
  type SavedConnection,
} from '../../services/aeyeClient';
import { AppIcon } from '../../components/AppIcon';
import './index.scss';

export default function ConnectPage() {
  const [conn, setConn] = useState<SavedConnection | null>(null);
  const [showTroubleshooting, setShowTroubleshooting] = useState(false);

  const refresh = () => {
    setConn(loadSavedConnection());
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
      }, 450);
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
              }, 450);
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

  if (!conn) {
    return (
      <View className='screen-container connect-screen'>
        <View className='connect-center'>
          <View className='connect-scan-box' onClick={() => void handleScan()}>
            <AppIcon name='scan-white' size={88} />
          </View>
          <Text className='connect-title'>扫码连接电脑</Text>
          <Text className='connect-subtitle'>扫描电脑端二维码，连接 Aeye</Text>
          <View className='btn-unit btn-unit--primary connect-scan-cta' onClick={() => void handleScan()}>
            开始扫码
          </View>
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

  return (
    <View className='screen-container connect-screen'>
      <View className='connect-top'>
        <View className='connected-hero'>
          <View className='connected-hero-check'>
            <AppIcon name='check-white' size={38} />
          </View>
          <View className='connected-hero-text'>
            <Text className='connected-hero-name'>{conn.deviceName}</Text>
            <Text className='connected-hero-ip mono-font'>已连接 · {conn.host}</Text>
          </View>
        </View>

        <View className='device-info-card'>
          <View className='device-info-row'>
            <Text className='info-label'>局域网服务</Text>
            <Text className='info-value mono-font'>
              {conn.host}:{conn.port}
            </Text>
          </View>
          <View className='device-info-divider' />
          <View className='device-info-row'>
            <Text className='info-label'>外挂落盘目录</Text>
            <Text className='info-value mono-font'>{conn.inboxDir || '~/AeyeInbox'}</Text>
          </View>
        </View>

        <View className='device-actions'>
          <View className='btn-unit btn-unit--accent-soft' onClick={() => void handleScan()}>
            重新扫码
          </View>
          <View className='btn-unit btn-unit--danger' onClick={handleDisconnect}>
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
