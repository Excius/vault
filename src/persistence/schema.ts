import { STARTER_CATEGORIES, STARTER_POOLS } from '../domain/constants';
import { SqlDatabase } from './db';

export const VAULT_DB_NAME = 'vault_v2.db';
export const SCHEMA_VERSION = 2;

export const SCHEMA_V1_SQL = `
PRAGMA foreign_keys = ON;
PRAGMA journal_mode = WAL;

CREATE TABLE IF NOT EXISTS schema_migrations (
  version INTEGER PRIMARY KEY,
  applied_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS pools (
  id TEXT PRIMARY KEY NOT NULL,
  name TEXT NOT NULL,
  description TEXT,
  icon TEXT NOT NULL,
  color TEXT NOT NULL,
  target_balance_paise INTEGER CHECK (target_balance_paise IS NULL OR target_balance_paise > 0),
  suggested_allocation_mode TEXT NOT NULL DEFAULT 'none'
    CHECK (suggested_allocation_mode IN ('none', 'fixed', 'percentage')),
  suggested_allocation_value INTEGER NOT NULL DEFAULT 0 CHECK (suggested_allocation_value >= 0),
  rollover_policy TEXT NOT NULL DEFAULT 'accumulate'
    CHECK (rollover_policy IN ('accumulate', 'maintain_target', 'return_remainder', 'custom')),
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_archived INTEGER NOT NULL DEFAULT 0 CHECK (is_archived IN (0, 1)),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS categories (
  id TEXT PRIMARY KEY NOT NULL,
  name TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('expense', 'income', 'refund')),
  icon TEXT NOT NULL,
  color TEXT NOT NULL,
  is_system INTEGER NOT NULL DEFAULT 0 CHECK (is_system IN (0, 1)),
  sort_order INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS pool_categories (
  pool_id TEXT NOT NULL,
  category_id TEXT NOT NULL,
  PRIMARY KEY (pool_id, category_id),
  FOREIGN KEY (pool_id) REFERENCES pools(id) ON DELETE CASCADE,
  FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS transactions (
  id TEXT PRIMARY KEY NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('opening_balance', 'income', 'expense', 'refund', 'correction')),
  amount_paise INTEGER NOT NULL CHECK (amount_paise != 0),
  pool_id TEXT,
  category_id TEXT,
  bill_instance_id TEXT,
  payee TEXT,
  note TEXT,
  occurred_date TEXT NOT NULL,
  occurred_time TEXT,
  is_override INTEGER NOT NULL DEFAULT 0 CHECK (is_override IN (0, 1)),
  override_reason TEXT,
  is_deleted INTEGER NOT NULL DEFAULT 0 CHECK (is_deleted IN (0, 1)),
  idempotency_key TEXT NOT NULL UNIQUE,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (pool_id) REFERENCES pools(id) ON DELETE RESTRICT,
  FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS transaction_audit (
  id TEXT PRIMARY KEY NOT NULL,
  transaction_id TEXT NOT NULL,
  action TEXT NOT NULL CHECK (action IN ('created', 'edited', 'deleted', 'restored')),
  previous_json TEXT,
  next_json TEXT,
  created_at TEXT NOT NULL,
  FOREIGN KEY (transaction_id) REFERENCES transactions(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS pool_transfers (
  id TEXT PRIMARY KEY NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('allocation', 'deallocation', 'pool_transfer', 'rollover')),
  from_pool_id TEXT,
  to_pool_id TEXT,
  amount_paise INTEGER NOT NULL CHECK (amount_paise > 0),
  note TEXT,
  month_key TEXT NOT NULL,
  rollover_action_key TEXT UNIQUE,
  idempotency_key TEXT NOT NULL UNIQUE,
  occurred_at TEXT NOT NULL,
  created_at TEXT NOT NULL,
  FOREIGN KEY (from_pool_id) REFERENCES pools(id) ON DELETE RESTRICT,
  FOREIGN KEY (to_pool_id) REFERENCES pools(id) ON DELETE RESTRICT
);

CREATE TABLE IF NOT EXISTS allocation_presets (
  id TEXT PRIMARY KEY NOT NULL,
  name TEXT NOT NULL,
  description TEXT,
  items_json TEXT NOT NULL,
  is_default INTEGER NOT NULL DEFAULT 0 CHECK (is_default IN (0, 1)),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS bill_definitions (
  id TEXT PRIMARY KEY NOT NULL,
  name TEXT NOT NULL,
  category_id TEXT,
  default_pool_id TEXT,
  expected_amount_paise INTEGER NOT NULL CHECK (expected_amount_paise > 0),
  recurrence TEXT NOT NULL CHECK (recurrence IN ('one_time', 'weekly', 'monthly', 'quarterly', 'yearly')),
  due_day INTEGER CHECK (due_day IS NULL OR (due_day BETWEEN 1 AND 31)),
  start_date TEXT NOT NULL,
  end_date TEXT,
  payee TEXT,
  note TEXT,
  reminder_enabled INTEGER NOT NULL DEFAULT 1 CHECK (reminder_enabled IN (0, 1)),
  reminder_days_before INTEGER NOT NULL DEFAULT 2 CHECK (reminder_days_before BETWEEN 0 AND 30),
  is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE SET NULL,
  FOREIGN KEY (default_pool_id) REFERENCES pools(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS bill_instances (
  id TEXT PRIMARY KEY NOT NULL,
  bill_definition_id TEXT NOT NULL,
  due_date TEXT NOT NULL,
  expected_amount_paise INTEGER NOT NULL CHECK (expected_amount_paise > 0),
  status TEXT NOT NULL DEFAULT 'unpaid' CHECK (status IN ('unpaid', 'paid', 'skipped')),
  linked_transaction_id TEXT UNIQUE,
  paid_from_pool_id TEXT,
  paid_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE (bill_definition_id, due_date),
  FOREIGN KEY (bill_definition_id) REFERENCES bill_definitions(id) ON DELETE CASCADE,
  FOREIGN KEY (linked_transaction_id) REFERENCES transactions(id) ON DELETE SET NULL,
  FOREIGN KEY (paid_from_pool_id) REFERENCES pools(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS month_reviews (
  month_key TEXT PRIMARY KEY NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('skipped', 'completed')),
  snapshot_json TEXT NOT NULL,
  completed_at TEXT,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS app_settings (
  key TEXT PRIMARY KEY NOT NULL,
  value TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS backup_metadata (
  id TEXT PRIMARY KEY NOT NULL,
  created_at TEXT NOT NULL,
  schema_version INTEGER NOT NULL,
  record_count INTEGER NOT NULL,
  checksum_sha256 TEXT NOT NULL,
  size_bytes INTEGER NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('verified', 'failed')),
  destination TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS debts (
  id TEXT PRIMARY KEY NOT NULL,
  person_name TEXT NOT NULL,
  direction TEXT NOT NULL CHECK (direction IN ('owed_to_me', 'i_owe')),
  total_amount_paise INTEGER NOT NULL CHECK (total_amount_paise > 0),
  paid_amount_paise INTEGER NOT NULL DEFAULT 0 CHECK (paid_amount_paise >= 0),
  due_date TEXT,
  note TEXT,
  is_settled INTEGER NOT NULL DEFAULT 0 CHECK (is_settled IN (0, 1)),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS debt_payments (
  id TEXT PRIMARY KEY NOT NULL,
  debt_id TEXT NOT NULL,
  amount_paise INTEGER NOT NULL CHECK (amount_paise > 0),
  paid_date TEXT NOT NULL,
  note TEXT,
  created_at TEXT NOT NULL,
  FOREIGN KEY (debt_id) REFERENCES debts(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_tx_date ON transactions(occurred_date DESC, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_tx_pool ON transactions(pool_id);
CREATE INDEX IF NOT EXISTS idx_tx_type ON transactions(type);
CREATE INDEX IF NOT EXISTS idx_tx_category ON transactions(category_id);
CREATE INDEX IF NOT EXISTS idx_tx_deleted ON transactions(is_deleted);
CREATE INDEX IF NOT EXISTS idx_audit_tx ON transaction_audit(transaction_id);
CREATE INDEX IF NOT EXISTS idx_tr_from ON pool_transfers(from_pool_id);
CREATE INDEX IF NOT EXISTS idx_tr_to ON pool_transfers(to_pool_id);
CREATE INDEX IF NOT EXISTS idx_tr_month ON pool_transfers(month_key);
CREATE INDEX IF NOT EXISTS idx_bill_inst_due ON bill_instances(due_date);
CREATE INDEX IF NOT EXISTS idx_bill_inst_status ON bill_instances(status);
CREATE INDEX IF NOT EXISTS idx_debts_settled ON debts(is_settled);
CREATE INDEX IF NOT EXISTS idx_debt_payments_debt ON debt_payments(debt_id);
`;

export async function initializeSchemaAndSeed(db: SqlDatabase): Promise<void> {
  await db.execAsync(SCHEMA_V1_SQL);

  const existing = await db.getFirstAsync<{ version: number }>(
    'SELECT version FROM schema_migrations ORDER BY version DESC LIMIT 1'
  );
  const now = new Date().toISOString();

  await db.withTransactionAsync(async () => {
    // Always seed starter categories idempotently (safe on upgrades too)
    for (const cat of STARTER_CATEGORIES) {
      await db.runAsync(
        `INSERT OR IGNORE INTO categories (id, name, kind, icon, color, is_system, sort_order)
         VALUES (?, ?, ?, ?, ?, 1, ?)`,
        [cat.id, cat.name, cat.kind, cat.icon, cat.color, cat.sortOrder]
      );
    }

    // Seed starter pools ONLY on a brand-new database so deleted/renamed pools never reappear
    if (!existing) {
      for (const p of STARTER_POOLS) {
        await db.runAsync(
          `INSERT OR IGNORE INTO pools (
            id, name, description, icon, color, target_balance_paise,
            suggested_allocation_mode, suggested_allocation_value,
            rollover_policy, sort_order, is_archived, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)`,
          [
            p.id,
            p.name,
            p.description,
            p.icon,
            p.color,
            p.targetBalancePaise,
            p.suggestedAllocationMode,
            p.suggestedAllocationValue,
            p.rolloverPolicy,
            p.sortOrder,
            now,
            now,
          ]
        );
        for (const catId of p.categoryIds) {
          await db.runAsync(
            'INSERT OR IGNORE INTO pool_categories (pool_id, category_id) VALUES (?, ?)',
            [p.id, catId]
          );
        }
      }

      await db.runAsync(
        'INSERT OR REPLACE INTO app_settings (key, value, updated_at) VALUES (?, ?, ?)',
        ['default_bills_pool_id', 'pool_bills', now]
      );

      await db.runAsync(
        'INSERT OR REPLACE INTO schema_migrations (version, applied_at) VALUES (?, ?)',
        [SCHEMA_VERSION, now]
      );
    } else if (existing.version < SCHEMA_VERSION) {
      // Non-destructive upgrade (tables created idempotently above)
      await db.runAsync(
        'INSERT OR REPLACE INTO schema_migrations (version, applied_at) VALUES (?, ?)',
        [SCHEMA_VERSION, now]
      );
    }
  });
}
