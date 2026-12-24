import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTheme } from '../../hooks/useTheme';
import { VaultLogoMark } from '../ui/VaultLoading';
import { authenticateWithBiometrics, verifyPin } from '../../services/security';
import { useFinanceStore } from '../../store/useFinanceStore';
import { FONT_SIZE, RADIUS, SPACING } from '../../theme/tokens';

const DIGITS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'bio', '0', 'del'] as const;

export function LockScreen() {
  const { colors } = useTheme();
  const biometricEnabled = useFinanceStore((s) => s.biometricEnabled);
  const setUnlocked = useFinanceStore((s) => s.setUnlocked);

  const [pin, setPin] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (biometricEnabled) {
      void tryBiometric();
    }
  }, [biometricEnabled]);

  const tryBiometric = async () => {
    const ok = await authenticateWithBiometrics('Unlock Vault');
    if (ok) {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setUnlocked();
    }
  };

  const handleDigit = async (digit: string) => {
    if (digit === 'bio') {
      if (biometricEnabled) await tryBiometric();
      return;
    }
    if (digit === 'del') {
      setPin((p) => p.slice(0, -1));
      setError(null);
      return;
    }
    if (pin.length >= 6) return;

    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    const next = pin + digit;
    setPin(next);
    setError(null);

    if (next.length >= 4) {
      const ok = await verifyPin(next);
      if (ok) {
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        setUnlocked();
        setPin('');
      } else if (next.length === 6) {
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
        setError('Incorrect PIN. Try again.');
        setPin('');
      }
    }
  };

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
      <View style={styles.header}>
        <View style={{ marginBottom: SPACING.md }}>
          <VaultLogoMark size={64} color={colors.accent} />
        </View>
        <Text style={[styles.title, { color: colors.textPrimary }]}>Vault is Locked</Text>
        <Text style={[styles.subtitle, { color: colors.textSecondary }]}>
          Enter your PIN {biometricEnabled ? 'or use biometrics' : ''} to continue
        </Text>

        <View style={styles.dots}>
          {[0, 1, 2, 3, 4, 5].map((idx) => (
            <View
              key={idx}
              style={[
                styles.dot,
                {
                  backgroundColor: idx < pin.length ? colors.accent : 'transparent',
                  borderColor: error ? colors.expense : colors.borderStrong,
                },
              ]}
            />
          ))}
        </View>
        {error ? <Text style={[styles.errorText, { color: colors.expense }]}>{error}</Text> : null}
      </View>

      <View style={styles.keypad}>
        {DIGITS.map((item) => (
          <Pressable
            key={item}
            onPress={() => void handleDigit(item)}
            style={({ pressed }) => [
              styles.key,
              {
                backgroundColor:
                  item === 'bio' || item === 'del' ? 'transparent' : colors.surface,
                borderColor:
                  item === 'bio' || item === 'del' ? 'transparent' : colors.border,
                opacity: pressed ? 0.65 : 1,
              },
            ]}
          >
            {item === 'bio' ? (
              biometricEnabled ? (
                <Ionicons name="finger-print" size={28} color={colors.accent} />
              ) : null
            ) : item === 'del' ? (
              <Ionicons name="backspace-outline" size={26} color={colors.textSecondary} />
            ) : (
              <Text style={[styles.keyText, { color: colors.textPrimary }]}>{item}</Text>
            )}
          </Pressable>
        ))}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'space-between',
    padding: SPACING.xl,
  },
  header: {
    alignItems: 'center',
    marginTop: SPACING.xxxl * 1.5,
  },
  logoCircle: {
    width: 68,
    height: 68,
    borderRadius: 34,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: SPACING.lg,
  },
  title: {
    fontSize: FONT_SIZE.xxl,
    fontWeight: '700',
  },
  subtitle: {
    fontSize: FONT_SIZE.sm,
    marginTop: SPACING.xs,
    textAlign: 'center',
  },
  dots: {
    flexDirection: 'row',
    gap: SPACING.md,
    marginTop: SPACING.xxl,
  },
  dot: {
    width: 14,
    height: 14,
    borderRadius: 7,
    borderWidth: 2,
  },
  errorText: {
    fontSize: FONT_SIZE.sm,
    marginTop: SPACING.md,
    fontWeight: '600',
  },
  keypad: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: SPACING.md,
    paddingBottom: SPACING.xl,
  },
  key: {
    width: 82,
    height: 66,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  keyText: {
    fontSize: 26,
    fontWeight: '600',
  },
});
