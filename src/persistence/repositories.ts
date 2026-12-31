import {
  AllocationPreset,
  AllocationPresetItem,
  BackupMetadata,
  BillDefinition,
  BillInstance,
  Category,
  Debt,
  DebtPayment,
  MonthReview,
  Pool,
  PoolTransfer,
  Transaction,
  TransactionAudit,
  VaultStateData,
} from '../domain/types';
import { SqlDatabase } from './db';

interface PoolRow {
  id: string;
  name: string;
  description: string | null;
  icon: string;
  color: string;
  target_balance_paise: number | null;
  suggested_allocation_mode: Pool['suggestedAllocationMode'];
  suggested_allocation_value: number;
  rollover_policy: Pool['rolloverPolicy'];
  sort_order: number;
  is_archived: number;
  created_at: string;
  updated_at: string;
}

interface TransactionRow {
  id: string;
  type: Transaction['type'];
  amount_paise: number;
  pool_id: string | null;
  category_id: string | null;
  bill_instance_id: string | null;
  payee: string | null;
  note: string | null;
  occurred_date: string;
  occurred_time: string | null;
  is_override: number;
  override_reason: string | null;
  is_deleted: number;
  idempotency_key: string;
  created_at: string;
  updated_at: string;
}

function mapTransaction(r: TransactionRow): Transaction {
  return {
    id: r.id,
    type: r.type,
    amountPaise: r.amount_paise,
    poolId: r.pool_id,
    categoryId: r.category_id,
    billInstanceId: r.bill_instance_id,
    payee: r.payee,
    note: r.note,
    occurredDate: r.occurred_date,
    occurredTime: r.occurred_time,
    isOverride: r.is_override === 1,
    overrideReason: r.override_reason,
    isDeleted: r.is_deleted === 1,
    idempotencyKey: r.idempotency_key,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

export async function loadVaultState(db: SqlDatabase): Promise<VaultStateData> {
  const [
    poolRows,
    poolCatRows,
    catRows,
    txRows,
    auditRows,
    trRows,
    presetRows,
    billDefRows,
    billInstRows,
    reviewRows,
    debtRows,
    debtPaymentRows,
    settingRows,
    backupRows,
  ] = await Promise.all([
    db.getAllAsync<PoolRow>('SELECT * FROM pools ORDER BY is_archived ASC, sort_order ASC, name ASC'),
    db.getAllAsync<{ pool_id: string; category_id: string }>('SELECT pool_id, category_id FROM pool_categories'),
    db.getAllAsync<{
      id: string;
      name: string;
      kind: Category['kind'];
      icon: string;
      color: string;
      is_system: number;
      sort_order: number;
    }>('SELECT * FROM categories ORDER BY kind ASC, sort_order ASC, name ASC'),
    db.getAllAsync<TransactionRow>('SELECT * FROM transactions ORDER BY occurred_date DESC, created_at DESC'),
    db.getAllAsync<{
      id: string;
      transaction_id: string;
      action: TransactionAudit['action'];
      previous_json: string | null;
      next_json: string | null;
      created_at: string;
    }>('SELECT * FROM transaction_audit ORDER BY created_at DESC'),
    db.getAllAsync<{
      id: string;
      kind: PoolTransfer['kind'];
      from_pool_id: string | null;
      to_pool_id: string | null;
      amount_paise: number;
      note: string | null;
      month_key: string;
      rollover_action_key: string | null;
      idempotency_key: string;
      occurred_at: string;
      created_at: string;
    }>('SELECT * FROM pool_transfers ORDER BY occurred_at DESC, created_at DESC'),
    db.getAllAsync<{
      id: string;
      name: string;
      description: string | null;
      items_json: string;
      is_default: number;
      created_at: string;
      updated_at: string;
    }>('SELECT * FROM allocation_presets ORDER BY is_default DESC, name ASC'),
    db.getAllAsync<{
      id: string;
      name: string;
      category_id: string | null;
      default_pool_id: string | null;
      expected_amount_paise: number;
      recurrence: BillDefinition['recurrence'];
      due_day: number | null;
      start_date: string;
      end_date: string | null;
      payee: string | null;
      note: string | null;
      reminder_enabled: number;
      reminder_days_before: number;
      is_active: number;
      created_at: string;
      updated_at: string;
    }>('SELECT * FROM bill_definitions ORDER BY is_active DESC, name ASC'),
    db.getAllAsync<{
      id: string;
      bill_definition_id: string;
      due_date: string;
      expected_amount_paise: number;
      status: BillInstance['status'];
      linked_transaction_id: string | null;
      paid_from_pool_id: string | null;
      paid_at: string | null;
      created_at: string;
      updated_at: string;
    }>('SELECT * FROM bill_instances ORDER BY due_date ASC'),
    db.getAllAsync<{
      month_key: string;
      status: MonthReview['status'];
      snapshot_json: string;
      completed_at: string | null;
      updated_at: string;
    }>('SELECT * FROM month_reviews ORDER BY month_key DESC'),
    db.getAllAsync<{
      id: string;
      person_name: string;
      direction: Debt['direction'];
      total_amount_paise: number;
      paid_amount_paise: number;
      due_date: string | null;
      note: string | null;
      is_settled: number;
      created_at: string;
      updated_at: string;
    }>('SELECT * FROM debts ORDER BY is_settled ASC, created_at DESC'),
    db.getAllAsync<{
      id: string;
      debt_id: string;
      amount_paise: number;
      paid_date: string;
      note: string | null;
      created_at: string;
    }>('SELECT * FROM debt_payments ORDER BY paid_date DESC, created_at DESC'),
    db.getAllAsync<{ key: string; value: string }>('SELECT key, value FROM app_settings'),
    db.getAllAsync<{
      id: string;
      created_at: string;
      schema_version: number;
      record_count: number;
      checksum_sha256: string;
      size_bytes: number;
      status: BackupMetadata['status'];
      destination: string;
    }>('SELECT * FROM backup_metadata ORDER BY created_at DESC LIMIT 20'),
  ]);

  const poolCats = new Map<string, string[]>();
  for (const row of poolCatRows) {
    const arr = poolCats.get(row.pool_id) ?? [];
    arr.push(row.category_id);
    poolCats.set(row.pool_id, arr);
  }

  const pools: Pool[] = poolRows.map((p) => ({
    id: p.id,
    name: p.name,
    description: p.description,
    icon: p.icon,
    color: p.color,
    targetBalancePaise: p.target_balance_paise,
    suggestedAllocationMode: p.suggested_allocation_mode,
    suggestedAllocationValue: p.suggested_allocation_value,
    rolloverPolicy: p.rollover_policy,
    categoryIds: poolCats.get(p.id) ?? [],
    sortOrder: p.sort_order,
    isArchived: p.is_archived === 1,
    createdAt: p.created_at,
    updatedAt: p.updated_at,
  }));

  const categories: Category[] = catRows.map((c) => ({
    id: c.id,
    name: c.name,
    kind: c.kind,
    icon: c.icon,
    color: c.color,
    isSystem: c.is_system === 1,
    sortOrder: c.sort_order,
  }));

  const transactions = txRows.map(mapTransaction);

  const audits: TransactionAudit[] = auditRows.map((a) => ({
    id: a.id,
    transactionId: a.transaction_id,
    action: a.action,
    previousJson: a.previous_json,
    nextJson: a.next_json,
    createdAt: a.created_at,
  }));

  const transfers: PoolTransfer[] = trRows.map((t) => ({
    id: t.id,
    kind: t.kind,
    fromPoolId: t.from_pool_id,
    toPoolId: t.to_pool_id,
    amountPaise: t.amount_paise,
    note: t.note,
    monthKey: t.month_key,
    rolloverActionKey: t.rollover_action_key,
    idempotencyKey: t.idempotency_key,
    occurredAt: t.occurred_at,
    createdAt: t.created_at,
  }));

  const presets: AllocationPreset[] = presetRows.map((p) => {
    let items: AllocationPresetItem[] = [];
    try {
      items = JSON.parse(p.items_json) as AllocationPresetItem[];
    } catch {
      items = [];
    }
    return {
      id: p.id,
      name: p.name,
      description: p.description,
      items,
      isDefault: p.is_default === 1,
      createdAt: p.created_at,
      updatedAt: p.updated_at,
    };
  });

  const billDefinitions: BillDefinition[] = billDefRows.map((d) => ({
    id: d.id,
    name: d.name,
    categoryId: d.category_id,
    defaultPoolId: d.default_pool_id,
    expectedAmountPaise: d.expected_amount_paise,
    recurrence: d.recurrence,
    dueDay: d.due_day,
    startDate: d.start_date,
    endDate: d.end_date,
    payee: d.payee,
    note: d.note,
    reminderEnabled: d.reminder_enabled === 1,
    reminderDaysBefore: d.reminder_days_before,
    isActive: d.is_active === 1,
    createdAt: d.created_at,
    updatedAt: d.updated_at,
  }));

  const billInstances: BillInstance[] = billInstRows.map((i) => ({
    id: i.id,
    billDefinitionId: i.bill_definition_id,
    dueDate: i.due_date,
    expectedAmountPaise: i.expected_amount_paise,
    status: i.status,
    linkedTransactionId: i.linked_transaction_id,
    paidFromPoolId: i.paid_from_pool_id,
    paidAt: i.paid_at,
    createdAt: i.created_at,
    updatedAt: i.updated_at,
  }));

  const monthReviews: MonthReview[] = reviewRows.map((r) => ({
    monthKey: r.month_key,
    status: r.status,
    snapshotJson: r.snapshot_json,
    completedAt: r.completed_at,
    updatedAt: r.updated_at,
  }));

  const debts: Debt[] = debtRows.map((d) => ({
    id: d.id,
    personName: d.person_name,
    direction: d.direction,
    totalAmountPaise: d.total_amount_paise,
    paidAmountPaise: d.paid_amount_paise,
    dueDate: d.due_date,
    note: d.note,
    isSettled: d.is_settled === 1,
    createdAt: d.created_at,
    updatedAt: d.updated_at,
  }));

  const debtPayments: DebtPayment[] = debtPaymentRows.map((p) => ({
    id: p.id,
    debtId: p.debt_id,
    amountPaise: p.amount_paise,
    paidDate: p.paid_date,
    note: p.note,
    createdAt: p.created_at,
  }));

  const settings: Record<string, string> = {};
  for (const s of settingRows) settings[s.key] = s.value;

  const backups: BackupMetadata[] = backupRows.map((b) => ({
    id: b.id,
    createdAt: b.created_at,
    schemaVersion: b.schema_version,
    recordCount: b.record_count,
    checksumSha256: b.checksum_sha256,
    sizeBytes: b.size_bytes,
    status: b.status,
    destination: b.destination,
  }));

  return {
    pools,
    categories,
    transactions,
    audits,
    transfers,
    presets,
    billDefinitions,
    billInstances,
    monthReviews,
    debts,
    debtPayments,
    settings,
    backups,
  };
}

export async function findTransactionById(db: SqlDatabase, id: string): Promise<Transaction | null> {
  const row = await db.getFirstAsync<TransactionRow>('SELECT * FROM transactions WHERE id = ?', [id]);
  return row ? mapTransaction(row) : null;
}

export async function findTransactionByIdempotencyKey(
  db: SqlDatabase,
  key: string
): Promise<Transaction | null> {
  const row = await db.getFirstAsync<TransactionRow>(
    'SELECT * FROM transactions WHERE idempotency_key = ?',
    [key]
  );
  return row ? mapTransaction(row) : null;
}

export async function insertAuditEntry(
  db: SqlDatabase,
  entry: TransactionAudit
): Promise<void> {
  await db.runAsync(
    `INSERT INTO transaction_audit (id, transaction_id, action, previous_json, next_json, created_at)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [entry.id, entry.transactionId, entry.action, entry.previousJson, entry.nextJson, entry.createdAt]
  );
}

export async function upsertSetting(db: SqlDatabase, key: string, value: string): Promise<void> {
  const now = new Date().toISOString();
  await db.runAsync(
    'INSERT OR REPLACE INTO app_settings (key, value, updated_at) VALUES (?, ?, ?)',
    [key, value, now]
  );
}

export async function insertBackupMetadata(db: SqlDatabase, meta: BackupMetadata): Promise<void> {
  await db.runAsync(
    `INSERT INTO backup_metadata (id, created_at, schema_version, record_count, checksum_sha256, size_bytes, status, destination)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      meta.id,
      meta.createdAt,
      meta.schemaVersion,
      meta.recordCount,
      meta.checksumSha256,
      meta.sizeBytes,
      meta.status,
      meta.destination,
    ]
  );
}

/**
 * Replaces all domain tables atomically from a validated backup payload.
 * Runs inside a single exclusive transaction so corruption or interruption rolls back completely.
 */
export async function replaceAllDataFromBackup(
  db: SqlDatabase,
  data: Omit<VaultStateData, 'backups'>
): Promise<void> {
  await db.withTransactionAsync(async () => {
    await db.execAsync(`
      DELETE FROM bill_instances;
      DELETE FROM bill_definitions;
      DELETE FROM transaction_audit;
      DELETE FROM transactions;
      DELETE FROM pool_transfers;
      DELETE FROM pool_categories;
      DELETE FROM allocation_presets;
      DELETE FROM month_reviews;
      DELETE FROM debt_payments;
      DELETE FROM debts;
      DELETE FROM pools;
      DELETE FROM categories;
      DELETE FROM app_settings;
    `);

    for (const c of data.categories) {
      await db.runAsync(
        `INSERT INTO categories (id, name, kind, icon, color, is_system, sort_order)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [c.id, c.name, c.kind, c.icon, c.color, c.isSystem ? 1 : 0, c.sortOrder]
      );
    }

    for (const p of data.pools) {
      await db.runAsync(
        `INSERT INTO pools (
          id, name, description, icon, color, target_balance_paise,
          suggested_allocation_mode, suggested_allocation_value,
          rollover_policy, sort_order, is_archived, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          p.id,
          p.name,
          p.description ?? null,
          p.icon,
          p.color,
          p.targetBalancePaise ?? null,
          p.suggestedAllocationMode,
          p.suggestedAllocationValue,
          p.rolloverPolicy,
          p.sortOrder,
          p.isArchived ? 1 : 0,
          p.createdAt,
          p.updatedAt,
        ]
      );
      for (const catId of p.categoryIds ?? []) {
        await db.runAsync(
          'INSERT OR IGNORE INTO pool_categories (pool_id, category_id) VALUES (?, ?)',
          [p.id, catId]
        );
      }
    }

    for (const tx of data.transactions) {
      await db.runAsync(
        `INSERT INTO transactions (
          id, type, amount_paise, pool_id, category_id, bill_instance_id, payee, note,
          occurred_date, occurred_time, is_override, override_reason, is_deleted,
          idempotency_key, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          tx.id,
          tx.type,
          tx.amountPaise,
          tx.poolId ?? null,
          tx.categoryId ?? null,
          tx.billInstanceId ?? null,
          tx.payee ?? null,
          tx.note ?? null,
          tx.occurredDate,
          tx.occurredTime ?? null,
          tx.isOverride ? 1 : 0,
          tx.overrideReason ?? null,
          tx.isDeleted ? 1 : 0,
          tx.idempotencyKey,
          tx.createdAt,
          tx.updatedAt,
        ]
      );
    }

    for (const a of data.audits) {
      await db.runAsync(
        `INSERT INTO transaction_audit (id, transaction_id, action, previous_json, next_json, created_at)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [a.id, a.transactionId, a.action, a.previousJson ?? null, a.nextJson ?? null, a.createdAt]
      );
    }

    for (const tr of data.transfers) {
      await db.runAsync(
        `INSERT INTO pool_transfers (
          id, kind, from_pool_id, to_pool_id, amount_paise, note, month_key,
          rollover_action_key, idempotency_key, occurred_at, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          tr.id,
          tr.kind,
          tr.fromPoolId ?? null,
          tr.toPoolId ?? null,
          tr.amountPaise,
          tr.note ?? null,
          tr.monthKey,
          tr.rolloverActionKey ?? null,
          tr.idempotencyKey,
          tr.occurredAt,
          tr.createdAt,
        ]
      );
    }

    for (const pr of data.presets) {
      await db.runAsync(
        `INSERT INTO allocation_presets (id, name, description, items_json, is_default, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [
          pr.id,
          pr.name,
          pr.description ?? null,
          JSON.stringify(pr.items),
          pr.isDefault ? 1 : 0,
          pr.createdAt,
          pr.updatedAt,
        ]
      );
    }

    for (const d of data.billDefinitions) {
      await db.runAsync(
        `INSERT INTO bill_definitions (
          id, name, category_id, default_pool_id, expected_amount_paise, recurrence,
          due_day, start_date, end_date, payee, note, reminder_enabled,
          reminder_days_before, is_active, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          d.id,
          d.name,
          d.categoryId ?? null,
          d.defaultPoolId ?? null,
          d.expectedAmountPaise,
          d.recurrence,
          d.dueDay ?? null,
          d.startDate,
          d.endDate ?? null,
          d.payee ?? null,
          d.note ?? null,
          d.reminderEnabled ? 1 : 0,
          d.reminderDaysBefore,
          d.isActive ? 1 : 0,
          d.createdAt,
          d.updatedAt,
        ]
      );
    }

    for (const i of data.billInstances) {
      await db.runAsync(
        `INSERT INTO bill_instances (
          id, bill_definition_id, due_date, expected_amount_paise, status,
          linked_transaction_id, paid_from_pool_id, paid_at, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          i.id,
          i.billDefinitionId,
          i.dueDate,
          i.expectedAmountPaise,
          i.status,
          i.linkedTransactionId ?? null,
          i.paidFromPoolId ?? null,
          i.paidAt ?? null,
          i.createdAt,
          i.updatedAt,
        ]
      );
    }

    for (const mr of data.monthReviews) {
      await db.runAsync(
        `INSERT INTO month_reviews (month_key, status, snapshot_json, completed_at, updated_at)
         VALUES (?, ?, ?, ?, ?)`,
        [mr.monthKey, mr.status, mr.snapshotJson, mr.completedAt ?? null, mr.updatedAt]
      );
    }

    for (const d of data.debts ?? []) {
      await db.runAsync(
        `INSERT INTO debts (
          id, person_name, direction, total_amount_paise, paid_amount_paise,
          due_date, note, is_settled, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          d.id,
          d.personName,
          d.direction,
          d.totalAmountPaise,
          d.paidAmountPaise ?? 0,
          d.dueDate ?? null,
          d.note ?? null,
          d.isSettled ? 1 : 0,
          d.createdAt,
          d.updatedAt,
        ]
      );
    }

    for (const dp of data.debtPayments ?? []) {
      await db.runAsync(
        `INSERT INTO debt_payments (id, debt_id, amount_paise, paid_date, note, created_at)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [dp.id, dp.debtId, dp.amountPaise, dp.paidDate, dp.note ?? null, dp.createdAt]
      );
    }

    const now = new Date().toISOString();
    for (const [k, v] of Object.entries(data.settings)) {
      await db.runAsync(
        'INSERT OR REPLACE INTO app_settings (key, value, updated_at) VALUES (?, ?, ?)',
        [k, v, now]
      );
    }
  });
}
