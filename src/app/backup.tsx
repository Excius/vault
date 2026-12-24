import { Ionicons } from '@expo/vector-icons';
import React, { useState } from 'react';
import { Alert, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { Badge, Button, Card, InputField, SectionHeader } from '../components/ui/Primitives';
import { createLocalEncryptedBackup, getGoogleDriveConfigStatus } from '../services/backup';
import { cancelBackupReminder, scheduleBackupReminder } from '../services/notifications';
import { useTheme } from '../hooks/useTheme';
import { useFinanceStore } from '../store/useFinanceStore';
import { FONT_SIZE, RADIUS, SPACING } from '../theme/tokens';

export default function BackupScreen() {
  const { colors } = useTheme();
  const backups = useFinanceStore((s) => s.backups);
  const refresh = useFinanceStore((s) => s.refresh);
  const hideSensitiveNotifications = useFinanceStore((s) => s.hideSensitiveNotifications);

  const [passphrase, setPassphrase] = useState('');
  const [creating, setCreating] = useState(false);
  const [reminderEnabled, setReminderEnabled] = useState(false);

  const driveStatus = getGoogleDriveConfigStatus();

  const handleBackupNow = async () => {
    if (passphrase.trim().length < 8) {
      Alert.alert(
        'Passphrase too short',
        'Use at least 8 characters. Keep this recovery passphrase stored outside your phone.'
      );
      return;
    }
    setCreating(true);
    try {
      const result = await createLocalEncryptedBackup(passphrase);
      await refresh();
      setPassphrase('');
      Alert.alert(
        'Encrypted Backup Created',
        `Saved ${result.metadata.recordCount} records (${Math.round(result.metadata.encryptedSizeBytes / 1024)} KB encrypted).\n\nNo plaintext data was written.`
      );
    } catch (e) {
      Alert.alert('Backup Failed', e instanceof Error ? e.message : 'Unknown error');
    } finally {
      setCreating(false);
    }
  };

  const handleToggleReminder = async (enable: boolean) => {
    if (enable) {
      const ok = await scheduleBackupReminder(hideSensitiveNotifications);
      setReminderEnabled(ok);
      if (!ok) {
        Alert.alert('Permission needed', 'Enable notification permission to receive 48-hour backup reminders.');
      }
    } else {
      await cancelBackupReminder();
      setReminderEnabled(false);
    }
  };

  return (
    <ScrollView keyboardShouldPersistTaps="always" style={[styles.root, { backgroundColor: colors.background }]} contentContainerStyle={styles.scroll}>
      <Card>
        <View style={styles.rowBetween}>
          <Text style={[styles.title, { color: colors.textPrimary }]}>Google Drive Sync</Text>
          <Badge label="Not Configured" color={colors.warning} backgroundColor={colors.warningSoft} />
        </View>
        <Text style={[styles.body, { color: colors.textSecondary, marginTop: SPACING.sm }]}>
          {driveStatus.message}
        </Text>
      </Card>

      <SectionHeader title="Manual Encrypted Backup" />
      <Card>
        <Text style={[styles.body, { color: colors.textSecondary, marginBottom: SPACING.md }]}>
          Vault never uploads backups automatically in the background. Press Back up now to create an encrypted snapshot locally.
        </Text>
        <InputField
          label="Recovery Passphrase (min 8 chars)"
          placeholder="Store this safely off-device"
          secureTextEntry
          value={passphrase}
          onChangeText={setPassphrase}
        />
        <Button
          label={creating ? 'Encrypting Snapshot...' : 'Back up now'}
          icon="shield-checkmark-outline"
          onPress={() => void handleBackupNow()}
          disabled={creating}
        />
      </Card>

      <SectionHeader title="Backup Reminder (~48 Hours)" />
      <Card>
        <View style={styles.rowBetween}>
          <View style={{ flex: 1, paddingRight: SPACING.md }}>
            <Text style={[styles.title, { color: colors.textPrimary }]}>48h Notification Reminder</Text>
            <Text style={[styles.sub, { color: colors.textMuted, marginTop: 2 }]}>
              Only reminds you to open this screen. Never uploads data automatically.
            </Text>
          </View>
          <Switch value={reminderEnabled} onValueChange={(v) => void handleToggleReminder(v)} />
        </View>
      </Card>

      <SectionHeader title="Recent Backup Metadata" />
      {backups.length === 0 ? (
        <Card>
          <Text style={[styles.sub, { color: colors.textMuted, textAlign: 'center' }]}>
            No backups recorded yet.
          </Text>
        </Card>
      ) : (
        backups.map((b) => (
          <Card key={b.id} style={{ marginBottom: SPACING.sm }}>
            <View style={styles.rowBetween}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACING.sm }}>
                <Ionicons name="lock-closed-outline" size={18} color={colors.accent} />
                <Text style={[styles.title, { color: colors.textPrimary }]}>
                  {b.createdAt.slice(0, 16).replace('T', ' ')}
                </Text>
              </View>
              <Badge
                label={b.status === 'uploaded' ? 'Uploaded' : 'Local Only'}
                color={b.status === 'uploaded' ? colors.income : colors.info}
                backgroundColor={b.status === 'uploaded' ? colors.incomeSoft : colors.infoSoft}
              />
            </View>
            <Text style={[styles.sub, { color: colors.textMuted, marginTop: SPACING.xs }]}>
              {b.recordCount} records · v{b.schemaVersion} · {Math.max(1, Math.round(b.encryptedSizeBytes / 1024))} KB
            </Text>
            <Text style={[styles.hash, { color: colors.textMuted }]} numberOfLines={1}>
              SHA-256: {b.checksumSha256}
            </Text>
          </Card>
        ))
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scroll: { padding: SPACING.lg, paddingBottom: 40 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  title: { fontSize: FONT_SIZE.md, fontWeight: '700' },
  body: { fontSize: FONT_SIZE.sm, lineHeight: 20 },
  sub: { fontSize: FONT_SIZE.xs, lineHeight: 17 },
  hash: { fontSize: 10, marginTop: 4, fontFamily: 'monospace' },
});
