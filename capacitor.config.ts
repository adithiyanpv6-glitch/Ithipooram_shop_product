import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.ithipooram.pos',
  appName: 'IthiPooram Admin POS',
  webDir: 'out',
  server: {
    androidScheme: 'http',
    cleartext: true,
  },
};

export default config;
