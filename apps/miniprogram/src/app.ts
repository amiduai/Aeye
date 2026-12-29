import type { PropsWithChildren } from 'react';
import { useLaunch } from '@tarojs/taro';
import './app.scss';

if (process.env.TARO_ENV === 'h5') {
  require('./h5.scss');
}

export default function App({ children }: PropsWithChildren) {
  useLaunch(() => {
    // Keep startup minimal; connection restoration happens per-page via local storage
  });

  return children;
}
