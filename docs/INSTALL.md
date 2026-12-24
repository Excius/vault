# Installation & Build Guide

## Prerequisites

- **Node.js** 20+ (verified on Node v22.23.4)
- **npm** 10+
- **Android Build Environment** (not pre-installed in this workspace):
  - Android Studio / Android SDK (`ANDROID_HOME` set) + JDK 17/21 for local native builds, **OR**
  - Expo EAS Build (`npx eas-cli@latest`) for cloud APK / AAB builds.
- Minimum Android compatibility: **Android 7.0 (API 24+)** (standard for Expo SDK 58).

## Local Development & Verification

```bash
# Install dependencies (already installed in this repo)
npm install

# Run TypeScript strict check
npm run typecheck

# Run financial calculation engine unit tests
npm test

# Start Metro bundler
npx expo start
```

## Building APK / AAB (with Native Android Modules)

Because Vault uses `expo-sqlite`, `expo-secure-store`, `expo-local-authentication`, and `expo-notifications`, use a development or release build rather than Expo Go for full native testing.

### Option A: EAS Cloud Build (Recommended without local Android SDK)

```bash
npx eas-cli@latest login
npx eas-cli@latest build --platform android --profile preview   # Universal APK
npx eas-cli@latest build --platform android --profile production # Android App Bundle (AAB)
```

### Option B: Local Gradle Build

```bash
npx expo prebuild --platform android
cd android
./gradlew assembleRelease   # APK
./gradlew bundleRelease     # AAB
```
