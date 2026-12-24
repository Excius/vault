# Vault

Offline-first, local-data-first personal finance management app for Android built with React Native, Expo SDK 58, TypeScript (strict mode), Expo Router, and Expo SQLite.

## Key Features

- **Dashboard**: Instantly answers liquid balance, net worth, safe daily spend, net spent, saved & invested, reserved mandatory bills, and plan status.
- **Transactions & Quick Add**: Ledger supporting income, expense, transfer, investment, savings, refund, and adjustment with one-tap presets (Lunch ₹150, Metro ₹50, Coffee ₹100).
- **Automatic Budget Allocation**: Priority-based engine using integer paise and the Largest Remainder Method (default 33.33% Emergency / 33.33% Investments / 22.22% Lifestyle / 11.12% Future Purchases). Never silently reduces protected minimums.
- **Adaptive Budgeting**: Monitors spending pace, daily allowance, month-end projection, and overspending risk.
- **Income & Compulsory Expenses**: Scheduled income changes (e.g., internship stipend vs future salary; CTC is reference-only and never treated as take-home) and essential vs optional recurring bills.
- **Accounts**: Multiple savings, bank, cash, credit card, and investment accounts calculated strictly from the transaction ledger without double-counting transfers or credit card bill payments.
- **Financial Goals**: Track Emergency Fund, Laptop, Vacation, and Investment targets with monthly contribution suggestions.
- **Analytics**: Lightweight SVG charts (6-month Income vs Expenses bar chart, Category Donut, Savings Trend sparkline, Net Worth breakdown).
- **Security**: Salted SHA-256 PIN lock stored in Android Keystore via `expo-secure-store`, optional `BiometricPrompt` unlock, lock on restart/background, and notification privacy toggle.
- **Backup & Restore**: Explicit user-initiated encrypted local snapshots with ~48-hour reminder notifications (no silent background uploads).

## Documentation

- [Architecture](docs/ARCHITECTURE.md)
- [Backup & Recovery](docs/BACKUP.md)
- [Installation & Build](docs/INSTALL.md)

## Verification

```bash
npm run typecheck
npm test
```
