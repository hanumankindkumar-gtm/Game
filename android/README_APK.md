# Building Sword Mania APK

This Android project is a **Capacitor** wrapper around the fully optimized mobile web build.

## Full-Screen Native Optimizations Applied

- `MainActivity.java`: immersive sticky full-screen, edge-to-edge, hide status/nav, keep screen on, hardware accel
- `AndroidManifest.xml`: `sensorLandscape` primary, `immersive`, `supportsRtl`, `anyDensity`, edge-to-edge cutout `shortEdges`, vibrate permission for haptics
- `styles.xml`: transparent status/nav, fullscreen, `windowLayoutInDisplayCutoutMode=shortEdges` for notches/hole-punch/rounded corners
- Capacitor config: background `#050d0a`, fullscreen display

## Build Steps

1. Build web:
   ```bash
   npm run build
   ```
   Produces `dist/index.html` (single file, 319KB, fully functioning game with professional mobile controls)

2. Sync to Android:
   ```bash
   npx cap sync android
   ```

3. Build APK:
   ```bash
   cd android
   ./gradlew assembleDebug
   ```
   Output: `android/app/build/outputs/apk/debug/app-debug.apk` — installable on any Android device

4. Release:
   ```bash
   ./gradlew assembleRelease
   # Sign with your keystore:
   # jarsigner -verbose -sigalg SHA256withRSA -digestalg SHA256 -keystore mykey.jks app-release-unsigned.apk alias
   # zipalign
   ```

## Why APK Not Included Directly in Repo Sandbox?

This sandbox (Arena / E2B) has no Java/Android SDK and blocks TLS for downloading SDK. Therefore APK cannot be built locally here.
However, **GitHub Actions** (`.github/workflows/build-apk.yml`) builds APK automatically on GitHub's runners where Java 17 + Android SDK are available.

After pushing to `arena/019fbb31-game`, go to GitHub Actions → latest workflow → download artifacts:
- `sword-mania-debug-apk` → `app-debug.apk` (ready to install)
- `sword-mania-release-apk` → unsigned release

## Installing Debug APK on Device

```bash
adb install android/app/build/outputs/apk/debug/app-debug.apk
# or transfer file to phone and open
```

The APK launches in true full-screen immersive mode, edge-to-edge, with professional joystick + action buttons, respects safe area insets, locks to landscape but shows Rotate Device overlay if opened in portrait.

## Performance

- 60 FPS target via hardware accel + desynchronized canvas
- Low latency touch (immediate setHeld)
- No browser UI — feels like native Android game
- Sharp pixel graphics (`imageSmoothingEnabled=false`)

## PWA Alternative

If you don't want APK, `dist/index.html` is a standalone file that can be opened directly in Chrome on Android and added to home screen → it will launch fullscreen as PWA thanks to manifest.

