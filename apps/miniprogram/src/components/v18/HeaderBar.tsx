import { useMemo } from 'react';
import { Text, View } from '@tarojs/components';
import type { MiniThemeSpec } from '../../services/theme';
import { getCapsuleMetrics } from '../../services/capsule';
import { BrandMarkIcon, VectorIcon } from '../VectorIcon';

export type V18Screen =
  | 'scan'
  | 'agents'
  | 'capture'
  | 'chat'
  | 'files'
  | 'capture_settings'
  | 'home_tools'
  | 'home_settings'
  | 'about'
  | 'terms'
  | 'privacy'
  | 'theme_picker'
  | 'ui_practice';

interface HeaderBarProps {
  screen: V18Screen;
  workspaceMode: 'capture' | 'chat';
  theme: MiniThemeSpec;
  onBack: () => void;
  onToggleDrawer: () => void;
  onSwitchWorkspace: (mode: 'capture' | 'chat') => void;
}

const SUBPAGE_TITLES: Partial<Record<V18Screen, string>> = {
  about: '关于',
  terms: '用户协议',
  privacy: '隐私政策',
  theme_picker: '外观主题',
  ui_practice: 'UI 练眼',
};

export function HeaderBar({
  screen,
  workspaceMode,
  theme,
  onBack,
  onToggleDrawer,
  onSwitchWorkspace,
}: HeaderBarProps) {
  const metrics = useMemo(() => getCapsuleMetrics(), []);

  let leftContent: React.ReactNode = null;

  if (screen === 'home_tools' || screen === 'home_settings') {
    leftContent = (
      <View className='v18-brand-home'>
        {screen === 'home_tools' && (
          <View className='v18-brandmark'>
            <BrandMarkIcon theme={theme} size={50} />
          </View>
        )}
        <Text className='v18-brand-title'>
          {screen === 'home_tools' ? '万凡助手' : '设置'}
        </Text>
      </View>
    );
  } else if (
    screen === 'about' ||
    screen === 'terms' ||
    screen === 'privacy' ||
    screen === 'theme_picker' ||
    screen === 'ui_practice'
  ) {
    leftContent = (
      <View className='v18-bar-left'>
        <View className='v18-iconbtn' onClick={onBack}>
          <VectorIcon name='back' theme={theme} size={44} />
        </View>
        <Text className='v18-bar-title'>{SUBPAGE_TITLES[screen] || ''}</Text>
      </View>
    );
  } else if (screen === 'capture_settings') {
    leftContent = (
      <View className='v18-bar-left'>
        <View className='v18-iconbtn' onClick={onBack}>
          <VectorIcon name='back' theme={theme} size={44} />
        </View>
      </View>
    );
  } else if (screen === 'scan' || screen === 'agents') {
    leftContent = (
      <View className='v18-bar-left'>
        <View className='v18-iconbtn' onClick={onBack}>
          <VectorIcon name='back' theme={theme} size={44} />
        </View>
        <Text className='v18-bar-title'>Aeye</Text>
      </View>
    );
  } else {
    leftContent = (
      <View className='v18-bar-left'>
        <View className='v18-iconbtn' onClick={onToggleDrawer}>
          <VectorIcon name='menu' theme={theme} size={44} />
        </View>
        {screen === 'files' ? (
          <Text className='v18-bar-title'>文件</Text>
        ) : (
          <View className='v18-work-switch'>
            <View
              className={`v18-switch-item ${workspaceMode === 'capture' ? 'on' : ''}`}
              onClick={() => onSwitchWorkspace('capture')}
            >
              <Text>拍摄</Text>
            </View>
            <View
              className={`v18-switch-item ${workspaceMode === 'chat' ? 'on' : ''}`}
              onClick={() => onSwitchWorkspace('chat')}
            >
              <Text>对话</Text>
            </View>
          </View>
        )}
      </View>
    );
  }

  return (
    <View
      className='v18-topwrap'
      style={{ paddingTop: `${metrics.statusBarHeight}px` }}
    >
      <View
        className='v18-bar'
        style={{
          height: `${metrics.navBarHeight}px`,
          paddingRight: `${metrics.capsuleReserveRight}px`,
        }}
      >
        {leftContent}
      </View>
    </View>
  );
}
