export default defineAppConfig({
  pages: [
    'pages/index/index',
    'pages/inbox/index',
    'pages/connect/index',
    'pages/task/index',
  ],
  window: {
    backgroundTextStyle: 'light',
    navigationBarBackgroundColor: '#0A0A0C',
    navigationBarTitleText: 'Aeye',
    navigationBarTextStyle: 'white',
    backgroundColor: '#0A0A0C',
  },
  tabBar: {
    color: '#9C9CA4',
    selectedColor: '#3BD471',
    backgroundColor: '#0A0A0C',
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
    ],
  },
});
