import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.akprojects.swordmania',
  appName: 'Sword Mania',
  webDir: 'dist',
  // Full-screen native experience
  server: {
    androidScheme: 'https',
    iosScheme: 'https',
  },
  plugins: {
    // Hide status bar for immersive full-screen
    StatusBar: {
      overlaysWebView: true,
      style: 'DARK',
      backgroundColor: '#050d0a',
    },
    ScreenOrientation: {
      // Lock to landscape for primary gameplay orientation
      // But allow UI to request portrait rotate overlay
    },
  },
  android: {
    backgroundColor: '#050d0a',
    // Use edge-to-edge, handle safe areas, notches
    allowMixedContent: true,
    // True full-screen immersive
    // Keep splash minimal for fast start
  },
};

export default config;
