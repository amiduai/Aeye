import Taro from '@tarojs/taro';
import { Text, View } from '@tarojs/components';
import { MINI_THEMES, type MiniThemeSpec } from '../../services/theme';
import { BrandMarkIcon, HomeToolGlyph, VectorIcon } from '../VectorIcon';
import { BottomTabs } from './BottomTabs';
import type { V18Screen } from './HeaderBar';

interface HomeViewsProps {
  screen: 'home_tools' | 'home_settings' | 'about' | 'terms' | 'privacy' | 'theme_picker';
  theme: MiniThemeSpec;
  onNavigate: (next: V18Screen) => void;
  onEnterAeye: () => void;
  onEnterUiPractice: () => void;
  onSelectTheme: (index: number) => void;
}

const HOME_TOOLS = [
  { key: 'aeye', name: 'Aeye', glyphIndex: 0 as const },
  { key: 'ui_practice', name: 'UI 练眼', glyphIndex: 2 as const },
] as const;

export function HomeViews({
  screen,
  theme,
  onNavigate,
  onEnterAeye,
  onEnterUiPractice,
  onSelectTheme,
}: HomeViewsProps) {
  if (screen === 'home_tools') {
    return (
      <>
        <View className='v18-tools-grid'>
          {HOME_TOOLS.map((tool) => (
            <View
              key={tool.key}
              className='v18-tool-item'
              onClick={() => {
                if (tool.key === 'aeye') {
                  onEnterAeye();
                } else {
                  onEnterUiPractice();
                }
              }}
            >
              <View className={`v18-tile v18-tile--${tool.glyphIndex}`}>
                <HomeToolGlyph theme={theme} index={tool.glyphIndex} size={88} />
              </View>
              <Text className='v18-tool-name'>{tool.name}</Text>
            </View>
          ))}
        </View>
        <BottomTabs
          mode='home'
          activeIndex={0}
          theme={theme}
          onSelect={(i) => onNavigate(i === 0 ? 'home_tools' : 'home_settings')}
        />
      </>
    );
  }

  if (screen === 'home_settings') {
    return (
      <>
        <View className='v18-home-settings'>
          <View className='v18-entry' onClick={() => onNavigate('theme_picker')}>
            <Text className='v18-entry-grow'>外观主题</Text>
            <Text className='v18-entry-value'>{theme.name}</Text>
            <VectorIcon name='arrow' theme={theme} color={theme.muted} size={34} />
          </View>
          <View
            className='v18-entry'
            onClick={() => {
              void Taro.showModal({
                title: '联系开发者',
                content: '开发者微信号：zcwilldoit\n如有使用问题或功能建议，欢迎添加微信联系。',
                confirmText: '复制微信号',
                cancelText: '关闭',
                success: (res) => {
                  if (res.confirm) {
                    void Taro.setClipboardData({
                      data: 'zcwilldoit',
                      success: () => {
                        void Taro.showToast({ title: '已复制微信号', icon: 'success' });
                      },
                    });
                  }
                },
              });
            }}
          >
            <Text className='v18-entry-grow'>联系开发者</Text>
            <Text className='v18-entry-value'>zcwilldoit</Text>
            <VectorIcon name='arrow' theme={theme} color={theme.muted} size={34} />
          </View>
          <View className='v18-entry' onClick={() => onNavigate('about')}>
            <Text className='v18-entry-grow'>关于</Text>
            <VectorIcon name='arrow' theme={theme} color={theme.muted} size={34} />
          </View>
        </View>
        <BottomTabs
          mode='home'
          activeIndex={1}
          theme={theme}
          onSelect={(i) => onNavigate(i === 0 ? 'home_tools' : 'home_settings')}
        />
      </>
    );
  }

  if (screen === 'theme_picker') {
    return (
      <>
        <View className='v18-theme-page'>
          {MINI_THEMES.map((t) => {
            const active = t.index === theme.index;
            return (
              <View
                key={t.id}
                className='v18-theme-option'
                onClick={() => onSelectTheme(t.index)}
              >
                <View
                  className={`v18-theme-swatch sw${t.index}`}
                  style={{ backgroundColor: t.bg }}
                >
                  <View
                    className='v18-swatch-bar'
                    style={{ backgroundColor: t.isDark ? '#eef1ef' : '#17191b' }}
                  />
                  <View
                    className='v18-swatch-bar'
                    style={{ backgroundColor: t.accent }}
                  />
                </View>
                <Text className='v18-entry-grow'>{t.name}</Text>
                {active && (
                  <VectorIcon
                    name='check'
                    theme={theme}
                    color={theme.id === 'C' ? theme.accent : theme.fg}
                    size={42}
                  />
                )}
              </View>
            );
          })}
        </View>
        <View className='v18-safe-bottom' />
      </>
    );
  }

  if (screen === 'about') {
    return (
      <>
        <View className='v18-about-page'>
          <View className='v18-about-identity'>
            <View className='v18-about-mark'>
              <BrandMarkIcon theme={theme} size={128} />
            </View>
            <Text className='v18-about-name'>万凡助手</Text>
            <Text className='v18-about-ver'>V1.0.0</Text>
          </View>
          <View className='v18-entry' onClick={() => onNavigate('terms')}>
            <Text className='v18-entry-grow'>用户协议</Text>
            <VectorIcon name='arrow' theme={theme} color={theme.muted} size={34} />
          </View>
          <View className='v18-entry' onClick={() => onNavigate('privacy')}>
            <Text className='v18-entry-grow'>隐私政策</Text>
            <VectorIcon name='arrow' theme={theme} color={theme.muted} size={34} />
          </View>
        </View>
        <View className='v18-safe-bottom' />
      </>
    );
  }

  return (
    <>
      <View className='v18-about-page'>
        <Text className='v18-legal-placeholder'>
          {screen === 'terms'
            ? '万凡助手仅在用户本地局域网内传输图片与文件至用户已授权的桌面端，不上传云端存储。'
            : '您的照片、视频与对话指令仅在本地设备与同一 Wi-Fi 下的个人电脑之间点对点传输，我们不会收集或保存您的个人文件内容。'}
        </Text>
      </View>
      <View className='v18-safe-bottom' />
    </>
  );
}
