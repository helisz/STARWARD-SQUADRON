import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.helisz.starwardsquadron',
  appName: 'Starward Squadron',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
  },
  android: {
    backgroundColor: '#040812',
    allowMixedContent: false,
  },
};

export default config;
