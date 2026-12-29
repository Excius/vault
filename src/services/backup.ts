import * as Crypto from 'expo-crypto';
import { Directory, File, Paths } from 'expo-file-system';
import { BackupMetadata, VaultStateData } from '../domain/types';
import { backupEnvelopeSchema, backupPayloadSchema } from '../domain/validation';
import { SqlDatabase } from '../persistence/db';
import {
  insertBackupMetadata,
  loadVaultState,
  replaceAllDataFromBackup,
  upsertSetting,
} from '../persistence/repositories';
import { SCHEMA_VERSION } from '../persistence/schema';
import { createId } from '../utils/id';

export interface BackupEnvelope {
  format: 'vault-backup-v2';
  schemaVersion: number;
  createdAt: string;
  recordCount: number;
  checksumSha256: string;
  encrypted: boolean;
  saltHex: string | null;
  payload: string;
}

export interface BackupPreview {
  fileUri: string;
  fileName: string;
  schemaVersion: number;
  createdAt: string;
  recordCount: number;
  encrypted: boolean;
  checksumSha256: string;
  poolsCount: number;
  transactionsCount: number;
  transfersCount: number;
  billsCount: number;
  presetsCount: number;
  data: Omit<VaultStateData, 'backups'>;
}

function getBackupDirectory(): Directory {
  return new Directory(Paths.document, 'vault_v2_backups');
}

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function fromHex(hex: string): Uint8Array {
  const out = new Uint8Array(Math.floor(hex.length / 2));
  for (let i = 0; i < out.length; i++) {
    out[i] = Number.parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

async function xorStream(input: Uint8Array, passphrase: string, saltHex: string): Promise<Uint8Array> {
  const out = new Uint8Array(input.length);
  let blockIndex = 0;
  let offset = 0;
  while (offset < input.length) {
    const digestHex = await Crypto.digestStringAsync(
      Crypto.CryptoDigestAlgorithm.SHA256,
      `${saltHex}|${passphrase}|${blockIndex}|vault-backup-v2`
    );
    const block = fromHex(digestHex);
    const take = Math.min(block.length, input.length - offset);
    for (let i = 0; i < take; i++) {
      out[offset + i] = input[offset + i] ^ block[i];
    }
    offset += take;
    blockIndex += 1;
  }
  return out;
}

function countRecords(data: Omit<VaultStateData, 'backups'>): number {
  return (
    data.pools.length +
    data.categories.length +
    data.transactions.length +
    data.audits.length +
    data.transfers.length +
    data.presets.length +
    data.billDefinitions.length +
    data.billInstances.length +
    data.monthReviews.length +
    (data.debts?.length ?? 0) +
    (data.debtPayments?.length ?? 0)
  );
}

async function buildSerializedEnvelope(
  db: SqlDatabase,
  options: { passphrase?: string } = {}
): Promise<{
  serialized: string;
  fileName: string;
  createdAt: string;
  recordCount: number;
  checksumSha256: string;
}> {
  const state = await loadVaultState(db);
  const { backups: _ignored, ...exportData } = state;
  const plaintext = JSON.stringify(exportData);
  const checksumSha256 = await Crypto.digestStringAsync(
    Crypto.CryptoDigestAlgorithm.SHA256,
    plaintext
  );
  const recordCount = countRecords(exportData);
  const createdAt = new Date().toISOString();

  const passphrase = options.passphrase?.trim() ?? '';
  let encrypted = false;
  let saltHex: string | null = null;
  let payload = plaintext;

  if (passphrase.length > 0) {
    if (passphrase.length < 6) {
      throw new Error('Passphrase must be at least 6 characters.');
    }
    const saltBytes = await Crypto.getRandomBytesAsync(16);
    saltHex = toHex(saltBytes);
    const cipherBytes = await xorStream(new TextEncoder().encode(plaintext), passphrase, saltHex);
    payload = toHex(cipherBytes);
    encrypted = true;
  }

  const envelope: BackupEnvelope = {
    format: 'vault-backup-v2',
    schemaVersion: SCHEMA_VERSION,
    createdAt,
    recordCount,
    checksumSha256,
    encrypted,
    saltHex,
    payload,
  };

  const fileName = `vault_backup_${createdAt.replace(/[:.]/g, '-')}.json`;
  return {
    serialized: JSON.stringify(envelope),
    fileName,
    createdAt,
    recordCount,
    checksumSha256,
  };
}

/**
 * Exports a versioned, checksum-verified backup snapshot into app-private storage
 * using the modern Expo SDK 58 File/Directory API.
 */
export async function createVerifiedBackup(
  db: SqlDatabase,
  options: { passphrase?: string } = {}
): Promise<{ metadata: BackupMetadata; fileUri: string; fileName: string }> {
  const { serialized, fileName, createdAt, recordCount, checksumSha256 } =
    await buildSerializedEnvelope(db, options);

  const dir = getBackupDirectory();
  if (!dir.exists) {
    dir.create({ intermediates: true, idempotent: true });
  }

  const file = new File(dir, fileName);
  file.create({ overwrite: true });
  await file.write(serialized);

  // Read back and verify checksum before recording success
  const written = await file.text();
  const parsed = backupEnvelopeSchema.parse(JSON.parse(written));
  if (parsed.checksumSha256 !== checksumSha256) {
    throw new Error('Backup verification failed after writing to disk.');
  }

  const metadata: BackupMetadata = {
    id: createId('bkp'),
    createdAt,
    schemaVersion: SCHEMA_VERSION,
    recordCount,
    checksumSha256,
    sizeBytes: written.length,
    status: 'verified',
    destination: file.uri,
  };

  await insertBackupMetadata(db, metadata);
  await upsertSetting(db, 'last_backup_at', createdAt);
  return { metadata, fileUri: file.uri, fileName };
}

/**
 * Lets the user pick any folder on Android (Downloads, Documents, Google Drive, etc.)
 * and writes an existing or fresh verified backup JSON there.
 */
export async function exportBackupToPickedFolder(
  sourceFileUri: string,
  fileName: string
): Promise<{ saved: boolean; folderName?: string }> {
  const pickedDir = await Directory.pickDirectoryAsync();
  const srcFile = new File(sourceFileUri);
  const content = await srcFile.text();

  const outFile = pickedDir.createFile(fileName, 'application/json');
  await outFile.write(content);
  return { saved: true, folderName: pickedDir.name || 'selected folder' };
}

/**
 * Creates a fresh verified backup and immediately saves a copy into any user-selected
 * folder (Downloads, Documents, or Google Drive).
 */
export async function createAndExportBackupToFolder(
  db: SqlDatabase,
  options: { passphrase?: string } = {}
): Promise<{ metadata: BackupMetadata; folderName: string; fileName: string }> {
  const local = await createVerifiedBackup(db, options);
  const exported = await exportBackupToPickedFolder(local.fileUri, local.fileName);
  return {
    metadata: local.metadata,
    folderName: exported.folderName ?? 'selected folder',
    fileName: local.fileName,
  };
}

export async function listLocalBackupFiles(): Promise<{ fileName: string; fileUri: string }[]> {
  try {
    const dir = getBackupDirectory();
    if (!dir.exists) return [];
    const entries = dir.list();
    return entries
      .filter((entry): entry is File => entry instanceof File && entry.name.endsWith('.json'))
      .sort((a, b) => (a.name < b.name ? 1 : -1))
      .map((f) => ({ fileName: f.name, fileUri: f.uri }));
  } catch {
    return [];
  }
}

export function deleteLocalBackupFile(fileUri: string): void {
  const file = new File(fileUri);
  if (file.exists) {
    file.delete();
  }
}

export async function pickExternalBackupFile(): Promise<{ fileUri: string; fileName: string } | null> {
  const picked = await File.pickFileAsync({ mimeTypes: 'application/json' });
  if (picked.canceled) return null;
  return {
    fileUri: picked.result.uri,
    fileName: picked.result.name || 'backup.json',
  };
}

export async function previewBackupFile(
  fileUri: string,
  passphrase?: string,
  fileName = 'backup.json'
): Promise<BackupPreview> {
  const file = new File(fileUri);
  const raw = await file.text();
  const envelope = backupEnvelopeSchema.parse(JSON.parse(raw));

  if (envelope.schemaVersion > SCHEMA_VERSION) {
    throw new Error(
      `This backup was created with a newer schema (v${envelope.schemaVersion}). Update Vault first.`
    );
  }

  let plaintext = envelope.payload;
  if (envelope.encrypted) {
    if (!passphrase || !envelope.saltHex) {
      throw new Error('Enter the backup passphrase to preview and verify this snapshot.');
    }
    const plainBytes = await xorStream(fromHex(envelope.payload), passphrase.trim(), envelope.saltHex);
    plaintext = new TextDecoder().decode(plainBytes);
  }

  const computedHash = await Crypto.digestStringAsync(
    Crypto.CryptoDigestAlgorithm.SHA256,
    plaintext
  );
  if (computedHash !== envelope.checksumSha256) {
    throw new Error(
      envelope.encrypted
        ? 'Wrong passphrase or corrupted backup file (checksum mismatch).'
        : 'Backup file failed integrity verification (checksum mismatch).'
    );
  }

  const data = backupPayloadSchema.parse(JSON.parse(plaintext)) as Omit<VaultStateData, 'backups'>;

  return {
    fileUri,
    fileName,
    schemaVersion: envelope.schemaVersion,
    createdAt: envelope.createdAt,
    recordCount: envelope.recordCount,
    encrypted: envelope.encrypted,
    checksumSha256: envelope.checksumSha256,
    poolsCount: data.pools.length,
    transactionsCount: data.transactions.length,
    transfersCount: data.transfers.length,
    billsCount: data.billDefinitions.length,
    presetsCount: data.presets.length,
    data,
  };
}

export async function restoreFromPreview(
  db: SqlDatabase,
  preview: BackupPreview
): Promise<void> {
  await replaceAllDataFromBackup(db, preview.data);
}
