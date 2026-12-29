import { Ionicons } from '@expo/vector-icons';
import { safePush } from '../../utils/nav';
import React from 'react';
import { Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  Divider,
  FilterChip,
  SectionLabel,
  SurfaceGroup,
} from '../../design/components/Primitives';
import { useTheme } from '../../design/theme';
import { SPACE, TYPE } from '../../design/tokens';
import { SETTING_KEYS } from '../../domain/constants';
import { ThemeMode } from '../../domain/types';
import { toggleBackupReminder } from '../../services/notifications';
import { useVaultStore } from '../../state/useVaultStore';

export default function SettingsScreen() {
  const { colors } = useTheme();
  const data = useVaultStore((s) => s.data);
  const themeMode = useVaultStore((s) => s.themeMode);
  const setSetting = useVaultStore((s) => s.setSetting);

  const billReminders = data.settings[SETTING_KEYS.BILL_REMINDERS_ENABLED] !== 'false';
  const hideSensitive = data.settings[SETTING_KEYS.HIDE_SENSITIVE_NOTIFICATIONS] !== 'false';
  const backupReminder = data.settings[SETTING_KEYS.BACKUP_REMINDER_ENABLED] === 'true';
  const pinEnabled = data.settings[SETTING_KEYS.PIN_LOCK_ENABLED] === 'true';

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['bottom']}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={{ gap: SPACE.sm }}>
          <SectionLabel title="APPEARANCE" />
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {(['system', 'light', 'dark'] as ThemeMode[]).map((mode) => (
              <FilterChip
                key={mode}
                label={mode === 'system' ? 'System' : mode === 'light' ? 'Light' : 'Dark'}
                selected={themeMode === mode}
                onPress={() => void setSetting(SETTING_KEYS.THEME_MODE, mode)}
              />
            ))}
          </View>
        </View>

        <View>
          <SectionLabel title="MONEY MANAGEMENT" />
          <SurfaceGroup>
            <NavRow
              icon="people-outline"
              label="Debts & IOUs"
              subtitle={(() => {
                const open = data.debts.filter((d) => !d.isSettled).length;
                return open > 0 ? `${open} open record${open === 1 ? '' : 's'}` : 'Money to take & give';
              })()}
              onPress={() => safePush('/settings/debts')}
            />
            <Divider inset={56} />
            <NavRow
              icon="pricetags-outline"
              label="Categories"
              subtitle={`${data.categories.length} categories`}
              onPress={() => safePush('/settings/categories')}
            />
            <Divider inset={56} />
            <NavRow
              icon="refresh-outline"
              label="Month-End Review"
              subtitle="Review closing pool balances & rollover"
              onPress={() => safePush('/flow/month-review')}
            />
          </SurfaceGroup>
        </View>

        <View>
          <SectionLabel title="PRIVACY & DATA" />
          <SurfaceGroup>
            <NavRow
              icon="lock-closed-outline"
              label="App lock"
              subtitle={pinEnabled ? 'PIN enabled' : 'Off'}
              onPress={() => safePush('/settings/security')}
            />
            <Divider inset={56} />
            <NavRow
              icon="archive-outline"
              label="Backup & restore"
              subtitle={
                data.settings[SETTING_KEYS.LAST_BACKUP_AT]
                  ? `Last saved ${data.settings[SETTING_KEYS.LAST_BACKUP_AT].slice(0, 10)}`
                  : 'Local offline snapshots'
              }
              onPress={() => safePush('/settings/backup')}
            />
          </SurfaceGroup>
        </View>

        <View>
          <SectionLabel title="NOTIFICATIONS" />
          <SurfaceGroup>
            <ToggleRow
              icon="calendar-outline"
              label="Bill due reminders"
              subtitle="Local alerts 2 days before due dates"
              value={billReminders}
              onChange={(v) => void setSetting(SETTING_KEYS.BILL_REMINDERS_ENABLED, String(v))}
            />
            <Divider inset={56} />
            <ToggleRow
              icon="eye-off-outline"
              label="Hide sensitive details"
              subtitle="Omit amounts and bill names from alerts"
              value={hideSensitive}
              onChange={(v) => void setSetting(SETTING_KEYS.HIDE_SENSITIVE_NOTIFICATIONS, String(v))}
            />
            <Divider inset={56} />
            <ToggleRow
              icon="cloud-offline-outline"
              label="Backup reminder"
              subtitle="Gentle reminder every 72 hours"
              value={backupReminder}
              onChange={(v) => {
                void setSetting(SETTING_KEYS.BACKUP_REMINDER_ENABLED, String(v));
                void toggleBackupReminder(v, hideSensitive);
              }}
            />
          </SurfaceGroup>
        </View>

        <View style={{ alignItems: 'center', gap: 4, paddingTop: SPACE.md }}>
          <Text style={[TYPE.label, { color: colors.textMuted }]}>Vault · Offline-First</Text>
          <Text style={[TYPE.caption, { color: colors.textMuted, textAlign: 'center' }]}>
            All financial records stay on this device in integer paise. No account, no cloud sync, no tracking.
          </Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

function NavRow({
  icon,
  label,
  subtitle,
  onPress,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  subtitle: string;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.row,
        { backgroundColor: pressed ? colors.surfacePressed : 'transparent' },
      ]}
    >
      <Ionicons name={icon} size={20} color={colors.accent} style={{ width: 24 }} />
      <View style={{ flex: 1 }}>
        <Text style={[TYPE.headline, { color: colors.textPrimary, fontSize: 15 }]}>{label}</Text>
        <Text style={[TYPE.caption, { color: colors.textSecondary }]}>{subtitle}</Text>
      </View>
      <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
    </Pressable>
  );
}

function ToggleRow({
  icon,
  label,
  subtitle,
  value,
  onChange,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  subtitle: string;
  value: boolean;
  onChange: (next: boolean) => void;
}) {
  const { colors } = useTheme();
  return (
    <View style={styles.row}>
      <Ionicons name={icon} size={20} color={colors.textSecondary} style={{ width: 24 }} />
      <View style={{ flex: 1 }}>
        <Text style={[TYPE.headline, { color: colors.textPrimary, fontSize: 15 }]}>{label}</Text>
        <Text style={[TYPE.caption, { color: colors.textSecondary }]}>{subtitle}</Text>
      </View>
      <Switch
        value={value}
        onValueChange={onChange}
        trackColor={{ true: colors.accent, false: colors.borderStrong }}
      />
    </View>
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
    gap: 14,
    paddingHorizontal: SPACE.lg,
    paddingVertical: 14,
    minHeight: 58,
  },
});
