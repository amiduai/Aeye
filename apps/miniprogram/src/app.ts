import type { PropsWithChildren } from 'react';
import { useLaunch } from '@tarojs/taro';
import './app.scss';

export default function App({ children }: PropsWithChildren) {
  useLaunch(() => {
    // Keep startup minimal; connection restoration happens per-page via local storage
  });

  return children;
}
