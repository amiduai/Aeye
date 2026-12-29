import { useMemo, type ReactNode } from 'react';
import Taro from '@tarojs/taro';
import { Text, View } from '@tarojs/components';
import './BrandHeader.scss';

interface BrandHeaderProps {
  showLogoMark?: boolean;
  title?: string;
  rightSlot?: ReactNode;
}

interface NavMetrics {
  statusBarHeight: number;
  navBarHeight: number;
  capsuleReserveRight: number;
}

function getNavMetrics(): NavMetrics {
  if (process.env.TARO_ENV === 'h5') {
    return { statusBarHeight: 0, navBarHeight: 48, capsuleReserveRight: 20 };
  }

  try {
    const win =
      typeof Taro.getWindowInfo === 'function'
        ? Taro.getWindowInfo()
        : Taro.getSystemInfoSync();
    const statusBarHeight = win.statusBarHeight || 44;
    const windowWidth = win.windowWidth || 390;

    if (typeof Taro.getMenuButtonBoundingClientRect === 'function') {
      const rect = Taro.getMenuButtonBoundingClientRect();
      if (rect && rect.height > 0) {
        const gap = Math.max(4, rect.top - statusBarHeight);
        const navBarHeight = rect.height + gap * 2;
        const capsuleReserveRight = Math.max(20, windowWidth - rect.left + 12);
        return { statusBarHeight, navBarHeight, capsuleReserveRight };
      }
    }
    return { statusBarHeight, navBarHeight: 48, capsuleReserveRight: 96 };
  } catch {
    return { statusBarHeight: 44, navBarHeight: 48, capsuleReserveRight: 96 };
  }
}

export function BrandHeader({
  showLogoMark = false,
  title = 'Aeye',
  rightSlot,
}: BrandHeaderProps) {
  const metrics = useMemo(() => getNavMetrics(), []);

  return (
    <View
      className='brand-header'
      style={{
        paddingTop: `${metrics.statusBarHeight}px`,
      }}
    >
      <View
        className='brand-header-inner'
        style={{
          height: `${metrics.navBarHeight}px`,
          paddingRight: rightSlot ? `${metrics.capsuleReserveRight}px` : '20px',
        }}
      >
        <View className='brand-header-left'>
          {showLogoMark && <View className='brand-logo-mark' />}
          <Text className={`brand-header-title ${showLogoMark ? 'brand-header-title--lg' : ''}`}>
            {title}
          </Text>
        </View>
        {rightSlot && <View className='brand-header-right'>{rightSlot}</View>}
      </View>
    </View>
  );
}
