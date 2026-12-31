import React, { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { showDialog } from '../../design/components/ConfirmDialog';
import {
  Field,
  PrimaryButton,
  SectionLabel,
  StatusPill,
  SurfaceGroup,
} from '../../design/components/Primitives';
import { useTheme } from '../../design/theme';
import { SPACE, TYPE } from '../../design/tokens';
import { SETTING_KEYS } from '../../domain/constants';
import {
  getBiometricAvailability,
  isPinSet,
  removePin,
  savePin,
} from '../../services/security';
import { useVaultStore } from '../../state/useVaultStore';

export default function SecuritySettingsScreen() {
  const { colors } = useTheme();
  const data = useVaultStore((s) => s.data);
  const setSetting = useVaultStore((s) => s.setSetting);

  const [hasPin, setHasPin] = useState(false);
  const [bioAvailable, setBioAvailable] = useState(false);
  const [newPin, setNewPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const biometricsEnabled = data.settings[SETTING_KEYS.BIOMETRICS_ENABLED] === 'true';

  useEffect(() => {
    void (async () => {
      setHasPin(await isPinSet());
      const bio = await getBiometricAvailability();
      setBioAvailable(bio.available);
    })();
  }, []);

  async function handleSavePin() {
    setError(null);
    if (!/^\d{4,6}$/.test(newPin)) {
      setError('PIN must be 4 to 6 digits.');
      return;
    }
    if (newPin !== confirmPin) {
      setError('PINs do not match.');
      return;
    }
    setSaving(true);
    try {
      await savePin(newPin);
      await setSetting(SETTING_KEYS.PIN_LOCK_ENABLED, 'true');
      setHasPin(true);
      setNewPin('');
      setConfirmPin('');
      showDialog({
        title: 'PIN enabled',
        message: 'Your PIN is stored as a salted hash in Android secure storage.',
        tone: 'income',
        icon: 'shield-checkmark-outline',
        cancelLabel: null,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save PIN.');
    } finally {
      setSaving(false);
    }
  }

  function handleDisable() {
    showDialog({
      title: 'Disable App Lock?',
      message: 'Anyone with access to this phone will be able to open Vault.',
      tone: 'danger',
      icon: 'lock-open-outline',
      confirmLabel: 'Disable',
      onConfirm: async () => {
        await removePin();
        await setSetting(SETTING_KEYS.PIN_LOCK_ENABLED, 'false');
        await setSetting(SETTING_KEYS.BIOMETRICS_ENABLED, 'false');
        setHasPin(false);
      },
    });
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['bottom']}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <SurfaceGroup style={{ padding: SPACE.lg, gap: SPACE.sm }}>
          <StatusPill
            label={hasPin ? 'App lock active' : 'App lock off'}
            icon={hasPin ? 'shield-checkmark-outline' : 'lock-open-outline'}
            tone={hasPin ? 'income' : 'neutral'}
          />
          <Text style={[TYPE.body, { color: colors.textSecondary }]}>
            Your raw PIN is never stored or logged. Vault saves a salted multi-round SHA-256 hash inside device secure storage with attempt lockout protection.
          </Text>
        </SurfaceGroup>

        <View style={{ gap: SPACE.md }}>
          <SectionLabel title={hasPin ? 'CHANGE PIN' : 'SET A PIN (4–6 DIGITS)'} />
          <SurfaceGroup style={{ padding: SPACE.lg, gap: SPACE.md }}>
            <Field
              label="New PIN"
              placeholder="••••"
              value={newPin}
              onChangeText={(t) => setNewPin(t.replace(/\D/g, '').slice(0, 6))}
              keyboardType="number-pad"
              secureTextEntry
            />
            <Field
              label="Confirm PIN"
              placeholder="••••"
              value={confirmPin}
              onChangeText={(t) => setConfirmPin(t.replace(/\D/g, '').slice(0, 6))}
              keyboardType="number-pad"
              secureTextEntry
            />
            {error ? <Text style={[TYPE.caption, { color: colors.expense }]}>{error}</Text> : null}
            <PrimaryButton
              label={hasPin ? 'Update PIN' : 'Enable PIN lock'}
              onPress={() => void handleSavePin()}
              loading={saving}
            />
          </SurfaceGroup>
        </View>

        {hasPin ? (
          <SurfaceGroup style={{ padding: SPACE.lg, gap: SPACE.md }}>
            <View style={styles.row}>
              <View style={{ flex: 1 }}>
                <Text style={[TYPE.headline, { color: colors.textPrimary, fontSize: 15 }]}>
                  Biometric unlock
                </Text>
                <Text style={[TYPE.caption, { color: colors.textSecondary }]}>
                  {bioAvailable
                    ? 'Use fingerprint or face unlock alongside your PIN'
                    : 'No enrolled biometrics detected on this device'}
                </Text>
              </View>
              <Switch
                value={biometricsEnabled && bioAvailable}
                disabled={!bioAvailable}
                onValueChange={(v) => void setSetting(SETTING_KEYS.BIOMETRICS_ENABLED, String(v))}
                trackColor={{ true: colors.accent, false: colors.borderStrong }}
              />
            </View>
          </SurfaceGroup>
        ) : null}

        {hasPin ? (
          <PrimaryButton label="Disable app lock" variant="danger" onPress={handleDisable} />
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingHorizontal: SPACE.xl,
    paddingTop: SPACE.md,
    paddingBottom: SPACE.xxxl,
    gap: SPACE.xl,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
});
