# SonicTube — Android APK Build Guide (`android-apk/`)

This folder is completely separate from the main React web app at the project root. Nothing Android-related is mixed into `src/`.

## Folder Contents

- `capacitor.config.ts` — Capacitor configuration (`appId: com.sonictube.musicplayer`, `appName: SonicTube`, `webDir: ../dist`, HTTPS scheme, and background/media permission notes).
- `package.json` — Isolated Capacitor dependencies (`@capacitor/core`, `@capacitor/cli`, `@capacitor/android`).
- `build-apk.bat` — One-click Windows script to build the web app, copy `dist/`, sync Capacitor Android, and assemble the debug APK.
- `github-action-build-apk.yml` — Ready-to-use GitHub Actions workflow to build the APK in the cloud without installing Android Studio locally.

## Final APK Output Path

Whether you build locally or via GitHub Actions, the compiled debug APK is saved at:

```text
android-apk/android/app/build/outputs/apk/debug/app-debug.apk
```

---

## Option 1: Build Automatically on GitHub Actions (No Android Studio Needed)

1. Push your project to a GitHub repository.
2. Move or copy `android-apk/github-action-build-apk.yml` into:
   ```text
   .github/workflows/build-apk.yml
   ```
3. Commit and push to `main` (or `master`). You can also trigger it manually from **Actions → Build SonicTube Android APK → Run workflow**.
4. Once the build finishes, open the workflow run and download the **`SonicTube-debug-apk`** artifact.
5. Unzip it to get `app-debug.apk` (built from `android-apk/android/app/build/outputs/apk/debug/app-debug.apk`) and install it on your Android phone.

---

## Option 2: Build Locally on Windows (`build-apk.bat`)

### Prerequisites
- **Node.js 20+**
- **JDK 17** (with `JAVA_HOME` set)
- **Android SDK** (via Android Studio or Android Command-Line Tools, with `ANDROID_HOME` set)

### Steps
1. Open the `android-apk/` folder in File Explorer or Command Prompt.
2. Double-click `build-apk.bat` (or run `build-apk.bat` in Command Prompt).
3. The script will automatically:
   - Run `npm run build` in the project root to generate `../dist`.
   - Copy the compiled `dist/` build into `android-apk/dist/`.
   - Install Capacitor packages inside `android-apk/`.
   - Run `npx cap add android` (first run only) and `npx cap sync android`.
   - Run `gradlew.bat assembleDebug` inside `android-apk/android/`.
4. Find your APK at:
   ```text
   android-apk/android/app/build/outputs/apk/debug/app-debug.apk
   ```

---

## Background & Media Permissions (`AndroidManifest.xml`)

When building locally, after `npx cap add android` generates `android-apk/android/app/src/main/AndroidManifest.xml`, add these permissions above `<application>` (the GitHub Actions workflow adds them automatically):

```xml
<uses-permission android:name="android.permission.WAKE_LOCK" />
<uses-permission android:name="android.permission.MODIFY_AUDIO_SETTINGS" />
<uses-permission android:name="android.permission.FOREGROUND_SERVICE" />
<uses-permission android:name="android.permission.FOREGROUND_SERVICE_MEDIA_PLAYBACK" />
<uses-permission android:name="android.permission.POST_NOTIFICATIONS" />
<uses-permission android:name="android.permission.READ_MEDIA_AUDIO" />
```

After installing the APK on your phone, you can also set **Battery → Unrestricted** for **SonicTube** in Android App Info for uninterrupted screen-off playback.
