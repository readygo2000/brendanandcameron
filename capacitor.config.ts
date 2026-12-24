import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: process.env.COTTAGE_APP_ID || 'org.example.cottage',
  appName: process.env.COTTAGE_APP_NAME || 'Cottage Control',
  webDir: 'dist',

};

export default config;
