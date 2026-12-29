import { Text, View } from '@tarojs/components';
import type { CaptureMode } from '@aeye/protocol';
import type { MiniThemeSpec } from '../../services/theme';
import { rpx } from '../../services/rpx';
import { VectorIcon, type V18IconName } from '../VectorIcon';

const MODE_LIST: Array<{ value: CaptureMode; label: string; icon: V18IconName }> = [
  { value: 'save_only', label: '仅保存文件', icon: 'folder' },
  { value: 'inject_input', label: '注入 Agent 输入框', icon: 'inject' },
  { value: 'auto_send', label: '直接发送并执行', icon: 'send' },
];

interface CaptureSettingsViewProps {
  theme: MiniThemeSpec;
  mode: CaptureMode;
  copyToClipboard: boolean;
  waitAgentReply: boolean;
  onSelectMode: (mode: CaptureMode) => void;
  onToggleCopyToClipboard: () => void;
  onToggleWaitAgentReply: () => void;
}

export function CaptureSettingsView({
  theme,
  mode,
  copyToClipboard,
  waitAgentReply,
  onSelectMode,
  onToggleCopyToClipboard,
  onToggleWaitAgentReply,
}: CaptureSettingsViewProps) {
  return (
    <>
      <View className='v18-capture-settings'>
        <Text className='v18-cs-title'>拍摄设置</Text>
        <Text className='v18-cs-subtitle'>拍摄后</Text>

        <View className='v18-cs-group'>
          {MODE_LIST.map((item) => {
            const chosen = mode === item.value;
            const color =
              chosen && (theme.id === 'C' || theme.id === 'D')
                ? theme.accent
                : theme.fg;
            return (
              <View
                key={item.value}
                className={`v18-setting-choice ${chosen ? 'chosen' : ''}`}
                onClick={() => onSelectMode(item.value)}
              >
                <VectorIcon name={item.icon} theme={theme} color={color} size={46} />
                <Text className='v18-setting-choice-label' style={{ color }}>
                  {item.label}
                </Text>
                {chosen && (
                  <VectorIcon name='check' theme={theme} color={color} size={42} />
                )}
              </View>
            );
          })}
        </View>

        <Text className='v18-cs-subtitle' style={{ marginTop: rpx(48) }}>
          附加选项
        </Text>

        <View className='v18-setting-choice' onClick={onToggleCopyToClipboard}>
          <VectorIcon name='copy' theme={theme} size={44} />
          <Text className='v18-setting-choice-label'>同时复制到剪切板</Text>
          {copyToClipboard && (
            <VectorIcon
              name='check'
              theme={theme}
              color={theme.id === 'C' || theme.id === 'D' ? theme.accent : theme.fg}
              size={42}
            />
          )}
        </View>

        <View className='v18-setting-choice' onClick={onToggleWaitAgentReply}>
          <VectorIcon name='arrow' theme={theme} size={44} />
          <Text className='v18-setting-choice-label'>手机端同步等待回复</Text>
          {waitAgentReply && (
            <VectorIcon
              name='check'
              theme={theme}
              color={theme.id === 'C' || theme.id === 'D' ? theme.accent : theme.fg}
              size={42}
            />
          )}
        </View>
      </View>
      <View className='v18-safe-bottom' />
    </>
  );
}
