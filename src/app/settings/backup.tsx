import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  Divider,
  Field,
  PrimaryButton,
  SectionLabel,
  StatusPill,
  SurfaceGroup,
} from '../../design/components/Primitives';
import { useTheme } from '../../design/theme';
import { FONT, SPACE, TYPE } from '../../design/tokens';
import {
  BackupPreview,
  createVerifiedBackup,
  listLocalBackupFiles,
  previewBackupFile,
  restoreFromPreview,
} from '../../services/backup';
import { useVaultStore } from '../../state/useVaultStore';

export default function BackupScreen() {
  const { colors } = useTheme();
  const db = useVaultStore((s) => s.db);
  const refresh = useVaultStore((s) => s.refresh);

  const [passphrase, setPassphrase] = useState('');
  const [restorePassphrase, setRestorePassphrase] = useState('');
  const [files, setFiles] = useState<{ fileName: string; fileUri: string }[]>([]);
  const [preview, setPreview] = useState<BackupPreview | null>(null);
  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function reloadFiles() {
    setFiles(await listLocalBackupFiles());
  }

  useEffect(() => {
    void reloadFiles();
  }, []);

  async function handleCreate() {
    if (!db) return;
    setBusy(true);
    setError(null);
    setStatusMsg(null);
    try {
      const result = await createVerifiedBackup(db, { passphrase });
      await refresh();
      await reloadFiles();
      setStatusMsg(
        `Verified snapshot saved (${result.metadata.recordCount} records, checksum ${result.metadata.checksumSha256.slice(0, 8)}…).`
      );
      setPassphrase('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Backup failed.');
    } finally {
      setBusy(false);
    }
  }

  async function handlePreview(fileUri: string) {
    setError(null);
    setStatusMsg(null);
    try {
      const p = await previewBackupFile(fileUri, restorePassphrase || undefined);
      setPreview(p);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not verify backup file.');
    }
  }

  function confirmRestore() {
    if (!db || !preview) return;
    Alert.alert(
      'Overwrite current data?',
      `Restoring this backup will atomically replace all current pools, transactions, transfers, bills, and settings with ${preview.recordCount} verified records from ${preview.createdAt.slice(0, 10)}.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Restore & overwrite',
          style: 'destructive',
          onPress: async () => {
            setBusy(true);
            try {
              await restoreFromPreview(db, preview);
              await refresh();
              setPreview(null);
              setRestorePassphrase('');
              setStatusMsg('Restore completed and verified.');
            } catch (err) {
              setError(err instanceof Error ? err.message : 'Restore failed — database rolled back.');
            } finally {
              setBusy(false);
            }
          },
        },
      ]
    );
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['bottom']}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <SurfaceGroup style={{ padding: SPACE.lg, gap: SPACE.sm }}>
          <StatusPill label="Local offline backups" icon="shield-checkmark-outline" tone="accent" />
          <Text style={[TYPE.body, { color: colors.textSecondary }]}>
            Snapshots include a schema version and SHA-256 integrity checksum. Cloud backup (Google Drive) is intentionally not connected or simulated in this build.
          </Text>
        </SurfaceGroup>

        <View style={{ gap: SPACE.md }}>
          <SectionLabel title="CREATE BACKUP" />
          <SurfaceGroup style={{ padding: SPACE.lg, gap: SPACE.md }}>
            <Field
              label="Optional passphrase (min 6 chars)"
              placeholder="Leave empty for checksum-verified JSON"
              value={passphrase}
              onChangeText={setPassphrase}
              secureTextEntry
            />
            <PrimaryButton
              label="Save verified backup now"
              icon="download-outline"
              onPress={() => void handleCreate()}
              loading={busy}
            />
          </SurfaceGroup>
        </View>

        {statusMsg ? (
          <View style={[styles.banner, { backgroundColor: colors.incomeSoft }]}>
            <Ionicons name="checkmark-circle-outline" size={18} color={colors.income} />
            <Text style={[TYPE.caption, { color: colors.income, flex: 1, fontFamily: FONT.semibold }]}>
              {statusMsg}
            </Text>
          </View>
        ) : null}

        {error ? (
          <View style={[styles.banner, { backgroundColor: colors.expenseSoft }]}>
            <Ionicons name="alert-circle-outline" size={18} color={colors.expense} />
            <Text style={[TYPE.caption, { color: colors.expense, flex: 1, fontFamily: FONT.semibold }]}>
              {error}
            </Text>
          </View>
        ) : null}

        {preview ? (
          <SurfaceGroup style={{ padding: SPACE.lg, gap: SPACE.md }}>
            <StatusPill label="Checksum verified" icon="checkmark-circle-outline" tone="income" />
            <Text style={[TYPE.headline, { color: colors.textPrimary }]}>
              Restore preview ({preview.createdAt.slice(0, 10)})
            </Text>
            <Text style={[TYPE.caption, TYPE.tabular, { color: colors.textSecondary }]}>
              Schema v{preview.schemaVersion} · {preview.poolsCount} pools · {preview.transactionsCount} transactions · {preview.transfersCount} transfers · {preview.billsCount} bills · {preview.presetsCount} presets
            </Text>
            <Text style={[TYPE.caption, { color: colors.warning }]}>
              Restoring replaces current local data atomically. Create a fresh backup first if unsure.
            </Text>
            <View style={{ flexDirection: 'row', gap: SPACE.sm }}>
              <PrimaryButton label="Cancel" variant="secondary" onPress={() => setPreview(null)} style={{ flex: 1 }} />
              <PrimaryButton label="Restore" variant="danger" onPress={confirmRestore} loading={busy} style={{ flex: 1 }} />
            </View>
          </SurfaceGroup>
        ) : null}

        <View style={{ gap: SPACE.sm }}>
          <SectionLabel title={`LOCAL SNAPSHOTS (${files.length})`} />
          {files.length > 0 ? (
            <Field
              placeholder="Passphrase (only if backup is encrypted)"
              value={restorePassphrase}
              onChangeText={setRestorePassphrase}
              secureTextEntry
            />
          ) : null}
          <SurfaceGroup>
            {files.length === 0 ? (
              <View style={{ padding: SPACE.lg }}>
                <Text style={[TYPE.body, { color: colors.textMuted }]}>
                  No backups saved yet on this device.
                </Text>
              </View>
            ) : (
              files.map((f, idx) => (
                <React.Fragment key={f.fileUri}>
                  {idx > 0 ? <Divider inset={16} /> : null}
                  <Pressable
                    onPress={() => void handlePreview(f.fileUri)}
                    style={({ pressed }) => [
                      styles.fileRow,
                      { backgroundColor: pressed ? colors.surfacePressed : 'transparent' },
                    ]}
                  >
                    <Ionicons name="document-text-outline" size={20} color={colors.accent} />
                    <Text style={[TYPE.caption, TYPE.tabular, { color: colors.textPrimary, flex: 1 }]} numberOfLines={1}>
                      {f.fileName}
                    </Text>
                    <Text style={[TYPE.label, { color: colors.accent }]}>Preview</Text>
                  </Pressable>
                </React.Fragment>
              ))
            )}
          </SurfaceGroup>
        </View>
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
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: SPACE.md,
    borderRadius: 12,
  },
  fileRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: SPACE.lg,
    paddingVertical: 14,
    gap: 10,
  },
});
