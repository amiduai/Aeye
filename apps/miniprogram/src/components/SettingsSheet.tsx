import { Text, View } from '@tarojs/components';
import type { CaptureMode } from '@aeye/protocol';
import { AppIcon } from './AppIcon';
import './SettingsSheet.scss';

export interface CaptureModeOption {
  value: CaptureMode;
  title: string;
  shortLabel: string;
  desc: string;
}

export const CAPTURE_MODE_OPTIONS: CaptureModeOption[] = [
  {
    value: 'save_only',
    title: '仅保存到外挂目录',
    shortLabel: '仅保存目录',
    desc: '只上传到电脑，不触发 Agent',
  },
  {
    value: 'inject_input',
    title: '注入 Agent 输入框',
    shortLabel: '注入输入框',
    desc: '图片进入输入框，等待你输入指令并发送',
  },
  {
    value: 'auto_send',
    title: '直接发送并执行',
    shortLabel: '直接发送执行',
    desc: '使用默认指令自动处理',
  },
];

export function getCaptureModeOption(mode: CaptureMode): CaptureModeOption {
  return (
    CAPTURE_MODE_OPTIONS.find((item) => item.value === mode) || CAPTURE_MODE_OPTIONS[1]
  );
}

interface SettingsSheetProps {
  visible: boolean;
  mode: CaptureMode;
  copyToClipboard: boolean;
  inboxDir?: string;
  onSelectMode: (mode: CaptureMode) => void;
  onToggleCopyToClipboard: () => void;
  onClose: () => void;
}

export function SettingsSheet({
  visible,
  mode,
  copyToClipboard,
  inboxDir,
  onSelectMode,
  onToggleCopyToClipboard,
  onClose,
}: SettingsSheetProps) {
  if (!visible) return null;

  const activeOpt = getCaptureModeOption(mode);

  return (
    <View className='settings-overlay' onClick={onClose}>
      <View
        className='settings-sheet'
        onClick={(e) => {
          e.stopPropagation();
        }}
      >
        <View className='sheet-handle-wrap' onClick={onClose}>
          <View className='sheet-handle' />
        </View>

        <View className='sheet-head'>
          <View className='sheet-icon-tile'>
            <AppIcon name='sliders-dark' size={40} />
          </View>
          <View className='sheet-head-text'>
            <Text className='sheet-title'>拍摄设置</Text>
            <Text className='sheet-sub'>设置拍摄后的处理方式</Text>
          </View>
        </View>

        <Text className='sheet-section-label'>拍摄后的行为</Text>

        <View className='sheet-options'>
          {CAPTURE_MODE_OPTIONS.map((opt) => {
            const active = opt.value === mode;
            return (
              <View
                key={opt.value}
                className={`sheet-option-card ${active ? 'sheet-option-card--active' : ''}`}
                onClick={() => onSelectMode(opt.value)}
              >
                <View className={`sheet-radio ${active ? 'sheet-radio--on' : ''}`}>
                  {active && <View className='sheet-radio-dot' />}
                </View>
                <View className='sheet-option-texts'>
                  <Text className='sheet-option-title'>{opt.title}</Text>
                  <Text className='sheet-option-desc'>{opt.desc}</Text>
                </View>
              </View>
            );
          })}
        </View>

        <View className='sheet-divider' />

        <View className='sheet-dir-row'>
          <AppIcon name='folder-muted' size={34} />
          <View className='sheet-dir-text'>
            <Text className='sheet-dir-label'>保存至电脑外挂目录</Text>
            <Text className='sheet-dir-path mono-font'>{inboxDir || '~/AeyeInbox'}</Text>
          </View>
          <AppIcon name='check-green' size={30} />
        </View>

        <View className='sheet-check-row' onClick={onToggleCopyToClipboard}>
          <AppIcon name='clipboard-muted' size={34} />
          <View className='sheet-dir-text'>
            <Text className='sheet-dir-label'>同时复制到剪切板</Text>
            <Text className='sheet-dir-sub'>上传后自动写入电脑剪切板，可直接粘贴</Text>
          </View>
          <View className={`sheet-checkbox ${copyToClipboard ? 'sheet-checkbox--on' : ''}`}>
            {copyToClipboard && <AppIcon name='check-white' size={24} />}
          </View>
        </View>

        <View className='sheet-current-choice' onClick={onClose}>
          <AppIcon name='circle-check-green' size={30} />
          <Text className='sheet-current-label'>
            当前选择：{activeOpt.title}
            {copyToClipboard ? ' · 同步剪切板' : ''}
          </Text>
        </View>
      </View>
    </View>
  );
}
