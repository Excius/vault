import { PlusJakartaSans_400Regular } from '@expo-google-fonts/plus-jakarta-sans/400Regular';
import { PlusJakartaSans_500Medium } from '@expo-google-fonts/plus-jakarta-sans/500Medium';
import { PlusJakartaSans_600SemiBold } from '@expo-google-fonts/plus-jakarta-sans/600SemiBold';
import { PlusJakartaSans_700Bold } from '@expo-google-fonts/plus-jakarta-sans/700Bold';
import { PlusJakartaSans_800ExtraBold } from '@expo-google-fonts/plus-jakarta-sans/800ExtraBold';
import { useFonts } from 'expo-font';
import { Stack, usePathname } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect, useState } from 'react';
import { AppState, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { DialogHost } from '../design/components/ConfirmDialog';
import { LockScreen } from '../design/components/LockScreen';
import { VaultSplash } from '../design/components/VaultSplash';
import { ThemeProvider, useTheme } from '../design/theme';
import { FONT, SPACE, TYPE } from '../design/tokens';
import { SETTING_KEYS } from '../domain/constants';
import { useVaultStore } from '../state/useVaultStore';

const DARK_HERO_PATHS = new Set(['/', '/pools', '/insights', '/bills']);

function AppShell() {
  const { colors, isDark } = useTheme();
  const pathname = usePathname();
  const [fontsLoaded, fontError] = useFonts({
    PlusJakartaSans_400Regular,
    PlusJakartaSans_500Medium,
    PlusJakartaSans_600SemiBold,
    PlusJakartaSans_700Bold,
    PlusJakartaSans_800ExtraBold,
  });
  const [splashDone, setSplashDone] = useState(false);
  const hydrated = useVaultStore((s) => s.hydrated);
  const error = useVaultStore((s) => s.error);
  const isLocked = useVaultStore((s) => s.isLocked);
  const data = useVaultStore((s) => s.data);
  const hydrate = useVaultStore((s) => s.hydrate);
  const unlock = useVaultStore((s) => s.unlock);
  const markBackgrounded = useVaultStore((s) => s.markBackgrounded);
  const handleForegrounded = useVaultStore((s) => s.handleForegrounded);

  useEffect(() => {
    void hydrate();
  }, [hydrate]);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'background' || nextState === 'inactive') {
        markBackgrounded();
      } else if (nextState === 'active') {
        handleForegrounded();
      }
    });
    return () => sub.remove();
  }, [markBackgrounded, handleForegrounded]);

  const appReady = hydrated && (fontsLoaded || Boolean(fontError));
  const hasDarkHero =
    !splashDone || (appReady && !isLocked && DARK_HERO_PATHS.has(pathname));
  const statusBarStyle = hasDarkHero || isDark ? 'light' : 'dark';

  if (error) {
    return (
      <View style={[styles.center, { backgroundColor: colors.bg, padding: SPACE.xxl }]}>
        <StatusBar style={isDark ? 'light' : 'dark'} />
        <Text style={[TYPE.titleMedium, { color: colors.expense }]}>Database Error</Text>
        <Text
          style={[
            TYPE.body,
            { color: colors.textSecondary, textAlign: 'center', marginTop: SPACE.sm },
          ]}
        >
          {error}
        </Text>
      </View>
    );
  }

  const biometricsEnabled = data.settings[SETTING_KEYS.BIOMETRICS_ENABLED] === 'true';

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <StatusBar style={statusBarStyle} />
      {!appReady ? null : isLocked ? (
        <LockScreen biometricsEnabled={biometricsEnabled} onUnlocked={unlock} />
      ) : (
        <Stack
          screenOptions={{
            headerStyle: { backgroundColor: colors.bg },
            headerTintColor: colors.textPrimary,
            headerShadowVisible: false,
            headerTitleStyle: { fontFamily: FONT.bold, fontSize: 17 },
            contentStyle: { backgroundColor: colors.bg },
            animation: 'ios_from_right',
            animationDuration: 340,
          }}
        >
          <Stack.Screen name="(tabs)" options={{ headerShown: false, animation: 'fade' }} />
          <Stack.Screen name="flow/entry" options={{ title: 'Record Entry', presentation: 'modal', animation: 'slide_from_bottom', animationDuration: 360 }} />
          <Stack.Screen name="flow/allocate" options={{ title: 'Allocate Funds', presentation: 'modal', animation: 'slide_from_bottom', animationDuration: 360 }} />
          <Stack.Screen name="flow/transfer" options={{ title: 'Transfer', presentation: 'modal', animation: 'slide_from_bottom', animationDuration: 360 }} />
          <Stack.Screen name="flow/month-review" options={{ title: 'Month-End Review' }} />
          <Stack.Screen name="pool/[id]" options={{ title: 'Pool' }} />
          <Stack.Screen name="pool/edit" options={{ title: 'Pool Settings', presentation: 'modal', animation: 'slide_from_bottom', animationDuration: 360 }} />
          <Stack.Screen name="bill/[id]" options={{ title: 'Bill Details' }} />
          <Stack.Screen name="bill/edit" options={{ title: 'Bill', presentation: 'modal', animation: 'slide_from_bottom', animationDuration: 360 }} />
          <Stack.Screen name="settings/index" options={{ title: 'Settings' }} />
          <Stack.Screen name="settings/debts" options={{ title: 'Debts & IOUs' }} />
          <Stack.Screen name="settings/categories" options={{ title: 'Categories' }} />
          <Stack.Screen name="settings/security" options={{ title: 'App Lock' }} />
          <Stack.Screen name="settings/backup" options={{ title: 'Backup & Restore' }} />
        </Stack>
      )}
      {!splashDone ? (
        <VaultSplash ready={appReady} onFinished={() => setSplashDone(true)} />
      ) : null}
      <DialogHost />
    </View>
  );
}

export default function RootLayout() {
  const themeMode = useVaultStore((s) => s.themeMode);
  return (
    <SafeAreaProvider>
      <ThemeProvider mode={themeMode}>
        <AppShell />
      </ThemeProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
