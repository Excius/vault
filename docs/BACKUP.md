# Backup & Recovery Guide

Vault enforces **explicit, user-initiated, local offline backups** (`src/services/backup.ts`). No background uploads or cloud sync are performed.

## Capabilities

- **Versioned Snapshots:** Exports all domain tables as a `vault-backup-v2` envelope with `schemaVersion`, `recordCount`, and `SHA-256` integrity checksum.
- **Read-Back Verification:** Reads the saved file back from app-private storage and verifies its checksum before recording success.
- **Optional Passphrase Protection:** Supports a user-supplied passphrase (min 6 characters) using a salted SHA-256 XOR stream. *(Note: native AES-256-GCM encryption is recommended before uploading backups to any external cloud service.)*
- **Preview & Atomic Restore:** Verifies schema compatibility and checksum before displaying a preview (date, record counts, overwrite warning). Restore runs inside a single exclusive SQLite transaction so failures roll back completely.

## Limitations

- Google Drive backup is **not configured** in this build and is never simulated.
- Backups stored in app-private storage may be deleted if the app is uninstalled without copying them out.
