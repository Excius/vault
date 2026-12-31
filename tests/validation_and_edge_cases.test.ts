import assert from 'node:assert/strict';
import test from 'node:test';
import {
  applyPresetToLines,
  buildSuggestedLinesFromPools,
  evaluateAllocation,
} from '../src/domain/allocation';
import { summarizeBills, buildBillInstanceViews } from '../src/domain/bills';
import {
  billDefinitionInputSchema,
  poolInputSchema,
  transactionInputSchema,
  transferInputSchema,
} from '../src/domain/validation';
import { buildActivityFeed, computeLedgerSnapshot, getRecentPayees } from '../src/domain/ledger';
import {
  AllocationPreset,
  BillDefinition,
  BillInstance,
  Pool,
  PoolTransfer,
  Transaction,
} from '../src/domain/types';

test('Zod validation blocks invalid financial inputs at boundaries', () => {
  // Expense without a pool must fail
  assert.equal(
    transactionInputSchema.safeParse({
      type: 'expense',
      amountPaise: 5000,
      poolId: null,
      occurredDate: '2026-12-10',
    }).success,
    false
  );

  // Floating-point paise must fail
  assert.equal(
    transactionInputSchema.safeParse({
      type: 'income',
      amountPaise: 100.5,
      occurredDate: '2026-12-10',
    }).success,
    false
  );

  // Correction with zero amount must fail
  assert.equal(
    transactionInputSchema.safeParse({
      type: 'correction',
      amountPaise: 0,
      occurredDate: '2026-12-10',
    }).success,
    false
  );

  // Transfer to same pool must fail
  assert.equal(
    transferInputSchema.safeParse({
      fromPoolId: 'pool_a',
      toPoolId: 'pool_a',
      amountPaise: 1000,
      monthKey: '2026-12',
    }).success,
    false
  );

  // Maintain target rollover without target balance must fail
  assert.equal(
    poolInputSchema.safeParse({
      name: 'Fitness',
      icon: 'barbell-outline',
      color: '#059669',
      rolloverPolicy: 'maintain_target',
      targetBalancePaise: null,
    }).success,
    false
  );

  // Bill with negative expected amount must fail
  assert.equal(
    billDefinitionInputSchema.safeParse({
      name: 'Rent',
      expectedAmountPaise: -100,
      recurrence: 'monthly',
      startDate: '2026-12-05',
    }).success,
    false
  );
});

test('Presets skip archived pools and mixed rules evaluate accurately', () => {
  const pools: Pool[] = [
    {
      id: 'p_sav', name: 'Savings', description: null, icon: 'shield-checkmark-outline',
      color: '#0D9488', targetBalancePaise: null, suggestedAllocationMode: 'percentage',
      suggestedAllocationValue: 4000, rolloverPolicy: 'accumulate', categoryIds: [],
      sortOrder: 0, isArchived: false, createdAt: '', updatedAt: '',
    },
    {
      id: 'p_bills', name: 'Bills', description: null, icon: 'receipt-outline',
      color: '#D97706', targetBalancePaise: null, suggestedAllocationMode: 'fixed',
      suggestedAllocationValue: 1500000, rolloverPolicy: 'accumulate', categoryIds: [],
      sortOrder: 1, isArchived: false, createdAt: '', updatedAt: '',
    },
    {
      id: 'p_old', name: 'Old', description: null, icon: 'wallet-outline',
      color: '#475569', targetBalancePaise: null, suggestedAllocationMode: 'none',
      suggestedAllocationValue: 0, rolloverPolicy: 'accumulate', categoryIds: [],
      sortOrder: 2, isArchived: true, createdAt: '', updatedAt: '',
    },
  ];

  const preset: AllocationPreset = {
    id: 'pre_1',
    name: 'Salary Split',
    description: null,
    items: [
      { poolId: 'p_sav', mode: 'percentage', value: 4000 },
      { poolId: 'p_bills', mode: 'fixed', value: 1500000 },
      { poolId: 'p_old', mode: 'percentage', value: 2000 }, // archived -> skipped
    ],
    isDefault: true,
    createdAt: '',
    updatedAt: '',
  };

  const lines = applyPresetToLines(preset, pools);
  assert.equal(lines.length, 2);

  const preview = evaluateAllocation(7500000, 7500000, lines);
  assert.equal(preview.isValid, true);
  assert.equal(preview.lines[0].computedPaise, 3000000); // 40% of 75,000
  assert.equal(preview.lines[1].computedPaise, 1500000); // fixed 15,000
  assert.equal(preview.remainingUnallocatedPaise, 3000000);

  const fromRules = buildSuggestedLinesFromPools(pools);
  assert.equal(fromRules.length, 2);
});

test('Full sample month reconciles cleanly across activity feed, payees, and bill summaries', () => {
  const pools: Pool[] = [
    { id: 'p_s', name: 'Savings', description: null, icon: 'shield-checkmark-outline', color: '#0D9488', targetBalancePaise: null, suggestedAllocationMode: 'none', suggestedAllocationValue: 0, rolloverPolicy: 'accumulate', categoryIds: [], sortOrder: 0, isArchived: false, createdAt: '', updatedAt: '' },
    { id: 'p_b', name: 'Bills', description: null, icon: 'receipt-outline', color: '#D97706', targetBalancePaise: null, suggestedAllocationMode: 'none', suggestedAllocationValue: 0, rolloverPolicy: 'accumulate', categoryIds: [], sortOrder: 1, isArchived: false, createdAt: '', updatedAt: '' },
    { id: 'p_l', name: 'Lifestyle', description: null, icon: 'cafe-outline', color: '#4F46E5', targetBalancePaise: null, suggestedAllocationMode: 'none', suggestedAllocationValue: 0, rolloverPolicy: 'return_remainder', categoryIds: [], sortOrder: 2, isArchived: false, createdAt: '', updatedAt: '' },
  ];

  const txs: Transaction[] = [
    { id: 't0', type: 'opening_balance', amountPaise: 2000000, poolId: null, categoryId: null, billInstanceId: null, payee: null, note: null, occurredDate: '2026-12-01', occurredTime: '08:00', isOverride: false, overrideReason: null, isDeleted: false, idempotencyKey: 'i0', createdAt: '2026-12-01T08:00:00Z', updatedAt: '2026-12-01T08:00:00Z' },
    { id: 't1', type: 'income', amountPaise: 7500000, poolId: null, categoryId: 'cat_salary', billInstanceId: null, payee: 'Employer', note: null, occurredDate: '2026-12-01', occurredTime: '09:00', isOverride: false, overrideReason: null, isDeleted: false, idempotencyKey: 'i1', createdAt: '2026-12-01T09:00:00Z', updatedAt: '2026-12-01T09:00:00Z' },
    { id: 't2', type: 'expense', amountPaise: 1200000, poolId: 'p_b', categoryId: 'cat_rent', billInstanceId: 'bi_rent', payee: 'Landlord', note: null, occurredDate: '2026-12-05', occurredTime: '11:00', isOverride: false, overrideReason: null, isDeleted: false, idempotencyKey: 'i2', createdAt: '2026-12-05T11:00:00Z', updatedAt: '2026-12-05T11:00:00Z' },
    { id: 't3', type: 'expense', amountPaise: 250000, poolId: 'p_l', categoryId: 'cat_food', billInstanceId: null, payee: 'Swiggy', note: null, occurredDate: '2026-12-07', occurredTime: '20:00', isOverride: false, overrideReason: null, isDeleted: false, idempotencyKey: 'i3', createdAt: '2026-12-07T20:00:00Z', updatedAt: '2026-12-07T20:00:00Z' },
    { id: 't4', type: 'refund', amountPaise: 50000, poolId: 'p_l', categoryId: 'cat_refund', billInstanceId: null, payee: 'Swiggy', note: 'Cancelled order', occurredDate: '2026-12-08', occurredTime: '12:00', isOverride: false, overrideReason: null, isDeleted: false, idempotencyKey: 'i4', createdAt: '2026-12-08T12:00:00Z', updatedAt: '2026-12-08T12:00:00Z' },
  ];

  const trs: PoolTransfer[] = [
    { id: 'r1', kind: 'allocation', fromPoolId: null, toPoolId: 'p_s', amountPaise: 4000000, note: null, monthKey: '2026-12', rolloverActionKey: null, idempotencyKey: 'ir1', occurredAt: '2026-12-01T10:00:00Z', createdAt: '2026-12-01T10:00:00Z' },
    { id: 'r2', kind: 'allocation', fromPoolId: null, toPoolId: 'p_b', amountPaise: 1500000, note: null, monthKey: '2026-12', rolloverActionKey: null, idempotencyKey: 'ir2', occurredAt: '2026-12-01T10:00:00Z', createdAt: '2026-12-01T10:00:00Z' },
    { id: 'r3', kind: 'allocation', fromPoolId: null, toPoolId: 'p_l', amountPaise: 2000000, note: null, monthKey: '2026-12', rolloverActionKey: null, idempotencyKey: 'ir3', occurredAt: '2026-12-01T10:00:00Z', createdAt: '2026-12-01T10:00:00Z' },
  ];

  const snap = computeLedgerSnapshot(pools, txs, trs);
  assert.equal(snap.invariantHolds, true);
  assert.equal(snap.totalBalancePaise, 8100000); // 20k + 75k - 12k - 2.5k + 0.5k
  assert.equal(snap.unallocatedBalancePaise, 2000000); // opening 20k untouched
  assert.equal(snap.totalAllocatedPaise, 6100000); // 40k + 3k + 18k

  // Pool detail feed includes both allocations and expenses/refunds
  const lifeFeed = buildActivityFeed(txs, trs, { poolId: 'p_l' });
  assert.equal(lifeFeed.length, 3);

  // Recent payees deduplicate case-insensitively
  const payees = getRecentPayees(txs, 5);
  assert.deepEqual(payees, ['Swiggy', 'Landlord', 'Employer']);

  // Bill paid uses linked transaction amount
  const def: BillDefinition = {
    id: 'bd1', name: 'Rent', categoryId: 'cat_rent', defaultPoolId: 'p_b',
    expectedAmountPaise: 1200000, recurrence: 'monthly', dueDay: 5,
    startDate: '2026-12-05', endDate: null, payee: 'Landlord', note: null,
    reminderEnabled: true, reminderDaysBefore: 2, isActive: true, createdAt: '', updatedAt: '',
  };
  const inst: BillInstance = {
    id: 'bi_rent', billDefinitionId: 'bd1', dueDate: '2026-12-05',
    expectedAmountPaise: 1200000, status: 'paid', linkedTransactionId: 't2',
    paidFromPoolId: 'p_b', paidAt: '2026-12-05T11:00:00Z', createdAt: '', updatedAt: '',
  };
  const views = buildBillInstanceViews([def], [inst], txs, '2026-12-10');
  const summary = summarizeBills(views);
  assert.equal(summary.paidCount, 1);
  assert.equal(summary.paidTotalPaise, 1200000);
  assert.equal(summary.overdueCount, 0);
});

test('IST midnight UTC-boundary transfers stay in their declared local monthKey', async () => {
  const { computeMonthReviewSummaries } = await import('../src/domain/rollover');
  const { computePoolBalanceHistory } = await import('../src/domain/insights');

  const pools: Pool[] = [
    {
      id: 'p_sav', name: 'Savings', description: null, icon: 'shield-checkmark-outline',
      color: '#0D9488', targetBalancePaise: null, suggestedAllocationMode: 'none',
      suggestedAllocationValue: 0, rolloverPolicy: 'accumulate', categoryIds: [],
      sortOrder: 0, isArchived: false, createdAt: '', updatedAt: '',
    },
  ];
  // 2026-12-01 01:00 IST == 2026-11-30T19:30:00.000Z (previous UTC month!)
  const trs: PoolTransfer[] = [
    {
      id: 'tr_ist', kind: 'allocation', fromPoolId: null, toPoolId: 'p_sav',
      amountPaise: 500000, note: 'Late night IST allocation',
      monthKey: '2026-12', rolloverActionKey: null, idempotencyKey: 'idem_ist',
      occurredAt: '2026-11-30T19:30:00.000Z', createdAt: '2026-11-30T19:30:00.000Z',
    },
  ];

  // Must belong to 2026-12 (NOT 2026-11!)
  const nov = computeMonthReviewSummaries({ monthKey: '2026-11', pools, transactions: [], transfers: trs });
  assert.equal(nov[0].allocatedInPaise, 0);
  assert.equal(nov[0].closingBalancePaise, 0);

  const dec = computeMonthReviewSummaries({ monthKey: '2026-12', pools, transactions: [], transfers: trs });
  assert.equal(dec[0].allocatedInPaise, 500000);
  assert.equal(dec[0].closingBalancePaise, 500000);

  const hist = computePoolBalanceHistory('p_sav', [], trs, '2026-12', 2);
  assert.deepEqual(hist.map((h) => h.balancePaise), [0, 500000]);
});

test('Debt & payment validation enforces positive integer paise and valid directions', async () => {
  const { debtInputSchema, debtPaymentInputSchema } = await import('../src/domain/validation');
  assert.equal(
    debtInputSchema.safeParse({
      personName: 'Rahul',
      direction: 'owed_to_me',
      totalAmountPaise: 250000,
      dueDate: '2027-01-15',
    }).success,
    true
  );
  assert.equal(
    debtInputSchema.safeParse({
      personName: '',
      direction: 'i_owe',
      totalAmountPaise: 50000,
    }).success,
    false
  );
  assert.equal(
    debtInputSchema.safeParse({
      personName: 'Priya',
      direction: 'owed_to_me',
      totalAmountPaise: 0,
    }).success,
    false
  );
  assert.equal(
    debtPaymentInputSchema.safeParse({
      debtId: 'debt_1',
      amountPaise: 100.5,
      paidDate: '2026-12-30',
    }).success,
    false
  );
});
