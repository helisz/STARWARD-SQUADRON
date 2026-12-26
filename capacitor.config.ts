import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.helisz.starwardsquadron',
  appName: 'Starward Squadron',
  webDir: 'android-shell',
  server: {
    url: 'https://helisz.github.io/STARWARD-SQUADRON/',
    cleartext: false,
    androidScheme: 'https',
    allowNavigation: ['helisz.github.io'],
  },
  android: {
    backgroundColor: '#040812',
    allowMixedContent: false,
  },
};

export default config;
