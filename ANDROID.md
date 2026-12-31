# AutoScan Pro — Android Build & Deployment Guide

AutoScan Pro includes a complete **Capacitor Android** project (`android/`) alongside its installable Android PWA support.

## Architecture on Android

- **Native Local Wi-Fi OBD-II Socket (`ElmTcpBridgePlugin.java`)**: When compiled as an Android APK, `ELM327Client` automatically detects the Capacitor Android runtime and opens raw `java.net.Socket` TCP connections directly from the Android device to your ELM327 Wi-Fi adapter (default `192.168.0.10:35000`). This works completely offline even when your phone's Wi-Fi is connected to an isolated car `WiFi_OBDII` hotspot without internet access.
- **Cloud AI Backend Configuration**: AI repair synthesis (`/api/ai/diagnose`, `/api/ai/chat`) resolves against the configurable **Cloud AI Backend URL** in the **Connect** tab (or `VITE_API_BASE_URL` at build time), with built-in offline SAE diagnostic fallbacks if internet is unavailable.
- **Network Security & Permissions**: `AndroidManifest.xml` and `network_security_config.xml` configure Wi-Fi/network permissions and allow cleartext local-subnet communication to ELM327 adapters.

## Option 1: Build Debug APK Locally (Android SDK + JDK 17+)

1. Install dependencies and sync web assets into the Android project:
   ```bash
   npm install
   npm run android:sync
   ```
2. Build the debug APK:
   ```bash
   cd android
   ./gradlew assembleDebug
   ```
   Output APK: `android/app/build/outputs/apk/debug/app-debug.apk`
3. Install onto a USB/ADB-connected Android phone:
   ```bash
   adb install -r android/app/build/outputs/apk/debug/app-debug.apk
   ```

## Option 2: Open in Android Studio

```bash
npm run android:sync
npm run android:open
```

From Android Studio, select your emulator or physical Android device and click **Run**, or use **Build → Generate Signed Bundle / APK** for Google Play release.

## Option 3: Instant Install via Android Chrome (WebAPK / PWA)

Open the hosted AutoScan Pro URL in Chrome on Android and tap **Install App** in the top navigation bar (or **Chrome menu → Install app**) to install immediately without sideloading an APK.
