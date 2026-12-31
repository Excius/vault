# Vault Architecture (Ground-Up Rebuild — Schema v1, `vault_v2.db`)

Vault uses a clean, feature-oriented separation of concerns:

```text
src/
├── domain/        Pure TypeScript business rules (zero React / SQLite imports)
├── persistence/   SqlDatabase interface, Expo SQLite adapter, DDL, typed repos
├── application/   Zod-validated atomic use-cases & screen selectors
├── state/         Lightweight Zustand store (hydrated snapshot, theme, lock state)
├── services/      Device capabilities (security, notifications, local backup/restore)
├── design/        Quiet Ledger tokens (Light & Dark), ThemeProvider, reusable primitives
└── app/           Expo Router screens (5 tabs + focused modal flows + settings)
```

## Canonical Accounting Model

- All monetary values are integer **paise** (`1 INR = 100 paise`).
- `unallocatedBalance` is a first-class concept (not a special fake pool).
- Balances are derived directly from `transactions` (non-deleted) and `pool_transfers` — no cached balance columns that can drift:
  - `totalBalance = unallocatedBalance + sum(pool.availableBalance)`
- Allocations, deallocations, pool transfers, and rollovers never change `totalBalance` and never count as income or spending.
- Soft-deletes and edits write entries to `transaction_audit`.
- Every multi-record command executes inside `withExclusiveTransactionAsync` and validates `idempotency_key` to protect against partial writes and duplicate taps.

## SQLite Database (`vault_v2.db`)

Opened under a dedicated filename so any legacy `vault.db` on a test device is never overwritten or corrupted.

Tables (Schema v1):
- `schema_migrations`
- `pools` & `pool_categories`
- `categories`
- `transactions` & `transaction_audit`
- `pool_transfers` (with unique `rollover_action_key` for idempotent month-end reviews)
- `allocation_presets`
- `bill_definitions` & `bill_instances` (unique `linked_transaction_id` prevents double-counting)
- `month_reviews`
- `app_settings`
- `backup_metadata`

## Starter Pools (Editable, Non-Special-Case)

Seeded once on fresh install:
- **Savings** (`accumulate`)
- **Bills** (`accumulate`, linked to rent/utilities/internet/subscriptions)
- **Lifestyle** (`return_remainder`)
