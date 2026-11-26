export default defineAppConfig({
  pages: [
    'pages/index/index',
    'pages/inbox/index',
    'pages/connect/index',
    'pages/task/index',
  ],
  window: {
    backgroundTextStyle: 'light',
    navigationBarBackgroundColor: '#0f1115',
    navigationBarTitleText: 'Aeye',
    navigationBarTextStyle: 'white',
    backgroundColor: '#0f1115',
  },
  tabBar: {
    color: '#8b95a5',
    selectedColor: '#3b82f6',
    backgroundColor: '#14171f',
    borderStyle: 'black',
    list: [
      {
        pagePath: 'pages/index/index',
        text: '拍摄',
        iconPath: 'assets/tabs/camera.png',
        selectedIconPath: 'assets/tabs/camera-active.png',
      },
      {
        pagePath: 'pages/inbox/index',
        text: '外挂目录',
        iconPath: 'assets/tabs/folder.png',
        selectedIconPath: 'assets/tabs/folder-active.png',
      },
      {
        pagePath: 'pages/connect/index',
        text: '设备',
        iconPath: 'assets/tabs/link.png',
        selectedIconPath: 'assets/tabs/link-active.png',
      },
    ],
  },
});
