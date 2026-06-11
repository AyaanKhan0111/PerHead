import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.perhead.app',
  appName: 'PerHead',
  webDir: 'dist',
  plugins: {
    GoogleAuth: {
      providers: ['google'],
      clientId: '276660724881-8h4fjrcc2h2mjpmdu30l072fr5igb8au.apps.googleusercontent.com',
      serverClientId: '276660724881-8h4fjrcc2h2mjpmdu30l072fr5igb8au.apps.googleusercontent.com',
      scopes: ['profile', 'email'],
      forceCodeForRefreshToken: true
    }
  }
};

export default config;
