import assert from 'node:assert/strict';
import test from 'node:test';
import {
  computeBillsRecommendation,
  evaluateAllocation,
} from '../src/domain/allocation';
import {
  buildBillInstanceViews,
  generateDueDatesForBill,
} from '../src/domain/bills';
import {
  computeLedgerSnapshot,
  computeMonthlyCashflow,
} from '../src/domain/ledger';
import {
  buildRolloverActionKey,
  computeMonthReviewSummaries,
} from '../src/domain/rollover';
import {
  BillDefinition,
  BillInstance,
  Pool,
  PoolTransfer,
  Transaction,
} from '../src/domain/types';
import {
  computePoolBalanceHistory,
  computeSpendingByCategory,
  computeSpendingByPool,
} from '../src/domain/insights';

function makePool(overrides: Partial<Pool> & { id: string; name: string }): Pool {
  return {
    description: null,
    icon: 'wallet-outline',
    color: '#0D9488',
    targetBalancePaise: null,
    suggestedAllocationMode: 'none',
    suggestedAllocationValue: 0,
    rolloverPolicy: 'accumulate',
    categoryIds: [],
    sortOrder: 0,
    isArchived: false,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

function makeTx(
  overrides: Partial<Transaction> & Pick<Transaction, 'id' | 'type' | 'amountPaise' | 'occurredDate'>
): Transaction {
  return {
    poolId: null,
    categoryId: null,
    billInstanceId: null,
    payee: null,
    note: null,
    occurredTime: '10:00',
    isOverride: false,
    overrideReason: null,
    isDeleted: false,
    idempotencyKey: `idem_${overrides.id}`,
    createdAt: `${overrides.occurredDate}T10:00:00.000Z`,
    updatedAt: `${overrides.occurredDate}T10:00:00.000Z`,
    ...overrides,
  };
}

function makeTransfer(
  overrides: Partial<PoolTransfer> &
    Pick<PoolTransfer, 'id' | 'kind' | 'fromPoolId' | 'toPoolId' | 'amountPaise' | 'monthKey' | 'occurredAt'>
): PoolTransfer {
  return {
    note: null,
    rolloverActionKey: null,
    idempotencyKey: `idem_${overrides.id}`,
    createdAt: overrides.occurredAt,
    ...overrides,
  };
}

test('Invariants 1-5 & 12: Income, allocation, transfer, expense, refund reconcile exactly', () => {
  const pools: Pool[] = [
    makePool({ id: 'p_savings', name: 'Savings', sortOrder: 0 }),
    makePool({ id: 'p_bills', name: 'Bills', sortOrder: 1 }),
    makePool({ id: 'p_life', name: 'Lifestyle', sortOrder: 2 }),
  ];

  // Invariant 4: Income enters totalBalance and unallocatedBalance equally
  const txs: Transaction[] = [
    makeTx({ id: 'tx_1', type: 'income', amountPaise: 7500000, occurredDate: '2026-12-01', categoryId: 'cat_salary' }),
  ];
  const trs: PoolTransfer[] = [];

  let snap = computeLedgerSnapshot(pools, txs, trs);
  assert.equal(snap.invariantHolds, true);
  assert.equal(snap.totalBalancePaise, 7500000);
  assert.equal(snap.unallocatedBalancePaise, 7500000);
  assert.equal(snap.totalAllocatedPaise, 0);

  // Invariant 1: Allocation moves exact paise from unallocated -> pools without changing total
  trs.push(
    makeTransfer({ id: 'tr_1', kind: 'allocation', fromPoolId: null, toPoolId: 'p_savings', amountPaise: 3000000, monthKey: '2026-12', occurredAt: '2026-12-01T11:00:00.000Z' }),
    makeTransfer({ id: 'tr_2', kind: 'allocation', fromPoolId: null, toPoolId: 'p_bills', amountPaise: 1600000, monthKey: '2026-12', occurredAt: '2026-12-01T11:00:00.000Z' }),
    makeTransfer({ id: 'tr_3', kind: 'allocation', fromPoolId: null, toPoolId: 'p_life', amountPaise: 1600000, monthKey: '2026-12', occurredAt: '2026-12-01T11:00:00.000Z' }),
  );
  snap = computeLedgerSnapshot(pools, txs, trs);
  assert.equal(snap.invariantHolds, true);
  assert.equal(snap.totalBalancePaise, 7500000);
  assert.equal(snap.totalAllocatedPaise, 6200000);
  assert.equal(snap.unallocatedBalancePaise, 1300000);

  // Invariant 2: Pool-to-pool transfer changes neither totalBalance nor totalAllocated
  trs.push(
    makeTransfer({ id: 'tr_4', kind: 'pool_transfer', fromPoolId: 'p_life', toPoolId: 'p_savings', amountPaise: 200000, monthKey: '2026-12', occurredAt: '2026-12-05T12:00:00.000Z' })
  );
  snap = computeLedgerSnapshot(pools, txs, trs);
  assert.equal(snap.invariantHolds, true);
  assert.equal(snap.totalBalancePaise, 7500000);
  assert.equal(snap.totalAllocatedPaise, 6200000);
  assert.equal(snap.poolBalances.find((b) => b.pool.id === 'p_savings')?.availableBalancePaise, 3200000);
  assert.equal(snap.poolBalances.find((b) => b.pool.id === 'p_life')?.availableBalancePaise, 1400000);

  // Invariant 3: Expense decreases totalBalance and chosen pool equally
  txs.push(
    makeTx({ id: 'tx_2', type: 'expense', amountPaise: 150000, poolId: 'p_life', occurredDate: '2026-12-06', categoryId: 'cat_food' })
  );
  snap = computeLedgerSnapshot(pools, txs, trs);
  assert.equal(snap.invariantHolds, true);
  assert.equal(snap.totalBalancePaise, 7350000);
  assert.equal(snap.poolBalances.find((b) => b.pool.id === 'p_life')?.availableBalancePaise, 1250000);

  // Invariant 5: Refund increases totalBalance and destination pool equally
  txs.push(
    makeTx({ id: 'tx_3', type: 'refund', amountPaise: 50000, poolId: 'p_life', occurredDate: '2026-12-08', categoryId: 'cat_refund' })
  );
  snap = computeLedgerSnapshot(pools, txs, trs);
  assert.equal(snap.invariantHolds, true);
  assert.equal(snap.totalBalancePaise, 7400000);
  assert.equal(snap.poolBalances.find((b) => b.pool.id === 'p_life')?.availableBalancePaise, 1300000);

  // Allocations & transfers NEVER count as spending
  const cf = computeMonthlyCashflow(txs, trs, '2026-12');
  assert.equal(cf.incomePaise, 7500000);
  assert.equal(cf.grossExpensePaise, 150000);
  assert.equal(cf.refundsPaise, 50000);
  assert.equal(cf.netExpensePaise, 100000);
  assert.equal(cf.allocatedPaise, 6200000);
});

test('Invariant 11: Allocation math keeps fractional paise remainder unallocated', () => {
  // ₹100.00 split 33.33% / 33.33% / 33.33% = 3333 + 3333 + 3333 = 9999 paise, 1 paisa stays unallocated
  const preview = evaluateAllocation(10000, 10000, [
    { poolId: 'a', mode: 'percentage', value: 3333 },
    { poolId: 'b', mode: 'percentage', value: 3333 },
    { poolId: 'c', mode: 'percentage', value: 3333 },
  ]);
  assert.equal(preview.isValid, true);
  assert.equal(preview.totalAssignedPaise, 9999);
  assert.equal(preview.remainingUnallocatedPaise, 1);

  // Mixing fixed + percentage with rounding remainder
  const mixed = evaluateAllocation(10001, 10001, [
    { poolId: 'a', mode: 'fixed', value: 5000 },
    { poolId: 'b', mode: 'percentage', value: 3333 },
  ]);
  assert.equal(mixed.isValid, true);
  assert.equal(mixed.lines[1].computedPaise, 3333);
  assert.equal(mixed.remainingUnallocatedPaise, 1668);

  // Over-allocation is blocked
  const over = evaluateAllocation(5000, 4000, [
    { poolId: 'a', mode: 'fixed', value: 4500 },
  ]);
  assert.equal(over.isValid, false);
  assert.equal(over.exceedsUnallocated, true);
});

test('Invariant 6: Bills generate upcoming instances, show overdue honestly, and recommend funding transparently', () => {
  const defRent: BillDefinition = {
    id: 'b_rent',
    name: 'Rent',
    categoryId: 'cat_rent',
    defaultPoolId: 'p_bills',
    expectedAmountPaise: 1200000,
    recurrence: 'monthly',
    dueDay: 5,
    startDate: '2026-11-05',
    endDate: null,
    payee: 'Landlord',
    note: null,
    reminderEnabled: true,
    reminderDaysBefore: 2,
    isActive: true,
    createdAt: '2026-11-01T00:00:00.000Z',
    updatedAt: '2026-11-01T00:00:00.000Z',
  };
  const defNet: BillDefinition = {
    ...defRent,
    id: 'b_net',
    name: 'Fiber Internet',
    expectedAmountPaise: 99900,
    dueDay: 20,
    startDate: '2026-12-20',
  };

  const generated = generateDueDatesForBill(defRent, '2027-01-31', new Set(['2026-11-05']));
  assert.deepEqual(generated, ['2026-12-05', '2027-01-05']);

  const instances: BillInstance[] = [
    {
      id: 'bi_1', billDefinitionId: 'b_rent', dueDate: '2026-11-05',
      expectedAmountPaise: 1200000, status: 'paid', linkedTransactionId: 'tx_rent_nov',
      paidFromPoolId: 'p_bills', paidAt: '2026-11-05T10:00:00.000Z',
      createdAt: '2026-11-01T00:00:00.000Z', updatedAt: '2026-11-05T10:00:00.000Z',
    },
    {
      id: 'bi_2', billDefinitionId: 'b_rent', dueDate: '2026-12-05',
      expectedAmountPaise: 1200000, status: 'unpaid', linkedTransactionId: null,
      paidFromPoolId: null, paidAt: null,
      createdAt: '2026-11-01T00:00:00.000Z', updatedAt: '2026-11-01T00:00:00.000Z',
    },
    {
      id: 'bi_3', billDefinitionId: 'b_net', dueDate: '2026-12-20',
      expectedAmountPaise: 99900, status: 'unpaid', linkedTransactionId: null,
      paidFromPoolId: null, paidAt: null,
      createdAt: '2026-12-01T00:00:00.000Z', updatedAt: '2026-12-01T00:00:00.000Z',
    },
  ];

  // Due date passing does NOT mark rent paid — it becomes overdue
  const views = buildBillInstanceViews([defRent, defNet], instances, [], '2026-12-10');
  assert.equal(views.find((v) => v.instance.id === 'bi_2')?.displayStatus, 'overdue');
  assert.equal(views.find((v) => v.instance.id === 'bi_3')?.displayStatus, 'upcoming');

  // Transparent bills recommendation: ₹12,000 + ₹999 = ₹12,999; if Bills pool already has ₹3,000 -> recommend ₹9,999
  const pools = [makePool({ id: 'p_bills', name: 'Bills' })];
  const rec = computeBillsRecommendation({
    definitions: [defRent, defNet],
    instances,
    poolBalances: [{ pool: pools[0], availableBalancePaise: 300000 }],
    billsPoolId: 'p_bills',
    windowStart: '2026-12-01',
    windowEnd: '2026-12-31',
  });
  assert.equal(rec.totalDueInWindowPaise, 1299900);
  assert.equal(rec.alreadyFundedPaise, 300000);
  assert.equal(rec.recommendedTopUpPaise, 999900);
  assert.equal(rec.includedBills.length, 2);
});

test('Invariant 7 & 8: Rollover proposals never alter balances automatically and archiving preserves funds', () => {
  const pools: Pool[] = [
    makePool({ id: 'p_fit', name: 'Fitness', targetBalancePaise: 800000, rolloverPolicy: 'maintain_target', sortOrder: 0 }),
    makePool({ id: 'p_life', name: 'Lifestyle', rolloverPolicy: 'return_remainder', sortOrder: 1 }),
    makePool({ id: 'p_sav', name: 'Savings', rolloverPolicy: 'accumulate', sortOrder: 2 }),
    makePool({ id: 'p_old', name: 'Old Trip', isArchived: true, sortOrder: 3 }),
  ];

  const txs: Transaction[] = [
    makeTx({ id: 'tx_inc', type: 'income', amountPaise: 3000000, occurredDate: '2026-12-01' }),
    makeTx({ id: 'tx_exp', type: 'expense', amountPaise: 600000, poolId: 'p_fit', occurredDate: '2026-12-10' }),
  ];
  const trs: PoolTransfer[] = [
    makeTransfer({ id: 'tr_fit', kind: 'allocation', fromPoolId: null, toPoolId: 'p_fit', amountPaise: 1500000, monthKey: '2026-12', occurredAt: '2026-12-01T10:00:00.000Z' }),
    makeTransfer({ id: 'tr_life', kind: 'allocation', fromPoolId: null, toPoolId: 'p_life', amountPaise: 500000, monthKey: '2026-12', occurredAt: '2026-12-01T10:00:00.000Z' }),
    makeTransfer({ id: 'tr_old', kind: 'allocation', fromPoolId: null, toPoolId: 'p_old', amountPaise: 200000, monthKey: '2026-12', occurredAt: '2026-12-01T10:00:00.000Z' }),
  ];

  // Fitness ends with 15,000 - 6,000 = 9,000 vs target 8,000 -> propose moving excess ₹1,000
  const summaries = computeMonthReviewSummaries({ monthKey: '2026-12', pools, transactions: txs, transfers: trs });
  const fit = summaries.find((s) => s.pool.id === 'p_fit')!;
  assert.equal(fit.closingBalancePaise, 900000);
  assert.equal(fit.proposedAction, 'move_excess_to_unallocated');
  assert.equal(fit.proposedAmountPaise, 100000);
  assert.equal(fit.isCompleted, false);

  const life = summaries.find((s) => s.pool.id === 'p_life')!;
  assert.equal(life.proposedAction, 'return_all_to_unallocated');
  assert.equal(life.proposedAmountPaise, 500000);

  // Archived pool balance is still reconciled into totalBalance (Invariant 8 & 12)
  const snap = computeLedgerSnapshot(pools, txs, trs);
  assert.equal(snap.invariantHolds, true);
  assert.equal(snap.poolBalances.find((pb) => pb.pool.id === 'p_old')?.availableBalancePaise, 200000);
  assert.equal(snap.totalBalancePaise, 2400000);

  // Confirming rollover marks action completed via rolloverActionKey (idempotent)
  trs.push(
    makeTransfer({
      id: 'tr_roll_fit',
      kind: 'rollover',
      fromPoolId: 'p_fit',
      toPoolId: null,
      amountPaise: 100000,
      monthKey: '2026-12',
      rolloverActionKey: buildRolloverActionKey('2026-12', 'p_fit'),
      occurredAt: '2026-12-31T23:59:00.000Z',
    })
  );
  const after = computeMonthReviewSummaries({ monthKey: '2026-12', pools, transactions: txs, transfers: trs });
  assert.equal(after.find((s) => s.pool.id === 'p_fit')?.isCompleted, true);
  assert.equal(computeLedgerSnapshot(pools, txs, trs).invariantHolds, true);
});

test('Invariant 9 & Insights: Deletions and corrections stay consistent and breakdowns match expenses', () => {
  const pools = [makePool({ id: 'p_life', name: 'Lifestyle' })];
  const txs: Transaction[] = [
    makeTx({ id: 'tx_open', type: 'opening_balance', amountPaise: 500000, occurredDate: '2026-11-01' }),
    makeTx({ id: 'tx_e1', type: 'expense', amountPaise: 100000, poolId: 'p_life', categoryId: 'cat_food', occurredDate: '2026-12-02' }),
    makeTx({ id: 'tx_e2_del', type: 'expense', amountPaise: 99900, poolId: 'p_life', categoryId: 'cat_food', occurredDate: '2026-12-03', isDeleted: true }),
    makeTx({ id: 'tx_corr', type: 'correction', amountPaise: -20000, poolId: null, occurredDate: '2026-12-04' }),
  ];
  const trs: PoolTransfer[] = [
    makeTransfer({ id: 'tr_1', kind: 'allocation', fromPoolId: null, toPoolId: 'p_life', amountPaise: 300000, monthKey: '2026-12', occurredAt: '2026-12-01T10:00:00.000Z' }),
  ];

  const snap = computeLedgerSnapshot(pools, txs, trs);
  assert.equal(snap.invariantHolds, true);
  assert.equal(snap.totalBalancePaise, 380000); // 5000 - 1000 - 200
  assert.equal(snap.unallocatedBalancePaise, 180000); // 5000 - 3000 - 200
  assert.equal(snap.totalAllocatedPaise, 200000); // 3000 - 1000

  const byPool = computeSpendingByPool(txs, pools, '2026-12');
  assert.equal(byPool.length, 1);
  assert.equal(byPool[0].amountPaise, 100000); // deleted expense excluded

  const byCat = computeSpendingByCategory(
    txs,
    [{ id: 'cat_food', name: 'Food', kind: 'expense', icon: 'restaurant-outline', color: '#D97706', isSystem: true, sortOrder: 1 }],
    '2026-12'
  );
  assert.equal(byCat[0].amountPaise, 100000);

  const hist = computePoolBalanceHistory('p_life', txs, trs, '2026-12', 3);
  assert.deepEqual(hist.map((h) => h.balancePaise), [0, 0, 200000]);
});
