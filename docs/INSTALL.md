# Installation & Build Guide

## Prerequisites

- Node.js `22.13+` (verified on `v22.23.4`)
- npm `10+`
- For Android device/APK builds: either **Expo EAS Build** (`npx eas-cli@latest`) or a local **Android SDK + JDK 17/21**.

## Local Development & Verification

```bash
npm install
npm run typecheck
npm test
npx expo start
```

## Android Builds

Because Vault uses native modules (`expo-sqlite`, `expo-secure-store`, `expo-local-authentication`, `expo-notifications`, `expo-haptics`), build a development client or release APK for complete native testing:

```bash
# Cloud APK via EAS
npx eas-cli@latest build --platform android --profile preview

# Cloud AAB for Play Store
npx eas-cli@latest build --platform android --profile production

# Local Gradle release (requires local Android SDK)
npx expo prebuild --platform android
cd android && ./gradlew assembleRelease
```
