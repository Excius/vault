import { evaluateAllocation } from '../domain/allocation';
import { generateDueDatesForBill } from '../domain/bills';
import { addDays, getTodayDate } from '../domain/dates';
import { computeLedgerSnapshot, getPoolBalancePaise } from '../domain/ledger';
import { formatPaise } from '../domain/money';
import { buildRolloverActionKey, computeMonthReviewSummaries } from '../domain/rollover';
import {
  AllocationPreset,
  BillDefinition,
  Category,
  Debt,
  ISODate,
  MonthKey,
  Paise,
  Pool,
  PoolTransfer,
  Transaction,
} from '../domain/types';
import {
  allocationCommitSchema,
  billDefinitionInputSchema,
  categoryInputSchema,
  debtInputSchema,
  debtPaymentInputSchema,
  poolInputSchema,
  presetInputSchema,
  transactionInputSchema,
  transferInputSchema,
} from '../domain/validation';
import { SqlDatabase } from '../persistence/db';
import {
  findTransactionById,
  findTransactionByIdempotencyKey,
  insertAuditEntry,
  loadVaultState,
} from '../persistence/repositories';
import { createId, createIdempotencyKey } from '../utils/id';

// ─── Helper: Assert Invariant ────────────────────────────────────────────────

async function assertInvariant(db: SqlDatabase): Promise<void> {
  const state = await loadVaultState(db);
  const snapshot = computeLedgerSnapshot(state.pools, state.transactions, state.transfers);
  if (!snapshot.invariantHolds) {
    throw new Error(
      `Accounting invariant violated: total=${snapshot.totalBalancePaise}, unallocated=${snapshot.unallocatedBalancePaise}, allocated=${snapshot.totalAllocatedPaise}`
    );
  }
}

// ─── Pools ───────────────────────────────────────────────────────────────────

export async function savePoolCommand(
  db: SqlDatabase,
  rawInput: unknown
): Promise<Pool> {
  const input = poolInputSchema.parse(rawInput);
  const now = new Date().toISOString();
  const id = input.id ?? createId('pool');

  await db.withTransactionAsync(async () => {
    const existing = await db.getFirstAsync<{ id: string; sort_order: number; is_archived: number; created_at: string }>(
      'SELECT id, sort_order, is_archived, created_at FROM pools WHERE id = ?',
      [id]
    );

    if (existing) {
      await db.runAsync(
        `UPDATE pools
         SET name = ?, description = ?, icon = ?, color = ?, target_balance_paise = ?,
             suggested_allocation_mode = ?, suggested_allocation_value = ?,
             rollover_policy = ?, updated_at = ?
         WHERE id = ?`,
        [
          input.name,
          input.description ?? null,
          input.icon,
          input.color,
          input.targetBalancePaise ?? null,
          input.suggestedAllocationMode,
          input.suggestedAllocationMode === 'none' ? 0 : input.suggestedAllocationValue,
          input.rolloverPolicy,
          now,
          id,
        ]
      );
    } else {
      const maxSort = await db.getFirstAsync<{ m: number | null }>('SELECT MAX(sort_order) as m FROM pools');
      const nextSort = (maxSort?.m ?? -1) + 1;
      await db.runAsync(
        `INSERT INTO pools (
          id, name, description, icon, color, target_balance_paise,
          suggested_allocation_mode, suggested_allocation_value,
          rollover_policy, sort_order, is_archived, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)`,
        [
          id,
          input.name,
          input.description ?? null,
          input.icon,
          input.color,
          input.targetBalancePaise ?? null,
          input.suggestedAllocationMode,
          input.suggestedAllocationMode === 'none' ? 0 : input.suggestedAllocationValue,
          input.rolloverPolicy,
          nextSort,
          now,
          now,
        ]
      );
    }

    await db.runAsync('DELETE FROM pool_categories WHERE pool_id = ?', [id]);
    for (const catId of input.categoryIds) {
      await db.runAsync(
        'INSERT OR IGNORE INTO pool_categories (pool_id, category_id) VALUES (?, ?)',
        [id, catId]
      );
    }
  });

  const state = await loadVaultState(db);
  const pool = state.pools.find((p) => p.id === id);
  if (!pool) throw new Error('Failed to load saved pool');
  return pool;
}

export async function setPoolArchivedCommand(
  db: SqlDatabase,
  poolId: string,
  archived: boolean
): Promise<void> {
  const now = new Date().toISOString();
  await db.runAsync('UPDATE pools SET is_archived = ?, updated_at = ? WHERE id = ?', [
    archived ? 1 : 0,
    now,
    poolId,
  ]);
  await assertInvariant(db);
}

export async function reorderPoolsCommand(
  db: SqlDatabase,
  orderedPoolIds: string[]
): Promise<void> {
  const now = new Date().toISOString();
  await db.withTransactionAsync(async () => {
    for (let i = 0; i < orderedPoolIds.length; i++) {
      await db.runAsync('UPDATE pools SET sort_order = ?, updated_at = ? WHERE id = ?', [
        i,
        now,
        orderedPoolIds[i],
      ]);
    }
  });
}

// ─── Categories ──────────────────────────────────────────────────────────────

export async function saveCategoryCommand(
  db: SqlDatabase,
  rawInput: unknown
): Promise<Category> {
  const input = categoryInputSchema.parse(rawInput);
  const id = input.id ?? createId('cat');

  const existing = await db.getFirstAsync<{ id: string }>('SELECT id FROM categories WHERE id = ?', [id]);
  if (existing) {
    await db.runAsync(
      'UPDATE categories SET name = ?, icon = ?, color = ? WHERE id = ?',
      [input.name, input.icon, input.color, id]
    );
  } else {
    const maxSort = await db.getFirstAsync<{ m: number | null }>(
      'SELECT MAX(sort_order) as m FROM categories WHERE kind = ?',
      [input.kind]
    );
    await db.runAsync(
      'INSERT INTO categories (id, name, kind, icon, color, is_system, sort_order) VALUES (?, ?, ?, ?, ?, 0, ?)',
      [id, input.name, input.kind, input.icon, input.color, (maxSort?.m ?? 0) + 1]
    );
  }

  const state = await loadVaultState(db);
  const cat = state.categories.find((c) => c.id === id);
  if (!cat) throw new Error('Failed to load saved category');
  return cat;
}

export async function deleteCategoryCommand(db: SqlDatabase, categoryId: string): Promise<void> {
  const row = await db.getFirstAsync<{ is_system: number }>(
    'SELECT is_system FROM categories WHERE id = ?',
    [categoryId]
  );
  if (!row) return;
  if (row.is_system === 1) {
    throw new Error('Default categories cannot be deleted.');
  }
  await db.runAsync('DELETE FROM categories WHERE id = ?', [categoryId]);
}

// ─── Transactions (Opening Balance, Income, Expense, Refund, Correction) ─────

export async function recordTransactionCommand(
  db: SqlDatabase,
  rawInput: unknown
): Promise<Transaction> {
  const input = transactionInputSchema.parse(rawInput);
  const idemKey = input.idempotencyKey ?? createIdempotencyKey(input.type);

  // Idempotency guard: duplicate submission returns the original transaction cleanly
  const dup = await findTransactionByIdempotencyKey(db, idemKey);
  if (dup) return dup;

  const now = new Date().toISOString();
  let created!: Transaction;

  await db.withTransactionAsync(async () => {
    const state = await loadVaultState(db);
    const snapshot = computeLedgerSnapshot(state.pools, state.transactions, state.transfers);

    const poolId =
      input.type === 'opening_balance' || input.type === 'income'
        ? null
        : input.poolId ?? null;

    if (poolId) {
      const pool = state.pools.find((p) => p.id === poolId);
      if (!pool) throw new Error('Selected pool does not exist.');
    }

    let isOverride = false;
    let overrideReason: string | null = null;

    if (input.type === 'expense') {
      const available = getPoolBalancePaise(snapshot, poolId!);
      if (input.amountPaise > available) {
        if (!input.allowOverride) {
          throw new Error(
            `Insufficient pool balance (${formatPaise(available)} available, need ${formatPaise(input.amountPaise)}). Enable override to continue.`
          );
        }
        isOverride = true;
        overrideReason = input.overrideReason?.trim() || 'User-confirmed pool override';
      }
    }

    // If linked to a bill instance, verify it isn't already paid
    if (input.billInstanceId) {
      const billRow = await db.getFirstAsync<{ id: string; status: string; linked_transaction_id: string | null }>(
        'SELECT id, status, linked_transaction_id FROM bill_instances WHERE id = ?',
        [input.billInstanceId]
      );
      if (!billRow) throw new Error('Bill instance not found.');
      if (billRow.status === 'paid' && billRow.linked_transaction_id) {
        throw new Error('This bill is already marked paid by another expense.');
      }
      if (input.type !== 'expense') {
        throw new Error('Only an expense can be linked to mark a bill as paid.');
      }
    }

    created = {
      id: createId('tx'),
      type: input.type,
      amountPaise: input.amountPaise,
      poolId,
      categoryId: input.categoryId ?? null,
      billInstanceId: input.billInstanceId ?? null,
      payee: input.payee ?? null,
      note: input.note ?? null,
      occurredDate: input.occurredDate,
      occurredTime: input.occurredTime ?? null,
      isOverride,
      overrideReason,
      isDeleted: false,
      idempotencyKey: idemKey,
      createdAt: now,
      updatedAt: now,
    };

    await db.runAsync(
      `INSERT INTO transactions (
        id, type, amount_paise, pool_id, category_id, bill_instance_id, payee, note,
        occurred_date, occurred_time, is_override, override_reason, is_deleted,
        idempotency_key, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?)`,
      [
        created.id,
        created.type,
        created.amountPaise,
        created.poolId,
        created.categoryId,
        created.billInstanceId,
        created.payee,
        created.note,
        created.occurredDate,
        created.occurredTime,
        created.isOverride ? 1 : 0,
        created.overrideReason,
        created.idempotencyKey,
        created.createdAt,
        created.updatedAt,
      ]
    );

    if (created.billInstanceId) {
      await db.runAsync(
        `UPDATE bill_instances
         SET status = 'paid', linked_transaction_id = ?, paid_from_pool_id = ?, paid_at = ?, updated_at = ?
         WHERE id = ?`,
        [created.id, created.poolId, now, now, created.billInstanceId]
      );
    }

    await insertAuditEntry(db, {
      id: createId('aud'),
      transactionId: created.id,
      action: 'created',
      previousJson: null,
      nextJson: JSON.stringify(created),
      createdAt: now,
    });
  });

  await assertInvariant(db);
  return created;
}

export async function editTransactionCommand(
  db: SqlDatabase,
  txId: string,
  patch: {
    amountPaise?: Paise;
    poolId?: string | null;
    categoryId?: string | null;
    payee?: string | null;
    note?: string | null;
    occurredDate?: ISODate;
    occurredTime?: string | null;
    allowOverride?: boolean;
    overrideReason?: string | null;
  }
): Promise<Transaction> {
  const now = new Date().toISOString();
  let updated!: Transaction;

  await db.withTransactionAsync(async () => {
    const prev = await findTransactionById(db, txId);
    if (!prev || prev.isDeleted) {
      throw new Error('Transaction not found.');
    }

    const nextAmount = patch.amountPaise ?? prev.amountPaise;
    const nextPoolId =
      prev.type === 'opening_balance' || prev.type === 'income'
        ? null
        : patch.poolId !== undefined
          ? patch.poolId
          : prev.poolId;

    if (prev.type === 'correction' && nextAmount === 0) {
      throw new Error('Correction amount cannot be zero.');
    }
    if (prev.type !== 'correction' && nextAmount <= 0) {
      throw new Error('Amount must be greater than zero.');
    }
    if ((prev.type === 'expense' || prev.type === 'refund') && !nextPoolId) {
      throw new Error('Choose a pool for this transaction.');
    }

    let isOverride = prev.isOverride;
    let overrideReason = prev.overrideReason;

    if (prev.type === 'expense') {
      const state = await loadVaultState(db);
      // Compute pool balance as if previous expense weren't applied yet
      const withoutPrev = state.transactions.filter((t) => t.id !== prev.id);
      const snap = computeLedgerSnapshot(state.pools, withoutPrev, state.transfers);
      const available = getPoolBalancePaise(snap, nextPoolId!);
      if (nextAmount > available) {
        if (!patch.allowOverride && !prev.isOverride) {
          throw new Error(
            `Pool only has ${formatPaise(available)} available for this edit. Confirm override to proceed.`
          );
        }
        isOverride = true;
        overrideReason = patch.overrideReason?.trim() || prev.overrideReason || 'Edited with override';
      } else {
        isOverride = false;
        overrideReason = null;
      }
    }

    updated = {
      ...prev,
      amountPaise: nextAmount,
      poolId: nextPoolId,
      categoryId: patch.categoryId !== undefined ? patch.categoryId : prev.categoryId,
      payee: patch.payee !== undefined ? patch.payee : prev.payee,
      note: patch.note !== undefined ? patch.note : prev.note,
      occurredDate: patch.occurredDate ?? prev.occurredDate,
      occurredTime: patch.occurredTime !== undefined ? patch.occurredTime : prev.occurredTime,
      isOverride,
      overrideReason,
      updatedAt: now,
    };

    await db.runAsync(
      `UPDATE transactions
       SET amount_paise = ?, pool_id = ?, category_id = ?, payee = ?, note = ?,
           occurred_date = ?, occurred_time = ?, is_override = ?, override_reason = ?, updated_at = ?
       WHERE id = ?`,
      [
        updated.amountPaise,
        updated.poolId,
        updated.categoryId,
        updated.payee,
        updated.note,
        updated.occurredDate,
        updated.occurredTime,
        updated.isOverride ? 1 : 0,
        updated.overrideReason,
        updated.updatedAt,
        updated.id,
      ]
    );

    // Keep linked bill's paid_from_pool_id aligned if edited
    if (updated.billInstanceId) {
      await db.runAsync(
        'UPDATE bill_instances SET paid_from_pool_id = ?, updated_at = ? WHERE id = ?',
        [updated.poolId, now, updated.billInstanceId]
      );
    }

    await insertAuditEntry(db, {
      id: createId('aud'),
      transactionId: updated.id,
      action: 'edited',
      previousJson: JSON.stringify(prev),
      nextJson: JSON.stringify(updated),
      createdAt: now,
    });
  });

  await assertInvariant(db);
  return updated;
}

export async function deleteTransactionCommand(db: SqlDatabase, txId: string): Promise<void> {
  const now = new Date().toISOString();
  await db.withTransactionAsync(async () => {
    const prev = await findTransactionById(db, txId);
    if (!prev || prev.isDeleted) return;

    await db.runAsync(
      'UPDATE transactions SET is_deleted = 1, updated_at = ? WHERE id = ?',
      [now, txId]
    );

    // If this expense paid a bill, revert that bill back to unpaid cleanly
    if (prev.billInstanceId) {
      await db.runAsync(
        `UPDATE bill_instances
         SET status = 'unpaid', linked_transaction_id = NULL, paid_from_pool_id = NULL, paid_at = NULL, updated_at = ?
         WHERE id = ? AND linked_transaction_id = ?`,
        [now, prev.billInstanceId, txId]
      );
    }

    await insertAuditEntry(db, {
      id: createId('aud'),
      transactionId: txId,
      action: 'deleted',
      previousJson: JSON.stringify(prev),
      nextJson: JSON.stringify({ ...prev, isDeleted: true, updatedAt: now }),
      createdAt: now,
    });
  });

  await assertInvariant(db);
}

// ─── Allocations & Transfers ─────────────────────────────────────────────────

export async function commitAllocationCommand(
  db: SqlDatabase,
  rawInput: unknown
): Promise<PoolTransfer[]> {
  const input = allocationCommitSchema.parse(rawInput);
  const baseIdemKey = input.idempotencyKey ?? createIdempotencyKey('alloc');
  const now = new Date().toISOString();
  const created: PoolTransfer[] = [];

  await db.withTransactionAsync(async () => {
    // Check if batch already committed (idempotent retry)
    const existingBatch = await db.getAllAsync<{ id: string }>(
      'SELECT id FROM pool_transfers WHERE idempotency_key LIKE ?',
      [`${baseIdemKey}:%`]
    );
    if (existingBatch.length > 0) return;

    const state = await loadVaultState(db);
    const snapshot = computeLedgerSnapshot(state.pools, state.transactions, state.transfers);
    const preview = evaluateAllocation(
      input.baseAmountPaise,
      snapshot.unallocatedBalancePaise,
      input.lines
    );

    if (!preview.isValid) {
      throw new Error(preview.errors[0] ?? 'Allocation is invalid.');
    }

    const activePoolIds = new Set(state.pools.filter((p) => !p.isArchived).map((p) => p.id));
    for (const line of preview.lines) {
      if (line.computedPaise <= 0) continue;
      if (!activePoolIds.has(line.poolId)) {
        throw new Error('Cannot allocate to an archived or missing pool.');
      }

      const tr: PoolTransfer = {
        id: createId('tr'),
        kind: 'allocation',
        fromPoolId: null,
        toPoolId: line.poolId,
        amountPaise: line.computedPaise,
        note: input.note?.trim() || null,
        monthKey: input.monthKey,
        rolloverActionKey: null,
        idempotencyKey: `${baseIdemKey}:${line.poolId}`,
        occurredAt: now,
        createdAt: now,
      };

      await db.runAsync(
        `INSERT INTO pool_transfers (
          id, kind, from_pool_id, to_pool_id, amount_paise, note, month_key,
          rollover_action_key, idempotency_key, occurred_at, created_at
        ) VALUES (?, ?, NULL, ?, ?, ?, ?, NULL, ?, ?, ?)`,
        [tr.id, tr.kind, tr.toPoolId, tr.amountPaise, tr.note, tr.monthKey, tr.idempotencyKey, tr.occurredAt, tr.createdAt]
      );
      created.push(tr);
    }
  });

  await assertInvariant(db);
  return created;
}

export async function recordTransferCommand(
  db: SqlDatabase,
  rawInput: unknown
): Promise<PoolTransfer> {
  const input = transferInputSchema.parse(rawInput);
  const idemKey = input.idempotencyKey ?? createIdempotencyKey('tr');
  const now = new Date().toISOString();

  const existing = await db.getFirstAsync<{ id: string }>(
    'SELECT id FROM pool_transfers WHERE idempotency_key = ?',
    [idemKey]
  );
  if (existing) {
    const state = await loadVaultState(db);
    return state.transfers.find((t) => t.id === existing.id)!;
  }

  let created!: PoolTransfer;

  await db.withTransactionAsync(async () => {
    const state = await loadVaultState(db);
    const snapshot = computeLedgerSnapshot(state.pools, state.transactions, state.transfers);

    const availableSource =
      input.fromPoolId === null
        ? snapshot.unallocatedBalancePaise
        : getPoolBalancePaise(snapshot, input.fromPoolId);

    if (input.amountPaise > availableSource) {
      throw new Error(
        `Insufficient balance in source (${formatPaise(availableSource)} available, tried to move ${formatPaise(input.amountPaise)}).`
      );
    }

    const kind: PoolTransfer['kind'] =
      input.fromPoolId === null
        ? 'allocation'
        : input.toPoolId === null
          ? 'deallocation'
          : 'pool_transfer';

    created = {
      id: createId('tr'),
      kind,
      fromPoolId: input.fromPoolId,
      toPoolId: input.toPoolId,
      amountPaise: input.amountPaise,
      note: input.note?.trim() || null,
      monthKey: input.monthKey,
      rolloverActionKey: null,
      idempotencyKey: idemKey,
      occurredAt: now,
      createdAt: now,
    };

    await db.runAsync(
      `INSERT INTO pool_transfers (
        id, kind, from_pool_id, to_pool_id, amount_paise, note, month_key,
        rollover_action_key, idempotency_key, occurred_at, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, NULL, ?, ?, ?)`,
      [
        created.id,
        created.kind,
        created.fromPoolId,
        created.toPoolId,
        created.amountPaise,
        created.note,
        created.monthKey,
        created.idempotencyKey,
        created.occurredAt,
        created.createdAt,
      ]
    );
  });

  await assertInvariant(db);
  return created;
}

// ─── Allocation Presets ──────────────────────────────────────────────────────

export async function savePresetCommand(
  db: SqlDatabase,
  rawInput: unknown
): Promise<AllocationPreset> {
  const input = presetInputSchema.parse(rawInput);
  const now = new Date().toISOString();
  const id = input.id ?? createId('pre');

  await db.withTransactionAsync(async () => {
    if (input.isDefault) {
      await db.runAsync('UPDATE allocation_presets SET is_default = 0');
    }
    const existing = await db.getFirstAsync<{ id: string }>('SELECT id FROM allocation_presets WHERE id = ?', [id]);
    if (existing) {
      await db.runAsync(
        `UPDATE allocation_presets SET name = ?, description = ?, items_json = ?, is_default = ?, updated_at = ?
         WHERE id = ?`,
        [input.name, input.description ?? null, JSON.stringify(input.items), input.isDefault ? 1 : 0, now, id]
      );
    } else {
      await db.runAsync(
        `INSERT INTO allocation_presets (id, name, description, items_json, is_default, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [id, input.name, input.description ?? null, JSON.stringify(input.items), input.isDefault ? 1 : 0, now, now]
      );
    }
  });

  const state = await loadVaultState(db);
  return state.presets.find((p) => p.id === id)!;
}

export async function deletePresetCommand(db: SqlDatabase, presetId: string): Promise<void> {
  await db.runAsync('DELETE FROM allocation_presets WHERE id = ?', [presetId]);
}

// ─── Bills ───────────────────────────────────────────────────────────────────

export async function syncBillInstancesCommand(
  db: SqlDatabase,
  horizonDaysAhead = 90,
  today: ISODate = getTodayDate()
): Promise<number> {
  const horizon = addDays(today, horizonDaysAhead);
  const now = new Date().toISOString();
  let inserted = 0;

  await db.withTransactionAsync(async () => {
    const state = await loadVaultState(db);
    for (const def of state.billDefinitions) {
      if (!def.isActive) continue;
      const existingDates = new Set(
        state.billInstances
          .filter((i) => i.billDefinitionId === def.id)
          .map((i) => i.dueDate)
      );
      const missingDates = generateDueDatesForBill(def, horizon, existingDates);
      for (const dueDate of missingDates) {
        await db.runAsync(
          `INSERT OR IGNORE INTO bill_instances (
            id, bill_definition_id, due_date, expected_amount_paise, status,
            linked_transaction_id, paid_from_pool_id, paid_at, created_at, updated_at
          ) VALUES (?, ?, ?, ?, 'unpaid', NULL, NULL, NULL, ?, ?)`,
          [createId('binst'), def.id, dueDate, def.expectedAmountPaise, now, now]
        );
        inserted += 1;
      }
    }
  });

  return inserted;
}

export async function saveBillDefinitionCommand(
  db: SqlDatabase,
  rawInput: unknown
): Promise<BillDefinition> {
  const input = billDefinitionInputSchema.parse(rawInput);
  const now = new Date().toISOString();
  const id = input.id ?? createId('bdef');

  await db.withTransactionAsync(async () => {
    const existing = await db.getFirstAsync<{ id: string }>('SELECT id FROM bill_definitions WHERE id = ?', [id]);
    if (existing) {
      await db.runAsync(
        `UPDATE bill_definitions
         SET name = ?, category_id = ?, default_pool_id = ?, expected_amount_paise = ?,
             recurrence = ?, due_day = ?, start_date = ?, end_date = ?, payee = ?, note = ?,
             reminder_enabled = ?, reminder_days_before = ?, is_active = ?, updated_at = ?
         WHERE id = ?`,
        [
          input.name,
          input.categoryId ?? null,
          input.defaultPoolId ?? null,
          input.expectedAmountPaise,
          input.recurrence,
          input.dueDay ?? null,
          input.startDate,
          input.endDate ?? null,
          input.payee ?? null,
          input.note ?? null,
          input.reminderEnabled ? 1 : 0,
          input.reminderDaysBefore,
          input.isActive ? 1 : 0,
          now,
          id,
        ]
      );
      // Keep unpaid future instances' expected amount synced when rule amount changes
      await db.runAsync(
        `UPDATE bill_instances SET expected_amount_paise = ?, updated_at = ?
         WHERE bill_definition_id = ? AND status = 'unpaid'`,
        [input.expectedAmountPaise, now, id]
      );
    } else {
      await db.runAsync(
        `INSERT INTO bill_definitions (
          id, name, category_id, default_pool_id, expected_amount_paise, recurrence,
          due_day, start_date, end_date, payee, note, reminder_enabled,
          reminder_days_before, is_active, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          id,
          input.name,
          input.categoryId ?? null,
          input.defaultPoolId ?? null,
          input.expectedAmountPaise,
          input.recurrence,
          input.dueDay ?? null,
          input.startDate,
          input.endDate ?? null,
          input.payee ?? null,
          input.note ?? null,
          input.reminderEnabled ? 1 : 0,
          input.reminderDaysBefore,
          input.isActive ? 1 : 0,
          now,
          now,
        ]
      );
    }
  });

  await syncBillInstancesCommand(db);
  const state = await loadVaultState(db);
  return state.billDefinitions.find((d) => d.id === id)!;
}

export async function linkExistingExpenseToBillCommand(
  db: SqlDatabase,
  billInstanceId: string,
  transactionId: string
): Promise<void> {
  const now = new Date().toISOString();
  await db.withTransactionAsync(async () => {
    const inst = await db.getFirstAsync<{ id: string; status: string; linked_transaction_id: string | null }>(
      'SELECT id, status, linked_transaction_id FROM bill_instances WHERE id = ?',
      [billInstanceId]
    );
    if (!inst) throw new Error('Bill not found.');
    if (inst.status === 'paid' && inst.linked_transaction_id) {
      throw new Error('This bill is already linked to an expense.');
    }

    const tx = await findTransactionById(db, transactionId);
    if (!tx || tx.isDeleted || tx.type !== 'expense') {
      throw new Error('Only a valid expense transaction can be linked to a bill.');
    }
    if (tx.billInstanceId && tx.billInstanceId !== billInstanceId) {
      throw new Error('This expense is already linked to a different bill.');
    }

    await db.runAsync(
      `UPDATE bill_instances
       SET status = 'paid', linked_transaction_id = ?, paid_from_pool_id = ?, paid_at = ?, updated_at = ?
       WHERE id = ?`,
      [tx.id, tx.poolId, now, now, billInstanceId]
    );
    await db.runAsync(
      'UPDATE transactions SET bill_instance_id = ?, updated_at = ? WHERE id = ?',
      [billInstanceId, now, tx.id]
    );
  });
  await assertInvariant(db);
}

export async function setBillSkippedCommand(
  db: SqlDatabase,
  billInstanceId: string,
  skipped: boolean
): Promise<void> {
  const now = new Date().toISOString();
  const inst = await db.getFirstAsync<{ status: string }>(
    'SELECT status FROM bill_instances WHERE id = ?',
    [billInstanceId]
  );
  if (!inst) return;
  if (inst.status === 'paid') {
    throw new Error('Cannot skip a bill that is already paid.');
  }
  await db.runAsync(
    'UPDATE bill_instances SET status = ?, updated_at = ? WHERE id = ?',
    [skipped ? 'skipped' : 'unpaid', now, billInstanceId]
  );
}

export async function deleteBillDefinitionCommand(
  db: SqlDatabase,
  billDefId: string
): Promise<void> {
  await db.withTransactionAsync(async () => {
    // Clear bill_instance_id references on any paid transactions so ledger history stays clean
    await db.runAsync(
      `UPDATE transactions SET bill_instance_id = NULL
       WHERE bill_instance_id IN (SELECT id FROM bill_instances WHERE bill_definition_id = ?)`,
      [billDefId]
    );
    await db.runAsync('DELETE FROM bill_definitions WHERE id = ?', [billDefId]);
  });
  await assertInvariant(db);
}

// ─── Month-End Review & Rollover ─────────────────────────────────────────────

export interface RolloverDecisionInput {
  poolId: string;
  action: 'keep' | 'move_to_unallocated' | 'transfer_to_pool';
  amountPaise?: Paise;
  targetPoolId?: string | null;
}

export async function confirmMonthReviewCommand(
  db: SqlDatabase,
  monthKey: MonthKey,
  decisions: RolloverDecisionInput[]
): Promise<{ executedTransfers: number }> {
  const now = new Date().toISOString();
  let executedTransfers = 0;

  await db.withTransactionAsync(async () => {
    const state = await loadVaultState(db);
    const summaries = computeMonthReviewSummaries({
      monthKey,
      pools: state.pools,
      transactions: state.transactions,
      transfers: state.transfers,
    });
    const snapshot = computeLedgerSnapshot(state.pools, state.transactions, state.transfers);
    const summaryMap = new Map(summaries.map((s) => [s.pool.id, s]));

    for (const d of decisions) {
      const actionKey = buildRolloverActionKey(monthKey, d.poolId);
      const alreadyDone = await db.getFirstAsync<{ id: string }>(
        'SELECT id FROM pool_transfers WHERE rollover_action_key = ?',
        [actionKey]
      );
      if (alreadyDone) continue; // Strictly idempotent!

      if (d.action === 'keep') continue;

      const summary = summaryMap.get(d.poolId);
      if (!summary) continue;

      const available = Math.max(0, getPoolBalancePaise(snapshot, d.poolId));
      const amount = Math.min(available, Math.max(0, Math.trunc(d.amountPaise ?? 0)));
      if (amount <= 0) continue;

      const toPoolId = d.action === 'move_to_unallocated' ? null : d.targetPoolId ?? null;
      if (toPoolId === d.poolId) continue;

      const trId = createId('tr');
      await db.runAsync(
        `INSERT INTO pool_transfers (
          id, kind, from_pool_id, to_pool_id, amount_paise, note, month_key,
          rollover_action_key, idempotency_key, occurred_at, created_at
        ) VALUES (?, 'rollover', ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          trId,
          d.poolId,
          toPoolId,
          amount,
          `${monthKey} month-end rollover (${summary.pool.name})`,
          monthKey,
          actionKey,
          createIdempotencyKey(`roll_${monthKey}_${d.poolId}`),
          now,
          now,
        ]
      );
      executedTransfers += 1;
    }

    await db.runAsync(
      `INSERT OR REPLACE INTO month_reviews (month_key, status, snapshot_json, completed_at, updated_at)
       VALUES (?, 'completed', ?, ?, ?)`,
      [monthKey, JSON.stringify(summaries), now, now]
    );
  });

  await assertInvariant(db);
  return { executedTransfers };
}

export async function skipMonthReviewCommand(
  db: SqlDatabase,
  monthKey: MonthKey
): Promise<void> {
  const now = new Date().toISOString();
  const state = await loadVaultState(db);
  const summaries = computeMonthReviewSummaries({
    monthKey,
    pools: state.pools,
    transactions: state.transactions,
    transfers: state.transfers,
  });
  await db.runAsync(
    `INSERT OR REPLACE INTO month_reviews (month_key, status, snapshot_json, completed_at, updated_at)
     VALUES (?, 'skipped', ?, NULL, ?)`,
    [monthKey, JSON.stringify(summaries), now]
  );
}

// ─── Debts & IOUs (Owed to me / I owe — separate from wallet cash balance) ────

export async function saveDebtCommand(
  db: SqlDatabase,
  rawInput: unknown
): Promise<Debt> {
  const input = debtInputSchema.parse(rawInput);
  const now = new Date().toISOString();
  const id = input.id ?? createId('debt');

  await db.withTransactionAsync(async () => {
    const existing = await db.getFirstAsync<{ id: string; paid_amount_paise: number }>(
      'SELECT id, paid_amount_paise FROM debts WHERE id = ?',
      [id]
    );
    if (existing) {
      const settled = existing.paid_amount_paise >= input.totalAmountPaise ? 1 : 0;
      await db.runAsync(
        `UPDATE debts
         SET person_name = ?, direction = ?, total_amount_paise = ?,
             due_date = ?, note = ?, is_settled = ?, updated_at = ?
         WHERE id = ?`,
        [
          input.personName,
          input.direction,
          input.totalAmountPaise,
          input.dueDate ?? null,
          input.note ?? null,
          settled,
          now,
          id,
        ]
      );
    } else {
      await db.runAsync(
        `INSERT INTO debts (
          id, person_name, direction, total_amount_paise, paid_amount_paise,
          due_date, note, is_settled, created_at, updated_at
        ) VALUES (?, ?, ?, ?, 0, ?, ?, 0, ?, ?)`,
        [
          id,
          input.personName,
          input.direction,
          input.totalAmountPaise,
          input.dueDate ?? null,
          input.note ?? null,
          now,
          now,
        ]
      );
    }
  });

  const state = await loadVaultState(db);
  return state.debts.find((d) => d.id === id)!;
}

export async function recordDebtPaymentCommand(
  db: SqlDatabase,
  rawInput: unknown
): Promise<void> {
  const input = debtPaymentInputSchema.parse(rawInput);
  const now = new Date().toISOString();

  await db.withTransactionAsync(async () => {
    const row = await db.getFirstAsync<{
      total_amount_paise: number;
      paid_amount_paise: number;
    }>('SELECT total_amount_paise, paid_amount_paise FROM debts WHERE id = ?', [input.debtId]);
    if (!row) throw new Error('Debt record not found.');

    const remaining = Math.max(0, row.total_amount_paise - row.paid_amount_paise);
    if (remaining <= 0) {
      throw new Error('This debt is already fully settled.');
    }
    if (input.amountPaise > remaining) {
      throw new Error(
        `Payment exceeds remaining balance (${formatPaise(remaining)} left).`
      );
    }

    const nextPaid = row.paid_amount_paise + input.amountPaise;
    const isSettled = nextPaid >= row.total_amount_paise ? 1 : 0;

    await db.runAsync(
      `INSERT INTO debt_payments (id, debt_id, amount_paise, paid_date, note, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [createId('dpay'), input.debtId, input.amountPaise, input.paidDate, input.note ?? null, now]
    );
    await db.runAsync(
      'UPDATE debts SET paid_amount_paise = ?, is_settled = ?, updated_at = ? WHERE id = ?',
      [nextPaid, isSettled, now, input.debtId]
    );
  });
}

export async function deleteDebtCommand(db: SqlDatabase, debtId: string): Promise<void> {
  await db.runAsync('DELETE FROM debts WHERE id = ?', [debtId]);
}
