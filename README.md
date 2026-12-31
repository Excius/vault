# Vault

Offline-first, Android-first pool-based personal money management application rebuilt from the ground up with **Expo SDK 58**, **React Native 0.88**, **TypeScript (strict mode)**, **Expo Router**, **Expo SQLite**, **Zustand**, **Zod**, and `react-native-svg`.

> **I receive money → I allocate it into pools → I spend from those pools → I track everything → My remaining money accumulates.**

## Core Principles

- **Manual control:** Nothing moves automatically — income, allocations, transfers, expenses, refunds, bill payments, and rollovers all require explicit user confirmation.
- **Exact integer paise accounting:** Zero floating-point math for money; Indian Rupee display formatting (`₹1,26,000.50`).
- **Canonical invariant:** `totalBalance = unallocatedBalance + sum(pool.availableBalance)` derived deterministically from committed ledger records.
- **Offline-first & private:** All data stays on-device in SQLite (`vault_v2.db`). No backend, login, ads, or analytics.

## Screens & Flows

1. **Home** — Unboxed balance hero, proportional allocation strip, Unallocated vs. In Pools split, manual actions (`Income`, `Expense`, `Allocate`, `Transfer`), upcoming bills, recent activity.
2. **Pools** — Active & archived purpose pools (starter: **Savings**, **Bills**, **Lifestyle**, all editable using the same domain model), custom icons/colors, targets, rollover policies, pool detail history.
3. **Ledger** — Searchable, filterable chronological history grouped by month with distinct signs for income, expenses, refunds, allocations, transfers, and corrections.
4. **Bills** — Upcoming, overdue, and paid views; recurring schedule generation (never auto-pays); mark paid by recording or linking an actual expense without double-counting.
5. **Insights** — 6-month Income vs. Spending bar chart, spending by pool/category, pool balance history, recurring monthly bill total (allocations explicitly excluded from spending).
6. **Guided Flows** — Manual Entry (with override protection), Allocate (mixed `₹`/`%`, saved presets, transparent Bills recommendation), Transfer (live before/after preview), and idempotent Month-End Review.
7. **Settings** — System/Light/Dark themes, Allocation Presets, Categories, App Lock (salted iterated SHA-256 PIN + Biometrics + lockout throttling), local checksum-verified Backup & previewed Restore, and local Bill reminders.

## Verification

```bash
npm run typecheck
npm test
```

## Documentation

- [Architecture](docs/ARCHITECTURE.md)
- [Backup & Recovery](docs/BACKUP.md)
- [Installation & Build](docs/INSTALL.md)
