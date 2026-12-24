import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect } from 'react';
import { AppState, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { LockScreen } from '../components/security/LockScreen';
import { VaultLoadingScreen } from '../components/ui/VaultLoading';
import { useTheme } from '../hooks/useTheme';
import { useFinanceStore } from '../store/useFinanceStore';

export default function RootLayout() {
  const { colors, isDark } = useTheme();
  const isHydrated = useFinanceStore((s) => s.isHydrated);
  const error = useFinanceStore((s) => s.error);
  const isLocked = useFinanceStore((s) => s.isLocked);
  const hydrate = useFinanceStore((s) => s.hydrate);
  const markBackgrounded = useFinanceStore((s) => s.markBackgrounded);
  const handleForegrounded = useFinanceStore((s) => s.handleForegrounded);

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

  if (!isHydrated) {
    return (
      <SafeAreaProvider>
        <StatusBar style={isDark ? 'light' : 'dark'} />
        <VaultLoadingScreen message="Opening local ledger..." />
      </SafeAreaProvider>
    );
  }

  if (error) {
    return (
      <SafeAreaProvider>
        <View style={[styles.center, { backgroundColor: colors.background, padding: 24 }]}>
          <Text style={[styles.errorTitle, { color: colors.expense }]}>Database Error</Text>
          <Text style={[styles.loadingText, { color: colors.textSecondary, textAlign: 'center' }]}>
            {error}
          </Text>
        </View>
      </SafeAreaProvider>
    );
  }

  return (
    <SafeAreaProvider>
      <View style={{ flex: 1, backgroundColor: colors.background }}>
        <StatusBar style={isDark ? 'light' : 'dark'} />
        {isLocked ? (
          <LockScreen />
        ) : (
          <Stack
            screenOptions={{
              headerStyle: { backgroundColor: colors.background },
              headerTintColor: colors.textPrimary,
              headerShadowVisible: false,
              headerTitleStyle: { fontWeight: '700', fontSize: 17 },
              contentStyle: { backgroundColor: colors.background },
              animation: 'fade_from_bottom',
            }}
          >
            <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
            <Stack.Screen name="analytics" options={{ title: 'Analytics' }} />
            <Stack.Screen name="assets" options={{ title: 'Investments & Assets' }} />
            <Stack.Screen name="income" options={{ title: 'Income Sources' }} />
            <Stack.Screen name="expenses" options={{ title: 'Bills & Obligations' }} />
            <Stack.Screen name="debts" options={{ title: 'Debts & Receivables' }} />
            <Stack.Screen name="backup" options={{ title: 'Backup & Restore' }} />
          </Stack>
        )}
      </View>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12 },
  loadingText: { fontSize: 14 },
  errorTitle: { fontSize: 18, fontWeight: '700' },
});
