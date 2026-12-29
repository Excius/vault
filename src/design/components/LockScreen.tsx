import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  getBiometricAvailability,
  getPinLockoutRemainingSeconds,
  promptBiometricUnlock,
  verifyPin,
} from '../../services/security';
import { useTheme } from '../theme';
import { FONT, RADIUS, SPACE, TYPE } from '../tokens';
import { VaultLogo } from './VaultLogo';

const DIGITS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'bio', '0', 'del'] as const;

export function LockScreen({
  biometricsEnabled,
  onUnlocked,
}: {
  biometricsEnabled: boolean;
  onUnlocked: () => void;
}) {
  const { colors } = useTheme();
  const [pin, setPin] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [bioReady, setBioReady] = useState(false);
  const [lockoutSec, setLockoutSec] = useState(0);
  const [checking, setChecking] = useState(false);

  useEffect(() => {
    void (async () => {
      const rem = await getPinLockoutRemainingSeconds();
      setLockoutSec(rem);
      if (biometricsEnabled) {
        const bio = await getBiometricAvailability();
        setBioReady(bio.available);
        if (bio.available && rem === 0) {
          const ok = await promptBiometricUnlock();
          if (ok) onUnlocked();
        }
      }
    })();
  }, [biometricsEnabled, onUnlocked]);

  useEffect(() => {
    if (lockoutSec <= 0) return;
    const t = setInterval(() => {
      setLockoutSec((s) => (s > 0 ? s - 1 : 0));
    }, 1000);
    return () => clearInterval(t);
  }, [lockoutSec]);

  async function submitPin(candidate: string) {
    setChecking(true);
    const result = await verifyPin(candidate);
    setChecking(false);
    if (result.ok) {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setPin('');
      setError(null);
      onUnlocked();
      return;
    }
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
    setPin('');
    if (result.lockoutSeconds > 0) {
      setLockoutSec(result.lockoutSeconds);
      setError(`Too many attempts. Try again in ${result.lockoutSeconds}s.`);
    } else {
      setError(`Incorrect PIN · ${result.attemptsLeft} attempts left`);
    }
  }

  function handleKey(key: (typeof DIGITS)[number]) {
    if (checking || lockoutSec > 0) return;
    if (key === 'del') {
      setPin((p) => p.slice(0, -1));
      setError(null);
      return;
    }
    if (key === 'bio') {
      if (bioReady) {
        void promptBiometricUnlock().then((ok) => {
          if (ok) onUnlocked();
        });
      }
      return;
    }
    if (pin.length >= 6) return;
    void Haptics.selectionAsync();
    const next = `${pin}${key}`;
    setPin(next);
    setError(null);
  }

  return (
    <SafeAreaView style={[styles.root, { backgroundColor: colors.bg }]}>
      <View style={styles.header}>
        <VaultLogo size={68} variant="emblem" />
        <Text style={[TYPE.titleLarge, { color: colors.textPrimary }]}>Vault is locked</Text>
        <Text style={[TYPE.body, { color: colors.textSecondary, textAlign: 'center' }]}>
          {lockoutSec > 0
            ? `Locked for ${lockoutSec}s`
            : error ?? 'Enter your PIN to access your ledger'}
        </Text>

        <View style={styles.dots}>
          {[0, 1, 2, 3, 4, 5].map((idx) => (
            <View
              key={idx}
              style={[
                styles.dot,
                {
                  backgroundColor:
                    idx < pin.length
                      ? error
                        ? colors.expense
                        : colors.accent
                      : colors.surfaceTonal,
                },
              ]}
            />
          ))}
        </View>

        {pin.length >= 4 ? (
          <Pressable
            onPress={() => void submitPin(pin)}
            style={[styles.unlockBtn, { backgroundColor: colors.accent }]}
          >
            <Text style={[TYPE.label, { color: colors.onAccent }]}>Unlock</Text>
          </Pressable>
        ) : (
          <View style={{ height: 38 }} />
        )}
      </View>

      <View style={styles.pad}>
        {DIGITS.map((k) => {
          const isBio = k === 'bio';
          const isDel = k === 'del';
          const hidden = isBio && !bioReady;
          return (
            <Pressable
              key={k}
              onPress={() => handleKey(k)}
              disabled={hidden || checking || lockoutSec > 0}
              style={({ pressed }) => [
                styles.key,
                {
                  opacity: hidden ? 0 : pressed ? 0.55 : 1,
                  backgroundColor: pressed ? colors.surfaceTonal : 'transparent',
                },
              ]}
            >
              {isBio ? (
                <Ionicons name="finger-print" size={28} color={colors.accent} />
              ) : isDel ? (
                <Ionicons name="backspace-outline" size={24} color={colors.textSecondary} />
              ) : (
                <Text style={[styles.keyText, { color: colors.textPrimary }]}>{k}</Text>
              )}
            </Pressable>
          );
        })}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    justifyContent: 'space-between',
    paddingHorizontal: SPACE.xl,
    paddingBottom: SPACE.xxl,
  },
  header: {
    alignItems: 'center',
    paddingTop: SPACE.xxxl * 1.6,
    gap: SPACE.md,
  },
  iconWrap: {
    width: 60,
    height: 60,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dots: {
    flexDirection: 'row',
    gap: 14,
    marginTop: SPACE.md,
  },
  dot: {
    width: 12,
    height: 12,
    borderRadius: 6,
  },
  unlockBtn: {
    height: 38,
    paddingHorizontal: 24,
    borderRadius: RADIUS.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pad: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: 12,
    maxWidth: 300,
    alignSelf: 'center',
    width: '100%',
  },
  key: {
    width: '30%',
    aspectRatio: 1.3,
    borderRadius: RADIUS.lg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  keyText: {
    fontFamily: FONT.semibold,
    fontSize: 28,
    fontVariant: ['tabular-nums'],
  },
});
