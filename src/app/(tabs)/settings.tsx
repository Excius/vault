import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect } from 'expo-router';
import React, { useCallback, useRef, useState } from 'react';
import { Alert, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { Button, Card, InputField, SectionHeader } from '../../components/ui/Primitives';
import { useTheme } from '../../hooks/useTheme';
import { clearPin, getBiometricSupport, setPin } from '../../services/security';
import { useFinanceStore } from '../../store/useFinanceStore';
import { FONT_SIZE, RADIUS, SPACING } from '../../theme/tokens';
import { ThemeMode } from '../../types/finance';

export default function MoreScreen() {
  const { colors } = useTheme();
  const themeMode = useFinanceStore((s) => s.themeMode);
  const setThemeMode = useFinanceStore((s) => s.setThemeMode);
  const pinEnabled = useFinanceStore((s) => s.pinEnabled);
  const biometricEnabled = useFinanceStore((s) => s.biometricEnabled);
  const hideSensitiveNotifications = useFinanceStore((s) => s.hideSensitiveNotifications);
  const updateSecuritySetting = useFinanceStore((s) => s.updateSecuritySetting);
  const refreshPinStatus = useFinanceStore((s) => s.refreshPinStatus);
  const lockApp = useFinanceStore((s) => s.lockApp);
  const resetAllData = useFinanceStore((s) => s.resetAllData);

  const [pinModalOpen, setPinModalOpen] = useState(false);
  const [newPin, setNewPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);

  useFocusEffect(
    useCallback(() => {
      scrollRef.current?.scrollTo({ y: 0, animated: false });
    }, [])
  );

  const handleSavePin = async () => {
    if (!/^\d{4,6}$/.test(newPin)) {
      Alert.alert('Invalid PIN', 'PIN must be 4 to 6 digits.');
      return;
    }
    if (newPin !== confirmPin) {
      Alert.alert('PIN mismatch', 'Both entries must match.');
      return;
    }
    await setPin(newPin);
    await refreshPinStatus();
    setNewPin('');
    setConfirmPin('');
    setPinModalOpen(false);
    Alert.alert('PIN Enabled', 'Vault will lock on restart and after backgrounding.');
  };

  const handleTogglePin = async (enable: boolean) => {
    if (enable) setPinModalOpen(true);
    else {
      Alert.alert('Disable PIN Lock?', 'Your local ledger will open without authentication.', [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Disable',
          style: 'destructive',
          onPress: async () => {
            await clearPin();
            await updateSecuritySetting('biometric_enabled', 'false');
            await refreshPinStatus();
          },
        },
      ]);
    }
  };

  const handleToggleBio = async (enable: boolean) => {
    if (enable) {
      const support = await getBiometricSupport();
      if (!support.supported) {
        Alert.alert('Biometrics Unavailable', 'No enrolled fingerprint or biometric hardware was detected.');
        return;
      }
      if (!pinEnabled) {
        Alert.alert('Enable PIN first', 'A PIN fallback is required before enabling biometrics.');
        return;
      }
    }
    await updateSecuritySetting('biometric_enabled', enable ? 'true' : 'false');
  };

  return (
    <ScrollView ref={scrollRef} style={[styles.root, { backgroundColor: colors.background }]} contentContainerStyle={styles.scroll}>
      <SectionHeader title="Wealth & Obligations" />
      <Card style={{ padding: 0, overflow: 'hidden' }}>
        {[
          { label: 'Investments & Assets', sub: 'Mutual funds, stocks, FD, gold', icon: 'trending-up-outline' as const, route: '/assets' as const },
          { label: 'Income Sources', sub: 'Stipend, salary, scheduled changes', icon: 'arrow-down-circle-outline' as const, route: '/income' as const },
          { label: 'Bills & Obligations', sub: 'Monthly, quarterly, yearly bills', icon: 'repeat-outline' as const, route: '/expenses' as const },
          { label: 'Debts & Receivables', sub: 'Money owed & money lent', icon: 'people-outline' as const, route: '/debts' as const },
          { label: 'Analytics', sub: 'Trends, net worth & charts', icon: 'bar-chart-outline' as const, route: '/analytics' as const },
        ].map((item, idx) => (
          <Pressable
            key={item.label}
            onPress={() => router.push(item.route)}
            style={[styles.row, idx > 0 && { borderTopWidth: 1, borderTopColor: colors.border }]}
          >
            <View style={styles.rowLeft}>
              <Ionicons name={item.icon} size={20} color={colors.accent} />
              <View>
                <Text style={[styles.rowLabel, { color: colors.textPrimary }]}>{item.label}</Text>
                <Text style={[styles.rowSub, { color: colors.textMuted }]}>{item.sub}</Text>
              </View>
            </View>
            <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
          </Pressable>
        ))}
      </Card>

      <SectionHeader title="Appearance" />
      <Card>
        <View style={styles.themeRow}>
          {(['system', 'light', 'dark'] as ThemeMode[]).map((mode) => {
            const active = themeMode === mode;
            return (
              <Pressable
                key={mode}
                onPress={() => void setThemeMode(mode)}
                style={[
                  styles.themeBtn,
                  {
                    backgroundColor: active ? colors.accentSoft : colors.surfaceSubtle,
                    borderColor: active ? colors.accent : colors.border,
                  },
                ]}
              >
                <Text style={{ fontSize: FONT_SIZE.sm, fontWeight: '600', color: active ? colors.accent : colors.textSecondary, textTransform: 'capitalize' }}>
                  {mode}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </Card>

      <SectionHeader title="Security & Backup" />
      <Card style={{ padding: 0, overflow: 'hidden' }}>
        <Pressable onPress={() => router.push('/backup')} style={styles.row}>
          <View style={styles.rowLeft}>
            <Ionicons name="cloud-upload-outline" size={20} color={colors.accent} />
            <Text style={[styles.rowLabel, { color: colors.textPrimary }]}>Backup & Restore</Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
        </Pressable>
        <View style={[styles.row, { borderTopWidth: 1, borderTopColor: colors.border }]}>
          <View style={styles.rowLeft}>
            <Ionicons name="keypad-outline" size={20} color={colors.textPrimary} />
            <Text style={[styles.rowLabel, { color: colors.textPrimary }]}>PIN Lock</Text>
          </View>
          <Switch value={pinEnabled} onValueChange={(v) => void handleTogglePin(v)} />
        </View>
        <View style={[styles.row, { borderTopWidth: 1, borderTopColor: colors.border }]}>
          <View style={styles.rowLeft}>
            <Ionicons name="finger-print-outline" size={20} color={colors.textPrimary} />
            <Text style={[styles.rowLabel, { color: colors.textPrimary }]}>Biometric Unlock</Text>
          </View>
          <Switch value={biometricEnabled} onValueChange={(v) => void handleToggleBio(v)} />
        </View>
        <View style={[styles.row, { borderTopWidth: 1, borderTopColor: colors.border }]}>
          <View style={styles.rowLeft}>
            <Ionicons name="eye-off-outline" size={20} color={colors.textPrimary} />
            <Text style={[styles.rowLabel, { color: colors.textPrimary }]}>Hide Sensitive Notifications</Text>
          </View>
          <Switch
            value={hideSensitiveNotifications}
            onValueChange={(v) => void updateSecuritySetting('hide_sensitive_notifications', v ? 'true' : 'false')}
          />
        </View>
      </Card>

      {pinEnabled ? (
        <Button label="Lock Vault Now" variant="secondary" icon="lock-closed-outline" onPress={lockApp} style={{ marginTop: SPACING.md }} />
      ) : null}

      <SectionHeader title="Danger Zone" />
      <Card style={{ padding: 0, overflow: 'hidden', borderColor: colors.expense + '40' }}>
        <Pressable
          onPress={() =>
            Alert.alert(
              'Clear All Financial Data?',
              'This permanently deletes all transactions, accounts, pools activity, goals, debts, assets, income rules, and bills. Your theme and PIN lock stay unchanged.',
              [
                { text: 'Cancel', style: 'cancel' },
                {
                  text: 'Continue',
                  style: 'destructive',
                  onPress: () =>
                    Alert.alert(
                      'Are you absolutely sure?',
                      'This cannot be undone unless you have an encrypted backup.',
                      [
                        { text: 'Cancel', style: 'cancel' },
                        {
                          text: 'Clear Everything',
                          style: 'destructive',
                          onPress: async () => {
                            await resetAllData();
                            Alert.alert('Cleared', 'All financial data has been reset.');
                          },
                        },
                      ]
                    ),
                },
              ]
            )
          }
          style={styles.row}
        >
          <View style={styles.rowLeft}>
            <Ionicons name="trash-outline" size={20} color={colors.expense} />
            <View>
              <Text style={[styles.rowLabel, { color: colors.expense }]}>Clear All Data</Text>
              <Text style={[styles.rowSub, { color: colors.textMuted }]}>Reset Vault to a clean slate</Text>
            </View>
          </View>
          <Ionicons name="chevron-forward" size={18} color={colors.expense} />
        </Pressable>
      </Card>

      <Text style={[styles.footer, { color: colors.textMuted }]}>
        Vault v2.0 · Offline-first · Zero ads · Zero tracking · Local SQLite Ledger
      </Text>

      <Modal visible={pinModalOpen} transparent animationType="slide" statusBarTranslucent onRequestClose={() => setPinModalOpen(false)}>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={[styles.modalBg, { backgroundColor: colors.overlay }]}>
          <View style={[styles.modalCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Text style={[styles.modalTitle, { color: colors.textPrimary }]}>Set Vault PIN</Text>
            <InputField label="Enter 4–6 digit PIN" value={newPin} onChangeText={setNewPin} keyboardType="number-pad" secureTextEntry maxLength={6} />
            <InputField label="Confirm PIN" value={confirmPin} onChangeText={setConfirmPin} keyboardType="number-pad" secureTextEntry maxLength={6} />
            <View style={{ flexDirection: 'row', gap: SPACING.sm }}>
              <Button label="Cancel" variant="secondary" onPress={() => setPinModalOpen(false)} style={{ flex: 1 }} />
              <Button label="Enable PIN" onPress={() => void handleSavePin()} style={{ flex: 1 }} />
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scroll: { padding: SPACING.lg, paddingBottom: 40 },
  themeRow: { flexDirection: 'row', gap: SPACING.sm },
  themeBtn: { flex: 1, paddingVertical: SPACING.md, borderRadius: RADIUS.md, borderWidth: 1, alignItems: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: SPACING.lg },
  rowLeft: { flexDirection: 'row', alignItems: 'center', gap: SPACING.md },
  rowLabel: { fontSize: FONT_SIZE.md, fontWeight: '600' },
  rowSub: { fontSize: FONT_SIZE.xs, marginTop: 2 },
  footer: { fontSize: FONT_SIZE.xs, textAlign: 'center', marginTop: SPACING.xxl, lineHeight: 18 },
  modalBg: { flex: 1, justifyContent: 'flex-end' },
  modalCard: { borderTopLeftRadius: RADIUS.xl, borderTopRightRadius: RADIUS.xl, borderTopWidth: 1, padding: SPACING.xl },
  modalTitle: { fontSize: FONT_SIZE.xl, fontWeight: '700', marginBottom: SPACING.md },
});
