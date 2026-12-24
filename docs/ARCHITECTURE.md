# Vault Architecture (v2 — Three-Layer Wealth System)

Vault is an offline-first, Android-first personal financial management and wealth-building application built with **Expo SDK 58**, **React Native 0.88**, **TypeScript (strict mode)**, **Expo Router**, **Expo SQLite**, **Zustand**, **Zod**, and **react-native-svg**.

## Three Independent but Connected Layers

1. **Layer A — Actual Financial Position**
   - `accounts` (with separate `type` and `purpose`), `transactions` (immutable ledger supporting `income`, `expense`, `transfer`, `investment`, `savings`, `refund`, `adjustment`, `lend`, `borrow`, `repayment`), `assets` (manual valuations for mutual funds, stocks, ETFs, FD, gold, property), `debts` & `debt_repayments`.
2. **Layer B — Money Management (Financial Pools)**
   - `financial_pools` (6 defaults: `General Available`, `Monthly Spending`, `Future Goals`, `Investment Reserve`, `Long-Term Savings`, `Emergency Fund` + custom pools).
   - `pool_movements` (immutable ledger of allocations, withdrawals, rollovers, and recovery replenishments).
   - `recovery_plans` (optional gradual replenishment after tapping protected pools).
   - Pool allocations **never** invent money or create fake bank transactions.
3. **Layer C — Financial Intelligence**
   - `src/engine/intelligence.ts` surfaces unassigned cash, investment reserve readiness, emergency fund months covered, savings rate, pending debts, and active recovery plans.

## Core Modules

- `src/engine/money.ts` — Integer paise parsing, Indian formatting, Largest Remainder Method allocation.
- `src/engine/date.ts` — Month boundaries, leap years, progress helpers.
- `src/engine/calculations.ts` — Account balances (incl. lend/borrow/repayment & credit card double-count prevention), Net Worth (with manual assets & receivables), income schedules (CTC reference-only), mandatory expense normalization, adaptive budgeting.
- `src/engine/pools.ts` — Pool balance derivation, fixed + percentage monthly suggestions, **Withdrawal Priority Engine**, and month-end rollover instructions.
- `src/engine/envelopes.ts` — Waterfall overspend logic & cumulative carryover calculations.
- `src/db/schema.ts` & `src/db/database.ts` — Normalized SQLite **v5** schema with non-destructive migrations (`ensureColumn` + `CREATE TABLE IF NOT EXISTS` + idempotent pool seeding).

## Navigation (5-Tab Shell)

1. **Overview** (`src/app/(tabs)/index.tsx`) — Global & Monthly cockpit, onboarding prompt when empty, insights.
2. **Money** (`src/app/(tabs)/money.tsx`) — **Pools** | **Accounts** | **Planner** (Withdrawal Priority Engine + Rollover + Recovery Plans).
3. **Activity** (`src/app/(tabs)/transactions.tsx`) — Search, filter, delete confirmation, Quick Add.
4. **Goals** (`src/app/(tabs)/goals.tsx`) — Flexible targets with no penalty for skipping a month.
5. **More** (`src/app/(tabs)/settings.tsx`) — Assets, Income, Bills, Debts, Analytics, Backup & Restore, Theme, PIN & Biometrics.
