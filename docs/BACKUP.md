# Backup & Recovery Guide

Vault enforces **explicit user-initiated backups**. There are **no automatic background uploads** and **no plaintext backups**.

## What Works Today

- **Local Encrypted Snapshots** (`src/services/backup.ts`): Exports all SQLite tables as a versioned JSON snapshot, computes a SHA-256 integrity checksum, encrypts the payload using a random per-backup salt and user-supplied recovery passphrase (min 8 characters), and stores the envelope in app-private storage.
- **48-Hour Reminder Notification** (`src/services/notifications.ts`): Schedules a repeating ~48-hour local notification reminding you to open the Backup screen and tap **Back up now**. Respects the "Hide Sensitive Notifications" toggle.
- **Honest Status Reporting**: Google Drive sync is explicitly marked **Not Configured** until you provide your own Google Cloud OAuth credentials. No fake/simulated upload is performed.

## Enabling Google Drive `appDataFolder` Sync

1. Create a project in [Google Cloud Console](https://console.cloud.google.com/).
2. Enable the **Google Drive API**.
3. Configure the **OAuth Consent Screen** with the restricted app-specific scope:
   - `https://www.googleapis.com/auth/drive.appdata`
4. Create an **Android OAuth 2.0 Client ID** matching:
   - Package name: `com.vault.app`
   - SHA-1 fingerprint of your debug/release signing keystore.
5. Add the OAuth client configuration in a dedicated build config and integrate the Google Drive REST upload/download endpoints targeting `spaces=appDataFolder`.
6. Upgrade the local encryption layer to native **AES-256-GCM** (with PBKDF2/Argon2 key derivation) before uploading snapshots to cloud storage.

## Recovery Key Best Practices

- Store your backup recovery passphrase **outside** your phone (e.g., password manager or offline paper copy).
- Losing the recovery passphrase means encrypted snapshots cannot be decrypted.
