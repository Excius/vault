import * as SQLite from 'expo-sqlite';
import {
  Account,
  Asset,
  BackupMetadata,
  BudgetAllocation,
  BudgetPolicy,
  BudgetPolicyBucket,
  Category,
  Debt,
  DebtRepayment,
  FinancialPool,
  Goal,
  IncomeSource,
  MonthKey,
  MonthlyBudget,
  PoolMovement,
  QuickAddPreset,
  RecoveryPlan,
  RecurringExpense,
  ThemeMode,
  Transaction,
} from '../types/finance';
import { createId } from '../utils/id';
import {
  CREATE_TABLES_SQL,
  DEFAULT_CATEGORIES,
  DEFAULT_FINANCIAL_POOLS,
  DEFAULT_POLICY_BUCKETS,
  DEFAULT_QUICK_PRESETS,
  SCHEMA_VERSION,
} from './schema';

const DB_NAME = 'vault.db';

let dbInstance: SQLite.SQLiteDatabase | null = null;

export async function getDb(): Promise<SQLite.SQLiteDatabase> {
  if (dbInstance) return dbInstance;
  const db = await SQLite.openDatabaseAsync(DB_NAME);
  await db.execAsync(CREATE_TABLES_SQL);
  await runMigrationsAndSeed(db);
  dbInstance = db;
  return db;
}

export async function closeDb(): Promise<void> {
  if (dbInstance) {
    await dbInstance.closeAsync();
    dbInstance = null;
  }
}

async function ensureColumn(
  db: SQLite.SQLiteDatabase,
  table: string,
  column: string,
  definition: string
): Promise<void> {
  const cols = await db.getAllAsync<{ name: string }>(`PRAGMA table_info(${table})`);
  if (!cols.some((c) => c.name === column)) {
    await db.execAsync(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
  }
}

async function runMigrationsAndSeed(db: SQLite.SQLiteDatabase): Promise<void> {
  const existingMigration = await db.getFirstAsync<{ version: number }>(
    'SELECT version FROM schema_migrations ORDER BY version DESC LIMIT 1'
  );
  const now = new Date().toISOString();

  // Safely ensure new v5 columns exist even on pre-v5 databases (zero data loss)
  await ensureColumn(db, 'accounts', 'purpose', "TEXT NOT NULL DEFAULT 'general'");
  await ensureColumn(db, 'accounts', 'description', 'TEXT');

  await db.withTransactionAsync(async () => {
    // Seed categories idempotently
    for (const cat of DEFAULT_CATEGORIES) {
      await db.runAsync(
        `INSERT OR IGNORE INTO categories (id, name, kind, icon, color, is_essential, is_system, sort_order)
         VALUES (?, ?, ?, ?, ?, ?, 1, ?)`,
        [cat.id, cat.name, cat.kind, cat.icon, cat.color, cat.isEssential, cat.sortOrder]
      );
    }

    // Always ensure Bills Reserve system pool exists (v6 non-destructive migration)
    const billsPool = DEFAULT_FINANCIAL_POOLS.find((p) => p.id === 'pool_bills');
    if (billsPool) {
      await db.runAsync(
        `INSERT OR IGNORE INTO financial_pools (
          id, name, kind, description, icon, color, behavior, allocation_mode,
          allocation_value, withdrawal_priority, is_protected, min_balance_paise,
          target_balance_paise, rollover_target_pool_id, is_system, is_active,
          created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 1, ?, ?)`,
        [
          billsPool.id, billsPool.name, billsPool.kind, billsPool.description,
          billsPool.icon, billsPool.color, billsPool.behavior, billsPool.allocationMode,
          billsPool.allocationValue, billsPool.withdrawalPriority, billsPool.isProtected,
          billsPool.minBalancePaise, billsPool.targetBalancePaise, billsPool.rolloverTargetPoolId,
          now, now,
        ]
      );
    }

    // Seed default financial pools idempotently on both fresh & upgraded DBs
    const poolCount = await db.getFirstAsync<{ cnt: number }>(
      'SELECT COUNT(*) as cnt FROM financial_pools'
    );
    if ((poolCount?.cnt ?? 0) === 0) {
      for (const p of DEFAULT_FINANCIAL_POOLS) {
        await db.runAsync(
          `INSERT OR IGNORE INTO financial_pools (
            id, name, kind, description, icon, color, behavior, allocation_mode,
            allocation_value, withdrawal_priority, is_protected, min_balance_paise,
            target_balance_paise, rollover_target_pool_id, is_system, is_active,
            created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 1, ?, ?)`,
          [
            p.id,
            p.name,
            p.kind,
            p.description,
            p.icon,
            p.color,
            p.behavior,
            p.allocationMode,
            p.allocationValue,
            p.withdrawalPriority,
            p.isProtected,
            p.minBalancePaise,
            p.targetBalancePaise,
            p.rolloverTargetPoolId,
            now,
            now,
          ]
        );
      }
    }

    if (!existingMigration) {
      // Fresh install: seed neutral zero-balance starter accounts (never invent balances)
      const accCount = await db.getFirstAsync<{ cnt: number }>('SELECT COUNT(*) as cnt FROM accounts');
      if ((accCount?.cnt ?? 0) === 0) {
        await db.runAsync(
          `INSERT INTO accounts (id, name, type, purpose, description, opening_balance_paise, currency, bank_name, credit_limit_paise, is_active, created_at, updated_at)
           VALUES (?, ?, ?, ?, NULL, 0, 'INR', NULL, NULL, 1, ?, ?)`,
          ['acc_primary', 'Primary Bank', 'savings', 'everyday', now, now]
        );
        await db.runAsync(
          `INSERT INTO accounts (id, name, type, purpose, description, opening_balance_paise, currency, bank_name, credit_limit_paise, is_active, created_at, updated_at)
           VALUES (?, ?, ?, ?, NULL, 0, 'INR', NULL, NULL, 1, ?, ?)`,
          ['acc_cash', 'Cash Wallet', 'cash', 'everyday', now, now]
        );
      }

      const policyCount = await db.getFirstAsync<{ cnt: number }>('SELECT COUNT(*) as cnt FROM budget_policies');
      if ((policyCount?.cnt ?? 0) === 0) {
        await db.runAsync(
          `INSERT INTO budget_policies (id, name, effective_from_month, buckets_json, is_active, created_at)
           VALUES (?, ?, ?, ?, 1, ?)`,
          ['pol_default', 'Balanced Growth', now.slice(0, 7), JSON.stringify(DEFAULT_POLICY_BUCKETS), now]
        );
      }

      for (const preset of DEFAULT_QUICK_PRESETS) {
        await db.runAsync(
          `INSERT OR IGNORE INTO quick_add_presets (id, label, amount_paise, category_id, account_id, type, icon)
           VALUES (?, ?, ?, ?, 'acc_primary', ?, ?)`,
          [preset.id, preset.label, preset.amountPaise, preset.categoryId, preset.type, preset.icon]
        );
      }
    }

    if (!existingMigration || existingMigration.version < SCHEMA_VERSION) {
      // v7: Set Monthly Spending as withdrawal priority #1 and General Available as #2
      if (existingMigration && existingMigration.version < 7) {
        await db.runAsync('UPDATE financial_pools SET withdrawal_priority = 1 WHERE id = ?', ['pool_spending']);
        await db.runAsync('UPDATE financial_pools SET withdrawal_priority = 2 WHERE id = ?', ['pool_general']);
      }
      await db.runAsync(
        'INSERT OR REPLACE INTO schema_migrations (version, applied_at) VALUES (?, ?)',
        [SCHEMA_VERSION, now]
      );
    }
  });
}

// ─── Row Mappers ─────────────────────────────────────────────────────────────

interface AccountRow {
  id: string;
  name: string;
  type: Account['type'];
  purpose: Account['purpose'] | null;
  description: string | null;
  opening_balance_paise: number;
  currency: string;
  bank_name: string | null;
  credit_limit_paise: number | null;
  is_active: number;
  created_at: string;
  updated_at: string;
}

function mapAccount(r: AccountRow): Account {
  return {
    id: r.id,
    name: r.name,
    type: r.type,
    purpose: r.purpose ?? 'general',
    description: r.description ?? null,
    openingBalancePaise: r.opening_balance_paise,
    currency: r.currency,
    bankName: r.bank_name,
    creditLimitPaise: r.credit_limit_paise,
    isActive: r.is_active === 1,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

interface TransactionRow {
  id: string;
  type: Transaction['type'];
  amount_paise: number;
  account_id: string;
  to_account_id: string | null;
  category_id: string | null;
  subcategory_id: string | null;
  goal_id: string | null;
  description: string;
  notes: string | null;
  tags_json: string;
  occurred_at: string;
  is_recurring: number;
  recurring_rule_id: string | null;
  created_at: string;
  updated_at: string;
}

function mapTransaction(r: TransactionRow): Transaction {
  let tags: string[] = [];
  try {
    tags = JSON.parse(r.tags_json) as string[];
  } catch {
    tags = [];
  }
  return {
    id: r.id,
    type: r.type,
    amountPaise: r.amount_paise,
    accountId: r.account_id,
    toAccountId: r.to_account_id,
    categoryId: r.category_id,
    subcategoryId: r.subcategory_id,
    goalId: r.goal_id,
    description: r.description,
    notes: r.notes,
    tags,
    occurredAt: r.occurred_at,
    isRecurring: r.is_recurring === 1,
    recurringRuleId: r.recurring_rule_id,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

// ─── Load Snapshot ───────────────────────────────────────────────────────────

export interface LoadedDatabaseState {
  accounts: Account[];
  categories: Category[];
  transactions: Transaction[];
  pools: FinancialPool[];
  poolMovements: PoolMovement[];
  recoveryPlans: RecoveryPlan[];
  assets: Asset[];
  incomeSources: IncomeSource[];
  recurringExpenses: RecurringExpense[];
  budgetPolicies: BudgetPolicy[];
  monthlyBudgets: MonthlyBudget[];
  budgetAllocations: BudgetAllocation[];
  goals: Goal[];
  debts: Debt[];
  debtRepayments: DebtRepayment[];
  quickPresets: QuickAddPreset[];
  backups: BackupMetadata[];
  settings: Record<string, string>;
}

export async function loadAllData(): Promise<LoadedDatabaseState> {
  const db = await getDb();

  const [
    accountRows,
    catRows,
    txRows,
    poolRows,
    poolMoveRows,
    recoveryRows,
    assetRows,
    incomeRows,
    recRows,
    policyRows,
    mbRows,
    baRows,
    goalRows,
    debtRows,
    repayRows,
    presetRows,
    backupRows,
    settingRows,
  ] = await Promise.all([
    db.getAllAsync<AccountRow>('SELECT * FROM accounts ORDER BY created_at ASC'),
    db.getAllAsync<{
      id: string;
      name: string;
      kind: Category['kind'];
      icon: string;
      color: string;
      is_essential: number;
      is_system: number;
      sort_order: number;
    }>('SELECT * FROM categories ORDER BY sort_order ASC, name ASC'),
    db.getAllAsync<TransactionRow>('SELECT * FROM transactions ORDER BY occurred_at DESC, created_at DESC'),
    db.getAllAsync<{
      id: string;
      name: string;
      kind: FinancialPool['kind'];
      description: string | null;
      icon: string;
      color: string;
      behavior: FinancialPool['behavior'];
      allocation_mode: FinancialPool['allocationMode'];
      allocation_value: number;
      withdrawal_priority: number;
      is_protected: number;
      min_balance_paise: number;
      target_balance_paise: number | null;
      rollover_target_pool_id: string | null;
      is_system: number;
      is_active: number;
      created_at: string;
      updated_at: string;
    }>('SELECT * FROM financial_pools ORDER BY withdrawal_priority ASC, created_at ASC'),
    db.getAllAsync<{
      id: string;
      pool_id: string;
      kind: PoolMovement['kind'];
      amount_paise: number;
      month: MonthKey;
      description: string;
      related_tx_id: string | null;
      occurred_at: string;
    }>('SELECT * FROM pool_movements ORDER BY occurred_at DESC'),
    db.getAllAsync<{
      id: string;
      pool_id: string;
      original_withdrawal_paise: number;
      recovered_paise: number;
      suggested_monthly_paise: number;
      reason: string;
      is_resolved: number;
      created_at: string;
      updated_at: string;
    }>('SELECT * FROM recovery_plans ORDER BY is_resolved ASC, created_at DESC'),
    db.getAllAsync<{
      id: string;
      name: string;
      kind: Asset['kind'];
      account_id: string | null;
      contributed_paise: number;
      current_value_paise: number;
      last_valued_at: string | null;
      notes: string | null;
      created_at: string;
      updated_at: string;
    }>('SELECT * FROM assets ORDER BY created_at ASC'),
    db.getAllAsync<{
      id: string;
      name: string;
      kind: IncomeSource['kind'];
      expected_take_home_paise: number;
      reported_ctc_annual_paise: number | null;
      frequency: IncomeSource['frequency'];
      credit_day_of_month: number;
      effective_from_month: MonthKey;
      effective_to_month: MonthKey | null;
      account_id: string | null;
      is_active: number;
      notes: string | null;
      created_at: string;
      updated_at: string;
    }>('SELECT * FROM income_sources ORDER BY effective_from_month ASC, name ASC'),
    db.getAllAsync<{
      id: string;
      name: string;
      category_id: string;
      amount_paise: number;
      is_fixed: number;
      frequency: RecurringExpense['frequency'];
      due_day_of_month: number;
      account_id: string | null;
      is_essential: number;
      is_active: number;
      notes: string | null;
      created_at: string;
      updated_at: string;
    }>('SELECT * FROM recurring_expenses ORDER BY due_day_of_month ASC, name ASC'),
    db.getAllAsync<{
      id: string;
      name: string;
      effective_from_month: MonthKey;
      buckets_json: string;
      is_active: number;
      created_at: string;
    }>('SELECT * FROM budget_policies ORDER BY effective_from_month DESC'),
    db.getAllAsync<{
      id: string;
      month: MonthKey;
      policy_id: string | null;
      planned_income_paise: number;
      actual_income_paise: number;
      mandatory_reserved_paise: number;
      available_to_allocate_paise: number;
      is_locked: number;
      created_at: string;
      updated_at: string;
    }>('SELECT * FROM monthly_budgets ORDER BY month DESC'),
    db.getAllAsync<{
      id: string;
      monthly_budget_id: string;
      bucket_key: BudgetAllocation['bucketKey'];
      label: string;
      basis_points: number;
      allocated_paise: number;
      minimum_protected_paise: number;
      shortfall_paise: number;
    }>('SELECT * FROM budget_allocations'),
    db.getAllAsync<{
      id: string;
      name: string;
      target_amount_paise: number;
      current_amount_paise: number;
      linked_account_id: string | null;
      target_date: string | null;
      priority: Goal['priority'];
      monthly_target_paise: number;
      icon: string;
      color: string;
      is_completed: number;
      created_at: string;
      updated_at: string;
    }>('SELECT * FROM goals ORDER BY is_completed ASC, created_at ASC'),
    db.getAllAsync<{
      id: string;
      person_name: string;
      direction: Debt['direction'];
      total_amount_paise: number;
      paid_amount_paise: number;
      due_date: string | null;
      notes: string | null;
      is_settled: number;
      created_at: string;
      updated_at: string;
    }>('SELECT * FROM debts ORDER BY is_settled ASC, created_at DESC'),
    db.getAllAsync<{
      id: string;
      debt_id: string;
      amount_paise: number;
      account_id: string | null;
      occurred_at: string;
      notes: string | null;
    }>('SELECT * FROM debt_repayments ORDER BY occurred_at DESC'),
    db.getAllAsync<{
      id: string;
      label: string;
      amount_paise: number;
      category_id: string;
      account_id: string | null;
      type: QuickAddPreset['type'];
      icon: string;
    }>('SELECT * FROM quick_add_presets'),
    db.getAllAsync<{
      id: string;
      drive_file_id: string | null;
      created_at: string;
      schema_version: number;
      record_count: number;
      checksum_sha256: string;
      encrypted_size_bytes: number;
      status: BackupMetadata['status'];
    }>('SELECT * FROM backup_metadata ORDER BY created_at DESC LIMIT 20'),
    db.getAllAsync<{ key: string; value: string }>('SELECT key, value FROM app_settings'),
  ]);

  const settings: Record<string, string> = {};
  for (const s of settingRows) settings[s.key] = s.value;

  return {
    accounts: accountRows.map(mapAccount),
    categories: catRows.map((c) => ({
      id: c.id,
      name: c.name,
      kind: c.kind,
      icon: c.icon,
      color: c.color,
      isEssential: c.is_essential === 1,
      isSystem: c.is_system === 1,
      sortOrder: c.sort_order,
    })),
    transactions: txRows.map(mapTransaction),
    pools: poolRows.map((p) => ({
      id: p.id,
      name: p.name,
      kind: p.kind,
      description: p.description,
      icon: p.icon,
      color: p.color,
      behavior: p.behavior,
      allocationMode: p.allocation_mode,
      allocationValue: p.allocation_value,
      withdrawalPriority: p.withdrawal_priority,
      isProtected: p.is_protected === 1,
      minBalancePaise: p.min_balance_paise,
      targetBalancePaise: p.target_balance_paise,
      rolloverTargetPoolId: p.rollover_target_pool_id,
      isSystem: p.is_system === 1,
      isActive: p.is_active === 1,
      createdAt: p.created_at,
      updatedAt: p.updated_at,
    })),
    poolMovements: poolMoveRows.map((m) => ({
      id: m.id,
      poolId: m.pool_id,
      kind: m.kind,
      amountPaise: m.amount_paise,
      month: m.month,
      description: m.description,
      relatedTxId: m.related_tx_id,
      occurredAt: m.occurred_at,
    })),
    recoveryPlans: recoveryRows.map((r) => ({
      id: r.id,
      poolId: r.pool_id,
      originalWithdrawalPaise: r.original_withdrawal_paise,
      recoveredPaise: r.recovered_paise,
      suggestedMonthlyPaise: r.suggested_monthly_paise,
      reason: r.reason,
      isResolved: r.is_resolved === 1,
      createdAt: r.created_at,
      updatedAt: r.updated_at,
    })),
    assets: assetRows.map((a) => ({
      id: a.id,
      name: a.name,
      kind: a.kind,
      accountId: a.account_id,
      contributedPaise: a.contributed_paise,
      currentValuePaise: a.current_value_paise,
      lastValuedAt: a.last_valued_at,
      notes: a.notes,
      createdAt: a.created_at,
      updatedAt: a.updated_at,
    })),
    incomeSources: incomeRows.map((r) => ({
      id: r.id,
      name: r.name,
      kind: r.kind,
      expectedTakeHomePaise: r.expected_take_home_paise,
      reportedCtcAnnualPaise: r.reported_ctc_annual_paise,
      frequency: r.frequency,
      creditDayOfMonth: r.credit_day_of_month,
      effectiveFromMonth: r.effective_from_month,
      effectiveToMonth: r.effective_to_month,
      accountId: r.account_id,
      isActive: r.is_active === 1,
      notes: r.notes,
      createdAt: r.created_at,
      updatedAt: r.updated_at,
    })),
    recurringExpenses: recRows.map((r) => ({
      id: r.id,
      name: r.name,
      categoryId: r.category_id,
      amountPaise: r.amount_paise,
      isFixed: r.is_fixed === 1,
      frequency: r.frequency,
      dueDayOfMonth: r.due_day_of_month,
      accountId: r.account_id,
      isEssential: r.is_essential === 1,
      isActive: r.is_active === 1,
      notes: r.notes,
      createdAt: r.created_at,
      updatedAt: r.updated_at,
    })),
    budgetPolicies: policyRows.map((p) => ({
      id: p.id,
      name: p.name,
      effectiveFromMonth: p.effective_from_month,
      buckets: JSON.parse(p.buckets_json) as BudgetPolicyBucket[],
      isActive: p.is_active === 1,
      createdAt: p.created_at,
    })),
    monthlyBudgets: mbRows.map((b) => ({
      id: b.id,
      month: b.month,
      policyId: b.policy_id,
      plannedIncomePaise: b.planned_income_paise,
      actualIncomePaise: b.actual_income_paise,
      mandatoryReservedPaise: b.mandatory_reserved_paise,
      availableToAllocatePaise: b.available_to_allocate_paise,
      isLocked: b.is_locked === 1,
      createdAt: b.created_at,
      updatedAt: b.updated_at,
    })),
    budgetAllocations: baRows.map((a) => ({
      id: a.id,
      monthlyBudgetId: a.monthly_budget_id,
      bucketKey: a.bucket_key,
      label: a.label,
      basisPoints: a.basis_points,
      allocatedPaise: a.allocated_paise,
      minimumProtectedPaise: a.minimum_protected_paise,
      shortfallPaise: a.shortfall_paise,
    })),
    goals: goalRows.map((g) => ({
      id: g.id,
      name: g.name,
      targetAmountPaise: g.target_amount_paise,
      currentAmountPaise: g.current_amount_paise,
      linkedAccountId: g.linked_account_id,
      targetDate: g.target_date,
      priority: g.priority,
      monthlyTargetPaise: g.monthly_target_paise,
      icon: g.icon,
      color: g.color,
      isCompleted: g.is_completed === 1,
      createdAt: g.created_at,
      updatedAt: g.updated_at,
    })),
    debts: debtRows.map((d) => ({
      id: d.id,
      personName: d.person_name,
      direction: d.direction,
      totalAmountPaise: d.total_amount_paise,
      paidAmountPaise: d.paid_amount_paise,
      dueDate: d.due_date,
      notes: d.notes,
      isSettled: d.is_settled === 1,
      createdAt: d.created_at,
      updatedAt: d.updated_at,
    })),
    debtRepayments: repayRows.map((r) => ({
      id: r.id,
      debtId: r.debt_id,
      amountPaise: r.amount_paise,
      accountId: r.account_id,
      occurredAt: r.occurred_at,
      notes: r.notes,
    })),
    quickPresets: presetRows.map((p) => ({
      id: p.id,
      label: p.label,
      amountPaise: p.amount_paise,
      categoryId: p.category_id,
      accountId: p.account_id,
      type: p.type,
      icon: p.icon,
    })),
    backups: backupRows.map((b) => ({
      id: b.id,
      driveFileId: b.drive_file_id,
      createdAt: b.created_at,
      schemaVersion: b.schema_version,
      recordCount: b.record_count,
      checksumSha256: b.checksum_sha256,
      encryptedSizeBytes: b.encrypted_size_bytes,
      status: b.status,
    })),
    settings,
  };
}

// ─── Accounts ────────────────────────────────────────────────────────────────

export async function insertAccount(
  input: Omit<Account, 'id' | 'createdAt' | 'updatedAt' | 'currency'>
): Promise<Account> {
  const db = await getDb();
  const now = new Date().toISOString();
  const account: Account = {
    ...input,
    id: createId('acc'),
    currency: 'INR',
    createdAt: now,
    updatedAt: now,
  };
  await db.runAsync(
    `INSERT INTO accounts (id, name, type, purpose, description, opening_balance_paise, currency, bank_name, credit_limit_paise, is_active, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      account.id,
      account.name,
      account.type,
      account.purpose,
      account.description,
      account.openingBalancePaise,
      account.currency,
      account.bankName,
      account.creditLimitPaise,
      account.isActive ? 1 : 0,
      account.createdAt,
      account.updatedAt,
    ]
  );
  return account;
}

export async function updateAccount(account: Account): Promise<void> {
  const db = await getDb();
  const now = new Date().toISOString();
  await db.runAsync(
    `UPDATE accounts
     SET name = ?, type = ?, purpose = ?, description = ?, opening_balance_paise = ?,
         bank_name = ?, credit_limit_paise = ?, is_active = ?, updated_at = ?
     WHERE id = ?`,
    [
      account.name,
      account.type,
      account.purpose,
      account.description,
      account.openingBalancePaise,
      account.bankName,
      account.creditLimitPaise,
      account.isActive ? 1 : 0,
      now,
      account.id,
    ]
  );
}

export async function deleteAccountById(
  id: string
): Promise<{ deleted: boolean; transactionCount: number }> {
  const db = await getDb();
  const ref = await db.getFirstAsync<{ cnt: number }>(
    'SELECT COUNT(*) as cnt FROM transactions WHERE account_id = ? OR to_account_id = ?',
    [id, id]
  );
  const transactionCount = ref?.cnt ?? 0;
  if (transactionCount > 0) {
    return { deleted: false, transactionCount };
  }
  await db.runAsync('DELETE FROM accounts WHERE id = ?', [id]);
  return { deleted: true, transactionCount: 0 };
}

// ─── Transactions ────────────────────────────────────────────────────────────

export async function insertTransaction(
  input: Omit<Transaction, 'id' | 'createdAt' | 'updatedAt'>
): Promise<Transaction> {
  const db = await getDb();
  const now = new Date().toISOString();
  const tx: Transaction = {
    ...input,
    id: createId('tx'),
    createdAt: now,
    updatedAt: now,
  };
  await db.withTransactionAsync(async () => {
    await db.runAsync(
      `INSERT INTO transactions (
        id, type, amount_paise, account_id, to_account_id, category_id, subcategory_id, goal_id,
        description, notes, tags_json, occurred_at, is_recurring, recurring_rule_id, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        tx.id,
        tx.type,
        tx.amountPaise,
        tx.accountId,
        tx.toAccountId,
        tx.categoryId,
        tx.subcategoryId,
        tx.goalId,
        tx.description,
        tx.notes,
        JSON.stringify(tx.tags),
        tx.occurredAt,
        tx.isRecurring ? 1 : 0,
        tx.recurringRuleId,
        tx.createdAt,
        tx.updatedAt,
      ]
    );
    if (tx.goalId && (tx.type === 'savings' || tx.type === 'investment')) {
      await db.runAsync(
        `UPDATE goals
         SET current_amount_paise = current_amount_paise + ?,
             is_completed = CASE WHEN current_amount_paise + ? >= target_amount_paise THEN 1 ELSE 0 END,
             updated_at = ?
         WHERE id = ?`,
        [tx.amountPaise, tx.amountPaise, now, tx.goalId]
      );
    }
  });
  return tx;
}

export async function updateTransaction(tx: Transaction): Promise<void> {
  const db = await getDb();
  const now = new Date().toISOString();
  await db.runAsync(
    `UPDATE transactions
     SET type = ?, amount_paise = ?, account_id = ?, to_account_id = ?, category_id = ?,
         subcategory_id = ?, goal_id = ?, description = ?, notes = ?, tags_json = ?,
         occurred_at = ?, updated_at = ?
     WHERE id = ?`,
    [
      tx.type,
      tx.amountPaise,
      tx.accountId,
      tx.toAccountId,
      tx.categoryId,
      tx.subcategoryId,
      tx.goalId,
      tx.description,
      tx.notes,
      JSON.stringify(tx.tags),
      tx.occurredAt,
      now,
      tx.id,
    ]
  );
}

export async function deleteTransactionById(id: string): Promise<void> {
  const db = await getDb();
  await db.withTransactionAsync(async () => {
    const tx = await db.getFirstAsync<{ goal_id: string | null; amount_paise: number; type: string }>(
      'SELECT goal_id, amount_paise, type FROM transactions WHERE id = ?',
      [id]
    );
    if (tx && tx.goal_id && (tx.type === 'savings' || tx.type === 'investment')) {
      const now = new Date().toISOString();
      await db.runAsync(
        `UPDATE goals
         SET current_amount_paise = MAX(0, current_amount_paise - ?),
             is_completed = CASE WHEN MAX(0, current_amount_paise - ?) >= target_amount_paise THEN 1 ELSE 0 END,
             updated_at = ?
         WHERE id = ?`,
        [tx.amount_paise, tx.amount_paise, now, tx.goal_id]
      );
    }
    await db.runAsync('DELETE FROM pool_movements WHERE related_tx_id = ?', [id]);
    await db.runAsync('DELETE FROM transactions WHERE id = ?', [id]);
  });
}

// ─── Financial Pools & Movements ─────────────────────────────────────────────

export async function insertFinancialPool(
  input: Omit<FinancialPool, 'id' | 'createdAt' | 'updatedAt' | 'isSystem'>
): Promise<FinancialPool> {
  const db = await getDb();
  const now = new Date().toISOString();
  const pool: FinancialPool = {
    ...input,
    id: createId('pool'),
    isSystem: false,
    createdAt: now,
    updatedAt: now,
  };
  await db.runAsync(
    `INSERT INTO financial_pools (
      id, name, kind, description, icon, color, behavior, allocation_mode,
      allocation_value, withdrawal_priority, is_protected, min_balance_paise,
      target_balance_paise, rollover_target_pool_id, is_system, is_active,
      created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?)`,
    [
      pool.id,
      pool.name,
      pool.kind,
      pool.description,
      pool.icon,
      pool.color,
      pool.behavior,
      pool.allocationMode,
      pool.allocationValue,
      pool.withdrawalPriority,
      pool.isProtected ? 1 : 0,
      pool.minBalancePaise,
      pool.targetBalancePaise,
      pool.rolloverTargetPoolId,
      pool.isActive ? 1 : 0,
      pool.createdAt,
      pool.updatedAt,
    ]
  );
  return pool;
}

export async function updateFinancialPool(pool: FinancialPool): Promise<void> {
  const db = await getDb();
  const now = new Date().toISOString();
  await db.runAsync(
    `UPDATE financial_pools
     SET name = ?, description = ?, behavior = ?, allocation_mode = ?, allocation_value = ?,
         withdrawal_priority = ?, is_protected = ?, min_balance_paise = ?,
         target_balance_paise = ?, rollover_target_pool_id = ?, is_active = ?, updated_at = ?
     WHERE id = ?`,
    [
      pool.name,
      pool.description,
      pool.behavior,
      pool.allocationMode,
      pool.allocationValue,
      pool.withdrawalPriority,
      pool.isProtected ? 1 : 0,
      pool.minBalancePaise,
      pool.targetBalancePaise,
      pool.rolloverTargetPoolId,
      pool.isActive ? 1 : 0,
      now,
      pool.id,
    ]
  );
}

export async function recordPoolMovementsBatch(
  movements: Omit<PoolMovement, 'id'>[],
  recoveryEntries: { poolId: string; amountPaise: number; reason: string }[] = []
): Promise<void> {
  const db = await getDb();
  const now = new Date().toISOString();
  await db.withTransactionAsync(async () => {
    for (const m of movements) {
      if (m.amountPaise === 0) continue;
      await db.runAsync(
        `INSERT INTO pool_movements (id, pool_id, kind, amount_paise, month, description, related_tx_id, occurred_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [createId('pm'), m.poolId, m.kind, m.amountPaise, m.month, m.description, m.relatedTxId, m.occurredAt]
      );
    }
    for (const rec of recoveryEntries) {
      if (rec.amountPaise <= 0) continue;
      const suggestedMonthly = Math.ceil(rec.amountPaise / 3);
      await db.runAsync(
        `INSERT INTO recovery_plans (id, pool_id, original_withdrawal_paise, recovered_paise, suggested_monthly_paise, reason, is_resolved, created_at, updated_at)
         VALUES (?, ?, ?, 0, ?, ?, 0, ?, ?)`,
        [createId('recp'), rec.poolId, rec.amountPaise, suggestedMonthly, rec.reason, now, now]
      );
    }
  });
}

export async function resolveRecoveryPlan(id: string, addRecoveredPaise: number): Promise<void> {
  const db = await getDb();
  const now = new Date().toISOString();
  await db.runAsync(
    `UPDATE recovery_plans
     SET recovered_paise = MIN(original_withdrawal_paise, recovered_paise + ?),
         is_resolved = CASE WHEN recovered_paise + ? >= original_withdrawal_paise THEN 1 ELSE 0 END,
         updated_at = ?
     WHERE id = ?`,
    [addRecoveredPaise, addRecoveredPaise, now, id]
  );
}

// ─── Assets & Investments ────────────────────────────────────────────────────

export async function insertAsset(
  input: Omit<Asset, 'id' | 'createdAt' | 'updatedAt'>
): Promise<Asset> {
  const db = await getDb();
  const now = new Date().toISOString();
  const asset: Asset = { ...input, id: createId('asset'), createdAt: now, updatedAt: now };
  await db.runAsync(
    `INSERT INTO assets (id, name, kind, account_id, contributed_paise, current_value_paise, last_valued_at, notes, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      asset.id,
      asset.name,
      asset.kind,
      asset.accountId,
      asset.contributedPaise,
      asset.currentValuePaise,
      asset.lastValuedAt,
      asset.notes,
      asset.createdAt,
      asset.updatedAt,
    ]
  );
  return asset;
}

export async function updateAsset(asset: Asset): Promise<void> {
  const db = await getDb();
  const now = new Date().toISOString();
  await db.runAsync(
    `UPDATE assets
     SET name = ?, kind = ?, account_id = ?, contributed_paise = ?, current_value_paise = ?,
         last_valued_at = ?, notes = ?, updated_at = ?
     WHERE id = ?`,
    [
      asset.name,
      asset.kind,
      asset.accountId,
      asset.contributedPaise,
      asset.currentValuePaise,
      asset.lastValuedAt,
      asset.notes,
      now,
      asset.id,
    ]
  );
}

export async function deleteAssetById(id: string): Promise<void> {
  const db = await getDb();
  await db.runAsync('DELETE FROM assets WHERE id = ?', [id]);
}

// ─── Income & Recurring Expenses ─────────────────────────────────────────────

export async function insertIncomeSource(
  input: Omit<IncomeSource, 'id' | 'createdAt' | 'updatedAt'>
): Promise<IncomeSource> {
  const db = await getDb();
  const now = new Date().toISOString();
  const src: IncomeSource = { ...input, id: createId('inc'), createdAt: now, updatedAt: now };
  await db.runAsync(
    `INSERT INTO income_sources (
      id, name, kind, expected_take_home_paise, reported_ctc_annual_paise, frequency,
      credit_day_of_month, effective_from_month, effective_to_month, account_id,
      is_active, notes, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      src.id, src.name, src.kind, src.expectedTakeHomePaise, src.reportedCtcAnnualPaise,
      src.frequency, src.creditDayOfMonth, src.effectiveFromMonth, src.effectiveToMonth,
      src.accountId, src.isActive ? 1 : 0, src.notes, src.createdAt, src.updatedAt,
    ]
  );
  return src;
}

export async function updateIncomeSource(src: IncomeSource): Promise<void> {
  const db = await getDb();
  await db.runAsync(
    `UPDATE income_sources
     SET name = ?, kind = ?, expected_take_home_paise = ?, reported_ctc_annual_paise = ?,
         frequency = ?, credit_day_of_month = ?, effective_from_month = ?, effective_to_month = ?,
         account_id = ?, is_active = ?, notes = ?, updated_at = ?
     WHERE id = ?`,
    [
      src.name, src.kind, src.expectedTakeHomePaise, src.reportedCtcAnnualPaise,
      src.frequency, src.creditDayOfMonth, src.effectiveFromMonth, src.effectiveToMonth,
      src.accountId, src.isActive ? 1 : 0, src.notes, new Date().toISOString(), src.id,
    ]
  );
}

export async function deleteIncomeSourceById(id: string): Promise<void> {
  const db = await getDb();
  await db.runAsync('DELETE FROM income_sources WHERE id = ?', [id]);
}

export async function insertRecurringExpense(
  input: Omit<RecurringExpense, 'id' | 'createdAt' | 'updatedAt'>
): Promise<RecurringExpense> {
  const db = await getDb();
  const now = new Date().toISOString();
  const item: RecurringExpense = { ...input, id: createId('rec'), createdAt: now, updatedAt: now };
  await db.runAsync(
    `INSERT INTO recurring_expenses (
      id, name, category_id, amount_paise, is_fixed, frequency, due_day_of_month,
      account_id, is_essential, is_active, notes, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      item.id, item.name, item.categoryId, item.amountPaise, item.isFixed ? 1 : 0,
      item.frequency, item.dueDayOfMonth, item.accountId, item.isEssential ? 1 : 0,
      item.isActive ? 1 : 0, item.notes, item.createdAt, item.updatedAt,
    ]
  );
  return item;
}

export async function updateRecurringExpense(item: RecurringExpense): Promise<void> {
  const db = await getDb();
  await db.runAsync(
    `UPDATE recurring_expenses
     SET name = ?, category_id = ?, amount_paise = ?, is_fixed = ?, frequency = ?,
         due_day_of_month = ?, account_id = ?, is_essential = ?, is_active = ?,
         notes = ?, updated_at = ?
     WHERE id = ?`,
    [
      item.name, item.categoryId, item.amountPaise, item.isFixed ? 1 : 0,
      item.frequency, item.dueDayOfMonth, item.accountId, item.isEssential ? 1 : 0,
      item.isActive ? 1 : 0, item.notes, new Date().toISOString(), item.id,
    ]
  );
}

export async function toggleRecurringExpenseActive(id: string, isActive: boolean): Promise<void> {
  const db = await getDb();
  await db.runAsync(
    'UPDATE recurring_expenses SET is_active = ?, updated_at = ? WHERE id = ?',
    [isActive ? 1 : 0, new Date().toISOString(), id]
  );
}

export async function deleteRecurringExpenseById(id: string): Promise<void> {
  const db = await getDb();
  await db.runAsync('DELETE FROM recurring_expenses WHERE id = ?', [id]);
}

// ─── Budget Policies & Snapshots ─────────────────────────────────────────────

export async function saveBudgetPolicy(policy: {
  name: string;
  effectiveFromMonth: MonthKey;
  buckets: BudgetPolicyBucket[];
}): Promise<BudgetPolicy> {
  const db = await getDb();
  const now = new Date().toISOString();
  const created: BudgetPolicy = {
    id: createId('pol'),
    name: policy.name,
    effectiveFromMonth: policy.effectiveFromMonth,
    buckets: policy.buckets,
    isActive: true,
    createdAt: now,
  };
  await db.runAsync(
    `INSERT INTO budget_policies (id, name, effective_from_month, buckets_json, is_active, created_at)
     VALUES (?, ?, ?, ?, 1, ?)`,
    [created.id, created.name, created.effectiveFromMonth, JSON.stringify(created.buckets), now]
  );
  return created;
}

export async function saveMonthlyBudgetSnapshot(
  budget: Omit<MonthlyBudget, 'id' | 'createdAt' | 'updatedAt'>,
  allocations: Omit<BudgetAllocation, 'id' | 'monthlyBudgetId'>[]
): Promise<void> {
  const db = await getDb();
  const now = new Date().toISOString();
  await db.withTransactionAsync(async () => {
    const existing = await db.getFirstAsync<{ id: string; is_locked: number }>(
      'SELECT id, is_locked FROM monthly_budgets WHERE month = ?',
      [budget.month]
    );
    if (existing?.is_locked === 1) return;
    const id = existing?.id ?? createId('mb');
    await db.runAsync(
      `INSERT OR REPLACE INTO monthly_budgets (
        id, month, policy_id, planned_income_paise, actual_income_paise,
        mandatory_reserved_paise, available_to_allocate_paise, is_locked, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id, budget.month, budget.policyId, budget.plannedIncomePaise, budget.actualIncomePaise,
        budget.mandatoryReservedPaise, budget.availableToAllocatePaise, budget.isLocked ? 1 : 0,
        now, now,
      ]
    );
    await db.runAsync('DELETE FROM budget_allocations WHERE monthly_budget_id = ?', [id]);
    for (const a of allocations) {
      await db.runAsync(
        `INSERT INTO budget_allocations (
          id, monthly_budget_id, bucket_key, label, basis_points, allocated_paise,
          minimum_protected_paise, shortfall_paise
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          createId('ba'), id, a.bucketKey, a.label, a.basisPoints,
          a.allocatedPaise, a.minimumProtectedPaise, a.shortfallPaise,
        ]
      );
    }
  });
}

// ─── Goals ───────────────────────────────────────────────────────────────────

export async function insertGoal(
  input: Omit<Goal, 'id' | 'createdAt' | 'updatedAt' | 'isCompleted'>
): Promise<Goal> {
  const db = await getDb();
  const now = new Date().toISOString();
  const goal: Goal = {
    ...input,
    id: createId('goal'),
    isCompleted: input.currentAmountPaise >= input.targetAmountPaise,
    createdAt: now,
    updatedAt: now,
  };
  await db.runAsync(
    `INSERT INTO goals (
      id, name, target_amount_paise, current_amount_paise, linked_account_id,
      target_date, priority, monthly_target_paise, icon, color, is_completed, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      goal.id, goal.name, goal.targetAmountPaise, goal.currentAmountPaise,
      goal.linkedAccountId, goal.targetDate, goal.priority, goal.monthlyTargetPaise,
      goal.icon, goal.color, goal.isCompleted ? 1 : 0, goal.createdAt, goal.updatedAt,
    ]
  );
  return goal;
}

export async function updateGoal(goal: Goal): Promise<void> {
  const db = await getDb();
  const isCompleted = goal.currentAmountPaise >= goal.targetAmountPaise ? 1 : 0;
  await db.runAsync(
    `UPDATE goals
     SET name = ?, target_amount_paise = ?, current_amount_paise = ?, linked_account_id = ?,
         target_date = ?, priority = ?, monthly_target_paise = ?, icon = ?, color = ?,
         is_completed = ?, updated_at = ?
     WHERE id = ?`,
    [
      goal.name, goal.targetAmountPaise, goal.currentAmountPaise, goal.linkedAccountId,
      goal.targetDate, goal.priority, goal.monthlyTargetPaise, goal.icon, goal.color,
      isCompleted, new Date().toISOString(), goal.id,
    ]
  );
}

export async function updateGoalProgress(id: string, currentAmountPaise: number, targetAmountPaise: number): Promise<void> {
  const db = await getDb();
  await db.runAsync(
    `UPDATE goals SET current_amount_paise = ?, is_completed = ?, updated_at = ? WHERE id = ?`,
    [currentAmountPaise, currentAmountPaise >= targetAmountPaise ? 1 : 0, new Date().toISOString(), id]
  );
}

export async function deleteGoalById(id: string): Promise<void> {
  const db = await getDb();
  await db.runAsync('DELETE FROM goals WHERE id = ?', [id]);
}

// ─── Debts & Repayments ──────────────────────────────────────────────────────

export async function insertDebt(
  input: Omit<Debt, 'id' | 'createdAt' | 'updatedAt' | 'isSettled'>
): Promise<Debt> {
  const db = await getDb();
  const now = new Date().toISOString();
  const debt: Debt = {
    ...input,
    id: createId('debt'),
    isSettled: input.paidAmountPaise >= input.totalAmountPaise,
    createdAt: now,
    updatedAt: now,
  };
  await db.runAsync(
    `INSERT INTO debts (
      id, person_name, direction, total_amount_paise, paid_amount_paise,
      due_date, notes, is_settled, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      debt.id, debt.personName, debt.direction, debt.totalAmountPaise,
      debt.paidAmountPaise, debt.dueDate, debt.notes, debt.isSettled ? 1 : 0,
      debt.createdAt, debt.updatedAt,
    ]
  );
  return debt;
}

export async function updateDebt(debt: Debt): Promise<void> {
  const db = await getDb();
  const isSettled = debt.paidAmountPaise >= debt.totalAmountPaise ? 1 : 0;
  await db.runAsync(
    `UPDATE debts
     SET person_name = ?, direction = ?, total_amount_paise = ?, paid_amount_paise = ?,
         due_date = ?, notes = ?, is_settled = ?, updated_at = ?
     WHERE id = ?`,
    [
      debt.personName, debt.direction, debt.totalAmountPaise, debt.paidAmountPaise,
      debt.dueDate, debt.notes, isSettled, new Date().toISOString(), debt.id,
    ]
  );
}

/**
 * Records a partial or full debt repayment inside one atomic SQLite transaction.
 * When `accountId` is provided, logs a `repayment` transaction (signed) so it
 * updates the real account balance WITHOUT polluting income or consumption expense totals.
 */
export async function recordDebtPayment(params: {
  debtId: string;
  amountPaise: number;
  accountId: string | null;
}): Promise<void> {
  const db = await getDb();
  const now = new Date().toISOString();
  const payAmt = Math.max(0, Math.trunc(params.amountPaise));
  if (payAmt <= 0) return;

  await db.withTransactionAsync(async () => {
    const debt = await db.getFirstAsync<{
      person_name: string;
      direction: Debt['direction'];
      total_amount_paise: number;
      paid_amount_paise: number;
    }>('SELECT person_name, direction, total_amount_paise, paid_amount_paise FROM debts WHERE id = ?', [
      params.debtId,
    ]);
    if (!debt) return;

    const newPaid = Math.min(debt.total_amount_paise, debt.paid_amount_paise + payAmt);
    const settled = newPaid >= debt.total_amount_paise ? 1 : 0;

    await db.runAsync(
      `UPDATE debts SET paid_amount_paise = ?, is_settled = ?, updated_at = ? WHERE id = ?`,
      [newPaid, settled, now, params.debtId]
    );

    await db.runAsync(
      `INSERT INTO debt_repayments (id, debt_id, amount_paise, account_id, occurred_at, notes)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [createId('dre'), params.debtId, payAmt, params.accountId, now, null]
    );

    if (params.accountId) {
      // Negative = paying back money I owe; Positive = receiving money owed to me
      const signed = debt.direction === 'i_owe' ? -payAmt : payAmt;
      const desc =
        debt.direction === 'i_owe'
          ? `Repaid ${debt.person_name}`
          : `Collected from ${debt.person_name}`;
      await db.runAsync(
        `INSERT INTO transactions (
          id, type, amount_paise, account_id, to_account_id, category_id, subcategory_id, goal_id,
          description, notes, tags_json, occurred_at, is_recurring, recurring_rule_id, created_at, updated_at
        ) VALUES (?, 'repayment', ?, ?, NULL, NULL, NULL, NULL, ?, ?, '["debt"]', ?, 0, NULL, ?, ?)`,
        [
          createId('tx'),
          signed,
          params.accountId,
          desc,
          `Debt repayment (${debt.direction === 'i_owe' ? 'I owe' : 'Owed to me'})`,
          now,
          now,
          now,
        ]
      );
    }
  });
}

export async function deleteDebtById(id: string): Promise<void> {
  const db = await getDb();
  await db.runAsync('DELETE FROM debts WHERE id = ?', [id]);
}

// ─── Settings & Backup ───────────────────────────────────────────────────────

export async function setAppSetting(key: string, value: string): Promise<void> {
  const db = await getDb();
  await db.runAsync(
    'INSERT OR REPLACE INTO app_settings (key, value, updated_at) VALUES (?, ?, ?)',
    [key, value, new Date().toISOString()]
  );
}

export async function getThemeModeSetting(settings: Record<string, string>): Promise<ThemeMode> {
  const val = settings.theme_mode;
  if (val === 'light' || val === 'dark' || val === 'system') return val;
  return 'system';
}

export async function recordBackupMetadata(meta: BackupMetadata): Promise<void> {
  const db = await getDb();
  await db.runAsync(
    `INSERT OR REPLACE INTO backup_metadata (
      id, drive_file_id, created_at, schema_version, record_count,
      checksum_sha256, encrypted_size_bytes, status
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      meta.id, meta.driveFileId, meta.createdAt, meta.schemaVersion,
      meta.recordCount, meta.checksumSha256, meta.encryptedSizeBytes, meta.status,
    ]
  );
}

export async function exportDatabaseSnapshot(): Promise<{
  schemaVersion: number;
  exportedAt: string;
  recordCount: number;
  data: Record<string, unknown[]>;
}> {
  const db = await getDb();
  const tables = [
    'accounts',
    'categories',
    'subcategories',
    'goals',
    'transactions',
    'financial_pools',
    'pool_movements',
    'recovery_plans',
    'assets',
    'income_sources',
    'recurring_expenses',
    'budget_policies',
    'monthly_budgets',
    'budget_allocations',
    'investments',
    'debts',
    'debt_repayments',
    'quick_add_presets',
    'app_settings',
  ];

  const data: Record<string, unknown[]> = {};
  let recordCount = 0;
  for (const table of tables) {
    const rows = await db.getAllAsync(`SELECT * FROM ${table}`);
    data[table] = rows;
    recordCount += rows.length;
  }

  return {
    schemaVersion: SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    recordCount,
    data,
  };
}

/**
 * Clears all user financial records inside a single atomic transaction while preserving
 * system categories, default pools, theme, and PIN settings.
 * Re-seeds neutral zero-balance starter accounts so Vault stays immediately usable.
 */
export async function clearAllFinancialData(): Promise<void> {
  const db = await getDb();
  const now = new Date().toISOString();
  await db.withTransactionAsync(async () => {
    const tablesToClear = [
      'pool_movements',
      'recovery_plans',
      'debt_repayments',
      'transactions',
      'budget_allocations',
      'monthly_budgets',
      'income_sources',
      'recurring_expenses',
      'goals',
      'debts',
      'assets',
      'investments',
      'backup_metadata',
      'quick_add_presets',
      'accounts',
    ];
    for (const table of tablesToClear) {
      await db.runAsync(`DELETE FROM ${table}`);
    }

    // Re-seed neutral zero-balance accounts (never invent balances)
    await db.runAsync(
      `INSERT INTO accounts (id, name, type, purpose, description, opening_balance_paise, currency, bank_name, credit_limit_paise, is_active, created_at, updated_at)
       VALUES (?, ?, ?, ?, NULL, 0, 'INR', NULL, NULL, 1, ?, ?)`,
      ['acc_primary', 'Primary Bank', 'savings', 'everyday', now, now]
    );
    await db.runAsync(
      `INSERT INTO accounts (id, name, type, purpose, description, opening_balance_paise, currency, bank_name, credit_limit_paise, is_active, created_at, updated_at)
       VALUES (?, ?, ?, ?, NULL, 0, 'INR', NULL, NULL, 1, ?, ?)`,
      ['acc_cash', 'Cash Wallet', 'cash', 'everyday', now, now]
    );

    for (const preset of DEFAULT_QUICK_PRESETS) {
      await db.runAsync(
        `INSERT OR IGNORE INTO quick_add_presets (id, label, amount_paise, category_id, account_id, type, icon)
         VALUES (?, ?, ?, ?, 'acc_primary', ?, ?)`,
        [preset.id, preset.label, preset.amountPaise, preset.categoryId, preset.type, preset.icon]
      );
    }
  });
}
