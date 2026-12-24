import * as Crypto from 'expo-crypto';
import * as LocalAuthentication from 'expo-local-authentication';
import * as SecureStore from 'expo-secure-store';

const PIN_HASH_KEY = 'vault_pin_hash_v1';
const PIN_SALT_KEY = 'vault_pin_salt_v1';
const BACKUP_KEY_KEY = 'vault_backup_key_v1';

/**
 * Hashes a PIN with a per-device random salt using SHA-256 (multiple stretching rounds).
 * PINs are NEVER stored in plaintext.
 */
async function hashPinWithSalt(pin: string, salt: string): Promise<string> {
  let digest = `${salt}:${pin}:vault-v1`;
  for (let i = 0; i < 64; i++) {
    digest = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, digest);
  }
  return digest;
}

export async function isPinConfigured(): Promise<boolean> {
  const hash = await SecureStore.getItemAsync(PIN_HASH_KEY);
  return Boolean(hash);
}

export async function setPin(pin: string): Promise<void> {
  if (!/^\d{4,6}$/.test(pin)) {
    throw new Error('PIN must be 4 to 6 digits.');
  }
  const randomBytes = await Crypto.getRandomBytesAsync(16);
  const salt = Array.from(randomBytes, (b) => b.toString(16).padStart(2, '0')).join('');
  const hash = await hashPinWithSalt(pin, salt);

  await SecureStore.setItemAsync(PIN_SALT_KEY, salt, {
    keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
  });
  await SecureStore.setItemAsync(PIN_HASH_KEY, hash, {
    keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
  });
}

export async function verifyPin(pin: string): Promise<boolean> {
  const salt = await SecureStore.getItemAsync(PIN_SALT_KEY);
  const storedHash = await SecureStore.getItemAsync(PIN_HASH_KEY);
  if (!salt || !storedHash) return false;
  const candidate = await hashPinWithSalt(pin, salt);
  return constantTimeEqual(candidate, storedHash);
}

export async function clearPin(): Promise<void> {
  await SecureStore.deleteItemAsync(PIN_HASH_KEY);
  await SecureStore.deleteItemAsync(PIN_SALT_KEY);
}

function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export async function getBiometricSupport(): Promise<{
  hasHardware: boolean;
  isEnrolled: boolean;
  supported: boolean;
}> {
  try {
    const hasHardware = await LocalAuthentication.hasHardwareAsync();
    const isEnrolled = await LocalAuthentication.isEnrolledAsync();
    return { hasHardware, isEnrolled, supported: hasHardware && isEnrolled };
  } catch {
    return { hasHardware: false, isEnrolled: false, supported: false };
  }
}

export async function authenticateWithBiometrics(promptMessage = 'Unlock Vault'): Promise<boolean> {
  try {
    const result = await LocalAuthentication.authenticateAsync({
      promptMessage,
      fallbackLabel: 'Use PIN',
      cancelLabel: 'Cancel',
      disableDeviceFallback: true,
    });
    return result.success;
  } catch {
    return false;
  }
}

/**
 * Generates or retrieves the device's backup encryption passphrase.
 * Users should also store a recovery copy outside the device.
 */
export async function getOrCreateBackupKey(): Promise<string> {
  const existing = await SecureStore.getItemAsync(BACKUP_KEY_KEY);
  if (existing) return existing;
  const bytes = await Crypto.getRandomBytesAsync(32);
  const key = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  await SecureStore.setItemAsync(BACKUP_KEY_KEY, key, {
    keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
  });
  return key;
}
