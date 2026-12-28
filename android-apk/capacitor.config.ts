import type { CapacitorConfig } from '@capacitor/cli';

/**
 * SonicTube — Standalone Capacitor Android Configuration
 *
 * Loads the compiled web app build from the root project (`../dist`).
 * Keeping this file inside `android-apk/` keeps the main React web app
 * completely separate from Android build tooling.
 *
 * ---------------------------------------------------------------------------
 * Background & Media Permissions Notes (AndroidManifest.xml)
 * ---------------------------------------------------------------------------
 * After running `npx cap add android`, add the following permissions inside
 * `android-apk/android/app/src/main/AndroidManifest.xml` (above <application>):
 *
 *   <uses-permission android:name="android.permission.INTERNET" />
 *   <uses-permission android:name="android.permission.ACCESS_NETWORK_STATE" />
 *   <uses-permission android:name="android.permission.WAKE_LOCK" />
 *   <uses-permission android:name="android.permission.MODIFY_AUDIO_SETTINGS" />
 *   <uses-permission android:name="android.permission.FOREGROUND_SERVICE" />
 *   <uses-permission android:name="android.permission.FOREGROUND_SERVICE_MEDIA_PLAYBACK" />
 *   <uses-permission android:name="android.permission.POST_NOTIFICATIONS" />
 *   <!-- Optional: for picking local audio files on older Android versions -->
 *   <uses-permission
 *     android:name="android.permission.READ_EXTERNAL_STORAGE"
 *     android:maxSdkVersion="32" />
 *   <uses-permission android:name="android.permission.READ_MEDIA_AUDIO" />
 *
 * Recommended <application> / <activity> flags for uninterrupted audio:
 *   - Keep `android:usesCleartextTraffic="false"` (all streams use HTTPS).
 *   - Ensure MainActivity has `android:launchMode="singleTask"` and
 *     `android:configChanges="orientation|keyboardHidden|keyboard|screenSize|locale|smallestScreenSize|screenLayout|uiMode"`.
 *   - For full screen-off background playback with WebView/HTML5 audio, pair
 *     with a foreground media service or a Capacitor media-session plugin and
 *     let users exempt SonicTube from Android battery optimization.
 *
 * Note: To keep `window.location.origin` compatible with privacy-enhanced
 * YouTube embeds (`youtube-nocookie.com`) and Media Session controls,
 * `server.androidScheme` is set to `https`.
 */
const config: CapacitorConfig = {
  appId: 'com.sonictube.musicplayer',
  appName: 'SonicTube',
  webDir: '../dist',
  backgroundColor: '#0c0d10',
  server: {
    androidScheme: 'https',
    cleartext: false,
    allowNavigation: [
      'www.youtube-nocookie.com',
      'youtube-nocookie.com',
      'www.youtube.com',
      'youtube.com',
      'script.google.com',
      'script.googleusercontent.com',
    ],
  },
  android: {
    allowMixedContent: false,
    captureInput: true,
    webContentsDebuggingEnabled: false,
    backgroundColor: '#0c0d10',
  },
};

export default config;
