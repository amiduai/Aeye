import { Text, View } from '@tarojs/components';
import type { MiniThemeSpec } from '../../services/theme';
import { VectorIcon } from '../VectorIcon';

interface BottomTabsProps {
  mode: 'workspace' | 'home';
  activeIndex: 0 | 1;
  theme: MiniThemeSpec;
  onSelect: (idx: 0 | 1) => void;
}

export function BottomTabs({ mode, activeIndex, theme, onSelect }: BottomTabsProps) {
  const items =
    mode === 'home'
      ? [
          { icon: 'grid' as const, label: '工具' },
          { icon: 'gear' as const, label: '设置' },
        ]
      : [
          { icon: 'camera' as const, label: '工作台' },
          { icon: 'folder' as const, label: '文件' },
        ];

  return (
    <View className='v18-tabs-wrap'>
      <View className='v18-tabs'>
        {items.map((item, idx) => {
          const selected = activeIndex === idx;
          const color = selected ? theme.tabAccent : theme.muted;
          const fillColor = theme.id === 'B' && selected ? theme.accent : undefined;
          return (
            <View
              key={item.label}
              className={`v18-tab-btn ${selected ? 'selected' : ''}`}
              onClick={() => onSelect(idx as 0 | 1)}
            >
              <VectorIcon
                name={item.icon}
                theme={theme}
                color={color}
                fillColor={fillColor}
                size={46}
              />
              <Text className='v18-tab-label' style={{ color }}>
                {item.label}
              </Text>
            </View>
          );
        })}
      </View>
      <View className='v18-safe-bottom' />
    </View>
  );
}
