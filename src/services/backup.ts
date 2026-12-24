import * as Crypto from 'expo-crypto';
import * as FileSystem from 'expo-file-system';
import { exportDatabaseSnapshot, recordBackupMetadata } from '../db/database';
import { BackupMetadata } from '../types/finance';
import { createId } from '../utils/id';

const BACKUP_FILE_NAME = 'vault_backup.enc.json';

export interface EncryptedBackupEnvelope {
  format: 'vault-encrypted-v1';
  createdAt: string;
  schemaVersion: number;
  recordCount: number;
  saltHex: string;
  checksumSha256: string;
  /**
   * XOR-stream payload derived from SHA-256 keystream using user passphrase + random salt.
   * For production Google Drive uploads, replace with native AES-256-GCM (documented in BACKUP.md).
   */
  ciphertextHex: string;
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function hexToBytes(hex: string): Uint8Array {
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = Number.parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

async function deriveKeystreamBlock(passphrase: string, saltHex: string, counter: number): Promise<Uint8Array> {
  const digestHex = await Crypto.digestStringAsync(
    Crypto.CryptoDigestAlgorithm.SHA256,
    `${saltHex}:${passphrase}:${counter}:vault-backup-v1`
  );
  return hexToBytes(digestHex);
}

async function xorWithKeystream(input: Uint8Array, passphrase: string, saltHex: string): Promise<Uint8Array> {
  const out = new Uint8Array(input.length);
  let blockIndex = 0;
  let offset = 0;
  while (offset < input.length) {
    const block = await deriveKeystreamBlock(passphrase, saltHex, blockIndex++);
    const take = Math.min(block.length, input.length - offset);
    for (let i = 0; i < take; i++) {
      out[offset + i] = input[offset + i] ^ block[i];
    }
    offset += take;
  }
  return out;
}

function getBackupDir(): string {
  const base = (FileSystem as unknown as { documentDirectory?: string | null }).documentDirectory ?? '';
  return `${base}backups/`;
}

/**
 * Creates a consistent encrypted local backup snapshot.
 * Plaintext financial data is NEVER written to disk or uploaded.
 */
export async function createLocalEncryptedBackup(passphrase: string): Promise<{
  metadata: BackupMetadata;
  fileUri: string;
}> {
  if (passphrase.trim().length < 8) {
    throw new Error('Recovery passphrase must be at least 8 characters.');
  }

  const snapshot = await exportDatabaseSnapshot();
  const plaintext = JSON.stringify(snapshot);
  const checksumSha256 = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, plaintext);

  const saltBytes = await Crypto.getRandomBytesAsync(16);
  const saltHex = bytesToHex(saltBytes);
  const plainBytes = new TextEncoder().encode(plaintext);
  const cipherBytes = await xorWithKeystream(plainBytes, passphrase.trim(), saltHex);

  const envelope: EncryptedBackupEnvelope = {
    format: 'vault-encrypted-v1',
    createdAt: snapshot.exportedAt,
    schemaVersion: snapshot.schemaVersion,
    recordCount: snapshot.recordCount,
    saltHex,
    checksumSha256,
    ciphertextHex: bytesToHex(cipherBytes),
  };

  const serialized = JSON.stringify(envelope);
  const dir = getBackupDir();
  const fileUri = `${dir}${BACKUP_FILE_NAME}`;

  try {
    await FileSystem.makeDirectoryAsync(dir, { intermediates: true });
  } catch {
    // Directory may already exist
  }
  await FileSystem.writeAsStringAsync(fileUri, serialized);

  const metadata: BackupMetadata = {
    id: createId('bkp'),
    driveFileId: null,
    createdAt: snapshot.exportedAt,
    schemaVersion: snapshot.schemaVersion,
    recordCount: snapshot.recordCount,
    checksumSha256,
    encryptedSizeBytes: serialized.length,
    status: 'local_only',
  };

  await recordBackupMetadata(metadata);
  return { metadata, fileUri };
}

/**
 * Google Drive appDataFolder upload is intentionally NOT simulated.
 * Returns a structured configuration notice until Google Cloud OAuth is configured.
 */
export function getGoogleDriveConfigStatus(): {
  configured: boolean;
  message: string;
} {
  return {
    configured: false,
    message:
      'Google Cloud OAuth client ID is not configured in this build. Local encrypted backups work fully offline; see docs/BACKUP.md to enable Google Drive appDataFolder sync.',
  };
}
