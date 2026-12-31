import * as Crypto from 'expo-crypto';
import * as LocalAuthentication from 'expo-local-authentication';
import * as SecureStore from 'expo-secure-store';

const PIN_HASH_KEY = 'vault_v2_pin_hash';
const PIN_SALT_KEY = 'vault_v2_pin_salt';
const FAILED_ATTEMPTS_KEY = 'vault_v2_pin_attempts';
const LOCKOUT_UNTIL_KEY = 'vault_v2_pin_lockout_until';

const HASH_ROUNDS = 400;
const MAX_FREE_ATTEMPTS = 5;
const LOCKOUT_MS = 30_000; // 30s escalating cooldown after 5 wrong PINs

/**
 * Computes a salted, multi-round SHA-256 hash.
 * Raw PINs are NEVER persisted anywhere on disk or logged.
 */
async function derivePinHash(pin: string, saltHex: string): Promise<string> {
  let state = `${saltHex}|${pin}|vault-v2-pin`;
  for (let i = 0; i < HASH_ROUNDS; i++) {
    state = await Crypto.digestStringAsync(
      Crypto.CryptoDigestAlgorithm.SHA256,
      `${state}|${i}`
    );
  }
  return state;
}

function constantTimeEquals(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export async function isPinSet(): Promise<boolean> {
  const hash = await SecureStore.getItemAsync(PIN_HASH_KEY);
  return Boolean(hash);
}

export async function savePin(pin: string): Promise<void> {
  if (!/^\d{4,6}$/.test(pin)) {
    throw new Error('PIN must be 4 to 6 digits.');
  }
  const saltBytes = await Crypto.getRandomBytesAsync(16);
  const saltHex = Array.from(saltBytes, (b) => b.toString(16).padStart(2, '0')).join('');
  const hash = await derivePinHash(pin, saltHex);

  const opts: SecureStore.SecureStoreOptions = {
    keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
  };
  await SecureStore.setItemAsync(PIN_SALT_KEY, saltHex, opts);
  await SecureStore.setItemAsync(PIN_HASH_KEY, hash, opts);
  await SecureStore.deleteItemAsync(FAILED_ATTEMPTS_KEY);
  await SecureStore.deleteItemAsync(LOCKOUT_UNTIL_KEY);
}

export async function removePin(): Promise<void> {
  await SecureStore.deleteItemAsync(PIN_HASH_KEY);
  await SecureStore.deleteItemAsync(PIN_SALT_KEY);
  await SecureStore.deleteItemAsync(FAILED_ATTEMPTS_KEY);
  await SecureStore.deleteItemAsync(LOCKOUT_UNTIL_KEY);
}

export async function getPinLockoutRemainingSeconds(): Promise<number> {
  const raw = await SecureStore.getItemAsync(LOCKOUT_UNTIL_KEY);
  if (!raw) return 0;
  const until = Number.parseInt(raw, 10);
  if (!Number.isFinite(until)) return 0;
  const diff = until - Date.now();
  return diff > 0 ? Math.ceil(diff / 1000) : 0;
}

export async function verifyPin(
  pin: string
): Promise<{ ok: boolean; lockoutSeconds: number; attemptsLeft: number }> {
  const remaining = await getPinLockoutRemainingSeconds();
  if (remaining > 0) {
    return { ok: false, lockoutSeconds: remaining, attemptsLeft: 0 };
  }

  const saltHex = await SecureStore.getItemAsync(PIN_SALT_KEY);
  const storedHash = await SecureStore.getItemAsync(PIN_HASH_KEY);
  if (!saltHex || !storedHash) {
    return { ok: false, lockoutSeconds: 0, attemptsLeft: 0 };
  }

  const candidate = await derivePinHash(pin, saltHex);
  if (constantTimeEquals(candidate, storedHash)) {
    await SecureStore.deleteItemAsync(FAILED_ATTEMPTS_KEY);
    await SecureStore.deleteItemAsync(LOCKOUT_UNTIL_KEY);
    return { ok: true, lockoutSeconds: 0, attemptsLeft: MAX_FREE_ATTEMPTS };
  }

  const prev = Number.parseInt((await SecureStore.getItemAsync(FAILED_ATTEMPTS_KEY)) ?? '0', 10) || 0;
  const next = prev + 1;

  if (next >= MAX_FREE_ATTEMPTS) {
    const multiplier = Math.min(8, next - MAX_FREE_ATTEMPTS + 1);
    const lockoutMs = LOCKOUT_MS * multiplier;
    await SecureStore.setItemAsync(FAILED_ATTEMPTS_KEY, String(next));
    await SecureStore.setItemAsync(LOCKOUT_UNTIL_KEY, String(Date.now() + lockoutMs));
    return { ok: false, lockoutSeconds: Math.ceil(lockoutMs / 1000), attemptsLeft: 0 };
  }

  await SecureStore.setItemAsync(FAILED_ATTEMPTS_KEY, String(next));
  return { ok: false, lockoutSeconds: 0, attemptsLeft: MAX_FREE_ATTEMPTS - next };
}

export async function getBiometricAvailability(): Promise<{
  hasHardware: boolean;
  isEnrolled: boolean;
  available: boolean;
}> {
  try {
    const hasHardware = await LocalAuthentication.hasHardwareAsync();
    const isEnrolled = await LocalAuthentication.isEnrolledAsync();
    return { hasHardware, isEnrolled, available: hasHardware && isEnrolled };
  } catch {
    return { hasHardware: false, isEnrolled: false, available: false };
  }
}

export async function promptBiometricUnlock(): Promise<boolean> {
  try {
    const result = await LocalAuthentication.authenticateAsync({
      promptMessage: 'Unlock Vault',
      cancelLabel: 'Use PIN',
      disableDeviceFallback: true,
    });
    return result.success;
  } catch {
    return false;
  }
}
