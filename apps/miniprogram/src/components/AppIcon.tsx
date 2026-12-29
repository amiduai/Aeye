import { Image } from '@tarojs/components';
import { rpx } from '../services/rpx';
import settingsWhite from '../assets/icons/settings-white.png';
import slidersDark from '../assets/icons/sliders-dark.png';
import imagesLight from '../assets/icons/images-light.png';
import zapGreen from '../assets/icons/zap-green.png';
import zapLight from '../assets/icons/zap-light.png';
import zapOffLight from '../assets/icons/zap-off-light.png';
import chevronDownMuted from '../assets/icons/chevron-down-muted.png';
import chevronRightMuted from '../assets/icons/chevron-right-muted.png';
import chevronRightAccent from '../assets/icons/chevron-right-accent.png';
import checkWhite from '../assets/icons/check-white.png';
import checkGreen from '../assets/icons/check-green.png';
import circleCheckGreen from '../assets/icons/circle-check-green.png';
import circleCheckSuccess from '../assets/icons/circle-check-success.png';
import loaderSuccess from '../assets/icons/loader-success.png';
import folderMuted from '../assets/icons/folder-muted.png';
import botAccent from '../assets/icons/bot-accent.png';
import botLight from '../assets/icons/bot-light.png';
import sparklesAccent from '../assets/icons/sparkles-accent.png';
import sparklesLight from '../assets/icons/sparkles-light.png';
import briefcaseAccent from '../assets/icons/briefcase-accent.png';
import briefcaseLight from '../assets/icons/briefcase-light.png';
import videoWhite from '../assets/icons/video-white.png';
import micGreen from '../assets/icons/mic-green.png';
import infinityGreen from '../assets/icons/infinity-green.png';
import cameraWhite from '../assets/icons/camera-white.png';
import scanWhite from '../assets/icons/scan-white.png';
import uploadWhite from '../assets/icons/upload-white.png';
import laptopAccent from '../assets/icons/laptop-accent.png';
import xMuted from '../assets/icons/x-muted.png';
import refreshLight from '../assets/icons/refresh-light.png';
import clipboardMuted from '../assets/icons/clipboard-muted.png';

export const ICON_MAP = {
  'settings-white': settingsWhite,
  'sliders-dark': slidersDark,
  'images-light': imagesLight,
  'zap-green': zapGreen,
  'zap-light': zapLight,
  'zap-off-light': zapOffLight,
  'chevron-down-muted': chevronDownMuted,
  'chevron-right-muted': chevronRightMuted,
  'chevron-right-accent': chevronRightAccent,
  'check-white': checkWhite,
  'check-green': checkGreen,
  'circle-check-green': circleCheckGreen,
  'circle-check-success': circleCheckSuccess,
  'loader-success': loaderSuccess,
  'folder-muted': folderMuted,
  'bot-accent': botAccent,
  'bot-light': botLight,
  'sparkles-accent': sparklesAccent,
  'sparkles-light': sparklesLight,
  'briefcase-accent': briefcaseAccent,
  'briefcase-light': briefcaseLight,
  'video-white': videoWhite,
  'mic-green': micGreen,
  'infinity-green': infinityGreen,
  'camera-white': cameraWhite,
  'scan-white': scanWhite,
  'upload-white': uploadWhite,
  'laptop-accent': laptopAccent,
  'x-muted': xMuted,
  'refresh-light': refreshLight,
  'clipboard-muted': clipboardMuted,
} as const;

export type AppIconName = keyof typeof ICON_MAP;

interface AppIconProps {
  name: AppIconName;
  size?: number; // rpx
  className?: string;
}

export function AppIcon({ name, size = 36, className = '' }: AppIconProps) {
  return (
    <Image
      className={className}
      src={ICON_MAP[name]}
      mode='aspectFit'
      style={{ width: rpx(size), height: rpx(size), display: 'block', flexShrink: 0 }}
    />
  );
}
