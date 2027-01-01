# AutoScan Pro — Android Build & Deployment Guide

AutoScan Pro includes a complete **Capacitor Android** project (`android/`) alongside its installable Android PWA support.

## Architecture on Android

- **Native Local Wi-Fi OBD-II Socket (`ElmTcpBridgePlugin.java`)**: When compiled as an Android APK, `ELM327Client` automatically detects the Capacitor Android runtime and opens a persistent raw `java.net.Socket` TCP connection directly to your ELM327 Wi-Fi adapter (default `192.168.0.10:35000`). The plugin explicitly binds sockets to the active Wi-Fi `Network` so Android 9+ routes traffic to offline `WiFi_OBDII` adapters instead of cellular data, reuses the socket for fast polling, and automatically retries once on dropped connections.
- **Hardware & System Permissions (`AndroidManifest.xml`)**: Preconfigured with Android 12+ Bluetooth LE permissions (`BLUETOOTH_SCAN` with `neverForLocation`, `BLUETOOTH_CONNECT`), legacy Bluetooth/location permissions for Android 11 and below, `VIBRATE`, `WAKE_LOCK`, and optional `bluetooth_le` / `usb.host` / `wifi` feature declarations.
- **Cloud AI Backend Configuration**: AI repair synthesis (`/api/ai/diagnose`, `/api/ai/chat`) resolves against the configurable **Cloud AI Backend URL** in the **Connect** tab (or `VITE_API_BASE_URL` at build time), with built-in offline SAE diagnostic fallbacks if internet is unavailable.
- **Network Security & Dark Cockpit Chrome**: `network_security_config.xml` allows local-subnet cleartext traffic to ELM327 adapters, and `MainActivity.java` locks light status/navigation icons over the `#080d16` cockpit theme (target SDK 36, min SDK 24).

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
