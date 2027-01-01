import type { CapacitorConfig } from '@capacitor/cli';

/** The iPhone and Android apps: the same screens as the website, kept on the phone (npm run build:app). */
const config: CapacitorConfig = {
  appId: 'com.nutivili.app',
  appName: 'Nutivili',
  webDir: 'dist-app',
  backgroundColor: '#F6F8F7',
  android: { path: 'phone/android', allowMixedContent: false },
  ios: { path: 'phone/ios', contentInset: 'never' },
  plugins: {
    SplashScreen: { launchAutoHide: false, backgroundColor: '#F6F8F7', showSpinner: false },
    LocalNotifications: { smallIcon: 'ic_notification', iconColor: '#0B6B4B' },
  },
};
export default config;
