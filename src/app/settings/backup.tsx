import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { showDialog } from '../../design/components/ConfirmDialog';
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
  createAndExportBackupToFolder,
  createVerifiedBackup,
  deleteLocalBackupFile,
  exportBackupToPickedFolder,
  listLocalBackupFiles,
  pickExternalBackupFile,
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

  async function handleCreateLocal() {
    if (!db) return;
    setBusy(true);
    setError(null);
    setStatusMsg(null);
    try {
      const result = await createVerifiedBackup(db, { passphrase });
      await refresh();
      await reloadFiles();
      setStatusMsg(
        `Saved in Vault (${result.metadata.recordCount} records, checksum ${result.metadata.checksumSha256.slice(0, 8)}…). Tap the folder icon below to copy it to Downloads or Drive.`
      );
      setPassphrase('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Backup failed.');
    } finally {
      setBusy(false);
    }
  }

  async function handleCreateAndExport() {
    if (!db) return;
    setBusy(true);
    setError(null);
    setStatusMsg(null);
    try {
      const result = await createAndExportBackupToFolder(db, { passphrase });
      await refresh();
      await reloadFiles();
      setStatusMsg(
        `Verified backup saved to "${result.folderName}" (${result.metadata.recordCount} records).`
      );
      setPassphrase('');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Export canceled.';
      if (!msg.toLowerCase().includes('cancel')) {
        setError(msg);
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleExportExisting(fileUri: string, fileName: string) {
    setError(null);
    setStatusMsg(null);
    try {
      const res = await exportBackupToPickedFolder(fileUri, fileName);
      if (res.saved) {
        setStatusMsg(`Copied "${fileName}" to "${res.folderName}".`);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Export canceled.';
      if (!msg.toLowerCase().includes('cancel')) {
        setError(msg);
      }
    }
  }

  async function handlePreview(fileUri: string, fileName: string) {
    setError(null);
    setStatusMsg(null);
    try {
      const p = await previewBackupFile(fileUri, restorePassphrase || undefined, fileName);
      setPreview(p);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not verify backup file.');
    }
  }

  async function handlePickExternalRestore() {
    setError(null);
    setStatusMsg(null);
    try {
      const picked = await pickExternalBackupFile();
      if (!picked) return;
      const p = await previewBackupFile(picked.fileUri, restorePassphrase || undefined, picked.fileName);
      setPreview(p);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not read selected backup file.');
    }
  }

  function confirmDeleteSnapshot(fileUri: string, fileName: string) {
    showDialog({
      title: 'Delete snapshot?',
      message: `Removes "${fileName}" from Vault's local storage. Any copies exported to Downloads or Drive are untouched.`,
      tone: 'danger',
      icon: 'trash-outline',
      confirmLabel: 'Delete',
      onConfirm: async () => {
        try {
          deleteLocalBackupFile(fileUri);
          if (preview?.fileUri === fileUri) {
            setPreview(null);
          }
          await reloadFiles();
          setStatusMsg(`Deleted "${fileName}".`);
        } catch (err) {
          setError(err instanceof Error ? err.message : 'Unable to delete snapshot.');
        }
      },
    });
  }

  function confirmRestore() {
    if (!db || !preview) return;
    showDialog({
      title: 'Overwrite current data?',
      message: `Restoring atomically replaces all current pools, transactions, transfers, bills, and settings with ${preview.recordCount} verified records from ${preview.createdAt.slice(0, 10)}.`,
      tone: 'danger',
      icon: 'refresh-outline',
      confirmLabel: 'Restore',
      onConfirm: async () => {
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
    });
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['bottom']}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <SurfaceGroup style={{ padding: SPACE.lg, gap: SPACE.sm }}>
          <StatusPill label="Verified offline backups" icon="shield-checkmark-outline" tone="accent" />
          <Text style={[TYPE.body, { color: colors.textSecondary }]}>
            Snapshots include a schema version and SHA-256 integrity checksum. Save them inside Vault or export a copy directly to Downloads, Documents, or any Drive folder on your phone.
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
              label="Save backup to folder / Drive"
              icon="folder-open-outline"
              onPress={() => void handleCreateAndExport()}
              loading={busy}
            />
            <PrimaryButton
              label="Save inside Vault only"
              icon="download-outline"
              variant="secondary"
              onPress={() => void handleCreateLocal()}
              disabled={busy}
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
              Schema v{preview.schemaVersion} · {preview.poolsCount} pools · {preview.transactionsCount} transactions · {preview.transfersCount} transfers · {preview.billsCount} bills
            </Text>
            <Text style={[TYPE.caption, { color: colors.warning }]}>
              Restoring replaces current local data atomically. Save a fresh backup first if unsure.
            </Text>
            <View style={{ flexDirection: 'row', gap: SPACE.sm }}>
              <PrimaryButton label="Cancel" variant="secondary" onPress={() => setPreview(null)} style={{ flex: 1 }} />
              <PrimaryButton label="Restore" variant="danger" onPress={confirmRestore} loading={busy} style={{ flex: 1 }} />
            </View>
          </SurfaceGroup>
        ) : null}

        <View style={{ gap: SPACE.sm }}>
          <SectionLabel title="RESTORE FROM FILE" />
          <Field
            placeholder="Passphrase (only if backup is encrypted)"
            value={restorePassphrase}
            onChangeText={setRestorePassphrase}
            secureTextEntry
          />
          <PrimaryButton
            label="Pick backup file from Downloads / Drive"
            icon="document-attach-outline"
            variant="secondary"
            onPress={() => void handlePickExternalRestore()}
          />
        </View>

        <View style={{ gap: SPACE.sm }}>
          <SectionLabel title={`LOCAL SNAPSHOTS (${files.length})`} />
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
                  <View style={styles.fileRow}>
                    <Ionicons name="document-text-outline" size={20} color={colors.accent} />
                    <Text style={[TYPE.caption, TYPE.tabular, { color: colors.textPrimary, flex: 1 }]} numberOfLines={1}>
                      {f.fileName}
                    </Text>
                    <Pressable
                      onPress={() => void handleExportExisting(f.fileUri, f.fileName)}
                      hitSlop={8}
                      style={{ paddingHorizontal: 6 }}
                      accessibilityLabel={`Export ${f.fileName} to folder`}
                    >
                      <Ionicons name="folder-open-outline" size={18} color={colors.textSecondary} />
                    </Pressable>
                    <Pressable
                      onPress={() => void handlePreview(f.fileUri, f.fileName)}
                      hitSlop={8}
                    >
                      <Text style={[TYPE.label, { color: colors.accent }]}>Preview</Text>
                    </Pressable>
                    <Pressable
                      onPress={() => confirmDeleteSnapshot(f.fileUri, f.fileName)}
                      hitSlop={8}
                      style={{ paddingLeft: 4 }}
                      accessibilityLabel={`Delete ${f.fileName}`}
                    >
                      <Ionicons name="trash-outline" size={18} color={colors.expense} />
                    </Pressable>
                  </View>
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
