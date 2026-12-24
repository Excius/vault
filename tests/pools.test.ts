import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { calculateAccountBalances, calculateMonthlyCashflow, calculateNetWorth } from '../src/engine/calculations';
import { generateFinancialInsights } from '../src/engine/intelligence';
import {
  calculatePoolBalances,
  calculateRolloverInstructions,
  proposeWithdrawal,
  suggestMonthlyPoolAllocations,
  summarizePoolTotals,
} from '../src/engine/pools';
import type { Account, Asset, Debt, FinancialPool, PoolMovement, Transaction } from '../src/types/finance';

const makePool = (overrides: Partial<FinancialPool> & Pick<FinancialPool, 'id' | 'name' | 'kind'>): FinancialPool => ({
  description: null,
  icon: 'layers-outline',
  color: '#0F766E',
  behavior: 'accumulate',
  allocationMode: 'percentage',
  allocationValue: 0,
  withdrawalPriority: 10,
  isProtected: false,
  minBalancePaise: 0,
  targetBalancePaise: null,
  rolloverTargetPoolId: null,
  isSystem: true,
  isActive: true,
  createdAt: '',
  updatedAt: '',
  ...overrides,
});

const defaultPools: FinancialPool[] = [
  makePool({ id: 'p_spend', name: 'Monthly Spending', kind: 'spending', behavior: 'reset_to_general', allocationValue: 2500, withdrawalPriority: 1, rolloverTargetPoolId: 'p_gen' }),
  makePool({ id: 'p_gen', name: 'General Available', kind: 'general', allocationMode: 'manual', withdrawalPriority: 2 }),
  makePool({ id: 'p_goals', name: 'Future Goals', kind: 'goals', behavior: 'flexible', allocationValue: 1000, withdrawalPriority: 3 }),
  makePool({ id: 'p_inv', name: 'Investment Reserve', kind: 'investment_reserve', allocationValue: 2500, withdrawalPriority: 4 }),
  makePool({ id: 'p_save', name: 'Long-Term Savings', kind: 'savings', allocationValue: 2000, withdrawalPriority: 5, isProtected: true }),
  makePool({ id: 'p_em', name: 'Emergency Fund', kind: 'emergency', allocationValue: 2000, withdrawalPriority: 6, isProtected: true }),
];

describe('Financial Pools & Rollover Engine', () => {
  it('allocates monthly income across fixed & percentage pools with zero rounding loss', () => {
    const pools = [
      makePool({ id: 'p_gen', name: 'General', kind: 'general', allocationMode: 'manual', withdrawalPriority: 1 }),
      makePool({ id: 'p_fixed', name: 'Fixed Goal', kind: 'goals', allocationMode: 'fixed', allocationValue: 500000, withdrawalPriority: 2 }),
      makePool({ id: 'p_inv', name: 'Invest Reserve', kind: 'investment_reserve', allocationMode: 'percentage', allocationValue: 5000, withdrawalPriority: 3 }),
      makePool({ id: 'p_em', name: 'Emergency', kind: 'emergency', allocationMode: 'percentage', allocationValue: 5000, withdrawalPriority: 4, isProtected: true }),
    ];

    const res = suggestMonthlyPoolAllocations(4500000, pools);
    assert.equal(res.totalAllocatedPaise, 4500000);
    assert.equal(res.unassignedPaise, 0);
    assert.equal(res.items.find((i) => i.pool.id === 'p_fixed')?.suggestedPaise, 500000);
    assert.equal(res.items.find((i) => i.pool.id === 'p_inv')?.suggestedPaise, 2000000);
    assert.equal(res.items.find((i) => i.pool.id === 'p_em')?.suggestedPaise, 2000000);
  });

  it('accumulates investment reserve across months cleanly without fake bank transactions', () => {
    const movements: PoolMovement[] = [
      { id: '1', poolId: 'p_inv', kind: 'allocation', amountPaise: 1500000, month: '2027-01', description: 'Jan alloc', relatedTxId: null, occurredAt: '' },
      { id: '2', poolId: 'p_inv', kind: 'allocation', amountPaise: 1500000, month: '2027-02', description: 'Feb alloc', relatedTxId: null, occurredAt: '' },
      { id: '3', poolId: 'p_inv', kind: 'allocation', amountPaise: 1500000, month: '2027-03', description: 'Mar alloc', relatedTxId: null, occurredAt: '' },
      { id: '4', poolId: 'p_inv', kind: 'withdrawal', amountPaise: -3000000, month: '2027-03', description: 'Deployed to Nifty ETF', relatedTxId: null, occurredAt: '' },
    ];
    const views = calculatePoolBalances(defaultPools, movements);
    assert.equal(views.find((v) => v.pool.id === 'p_inv')?.balancePaise, 1500000);
  });

  it('sweeps reset_to_general spending leftover to General Available without losing money', () => {
    const movements: PoolMovement[] = [
      { id: '1', poolId: 'p_spend', kind: 'allocation', amountPaise: 800000, month: '2027-01', description: '', relatedTxId: null, occurredAt: '' },
      { id: '2', poolId: 'p_spend', kind: 'spend', amountPaise: -550000, month: '2027-01', description: '', relatedTxId: null, occurredAt: '' },
    ];
    const views = calculatePoolBalances(defaultPools, movements);
    const instructions = calculateRolloverInstructions(views);
    assert.equal(instructions.length, 1);
    assert.equal(instructions[0].fromPoolId, 'p_spend');
    assert.equal(instructions[0].toPoolId, 'p_gen');
    assert.equal(instructions[0].amountPaise, 250000);
  });
});

describe('Withdrawal Priority Engine', () => {
  it('matches prompt example: ₹20,000 needed pulls ₹5k General + ₹8k Spending + ₹7k Goals without touching protected pools', () => {
    const movements: PoolMovement[] = [
      { id: '1', poolId: 'p_gen', kind: 'allocation', amountPaise: 500000, month: '2027-01', description: '', relatedTxId: null, occurredAt: '' },
      { id: '2', poolId: 'p_spend', kind: 'allocation', amountPaise: 800000, month: '2027-01', description: '', relatedTxId: null, occurredAt: '' },
      { id: '3', poolId: 'p_goals', kind: 'allocation', amountPaise: 1000000, month: '2027-01', description: '', relatedTxId: null, occurredAt: '' },
      { id: '4', poolId: 'p_inv', kind: 'allocation', amountPaise: 1500000, month: '2027-01', description: '', relatedTxId: null, occurredAt: '' },
      { id: '5', poolId: 'p_save', kind: 'allocation', amountPaise: 4000000, month: '2027-01', description: '', relatedTxId: null, occurredAt: '' },
      { id: '6', poolId: 'p_em', kind: 'allocation', amountPaise: 3000000, month: '2027-01', description: '', relatedTxId: null, occurredAt: '' },
    ];
    const views = calculatePoolBalances(defaultPools, movements);
    const proposal = proposeWithdrawal(2000000, views);

    assert.equal(proposal.coveredPaise, 2000000);
    assert.equal(proposal.uncoveredPaise, 0);
    assert.equal(proposal.requiresProtectedConfirmation, false);
    assert.deepEqual(
      proposal.slices.map((s) => ({ id: s.pool.id, take: s.withdrawPaise })),
      [
        { id: 'p_spend', take: 800000 },
        { id: 'p_gen', take: 500000 },
        { id: 'p_goals', take: 700000 },
      ]
    );
  });

  it('flags explicit confirmation when a withdrawal touches protected Savings or Emergency Fund', () => {
    const movements: PoolMovement[] = [
      { id: '1', poolId: 'p_gen', kind: 'allocation', amountPaise: 500000, month: '2027-01', description: '', relatedTxId: null, occurredAt: '' },
      { id: '2', poolId: 'p_save', kind: 'allocation', amountPaise: 2000000, month: '2027-01', description: '', relatedTxId: null, occurredAt: '' },
    ];
    const views = calculatePoolBalances(defaultPools, movements);
    const proposal = proposeWithdrawal(1000000, views);

    assert.equal(proposal.requiresProtectedConfirmation, true);
    assert.equal(proposal.slices[1].pool.id, 'p_save');
    assert.equal(proposal.slices[1].requiresConfirmation, true);
    assert.equal(proposal.slices[1].withdrawPaise, 500000);
  });
});

describe('Lending, Borrowing, Assets & Net Worth Integrity', () => {
  it('excludes lend/borrow/repayment from consumption income/expenses and includes assets/receivables in net worth', () => {
    const accounts: Account[] = [
      {
        id: 'bank', name: 'Bank', type: 'savings', purpose: 'everyday', description: null,
        openingBalancePaise: 5000000, currency: 'INR', bankName: null, creditLimitPaise: null,
        isActive: true, createdAt: '', updatedAt: '',
      },
    ];
    const txs: Transaction[] = [
      { id: '1', type: 'lend', amountPaise: 1000000, accountId: 'bank', toAccountId: null, categoryId: null, subcategoryId: null, goalId: null, description: 'Lent to friend', notes: null, tags: [], occurredAt: '2027-01-05T00:00:00.000Z', isRecurring: false, recurringRuleId: null, createdAt: '', updatedAt: '' },
      { id: '2', type: 'borrow', amountPaise: 500000, accountId: 'bank', toAccountId: null, categoryId: null, subcategoryId: null, goalId: null, description: 'Borrowed', notes: null, tags: [], occurredAt: '2027-01-06T00:00:00.000Z', isRecurring: false, recurringRuleId: null, createdAt: '', updatedAt: '' },
    ];
    const debts: Debt[] = [
      { id: 'd1', personName: 'Friend', direction: 'owed_to_me', totalAmountPaise: 1000000, paidAmountPaise: 0, dueDate: null, notes: null, isSettled: false, createdAt: '', updatedAt: '' },
      { id: 'd2', personName: 'Sibling', direction: 'i_owe', totalAmountPaise: 500000, paidAmountPaise: 0, dueDate: null, notes: null, isSettled: false, createdAt: '', updatedAt: '' },
    ];
    const assets: Asset[] = [
      { id: 'a1', name: 'Nifty 50 Index', kind: 'mutual_fund', accountId: null, contributedPaise: 2000000, currentValuePaise: 2200000, lastValuedAt: '2027-01-01', notes: null, createdAt: '', updatedAt: '' },
    ];

    const summaries = calculateAccountBalances(accounts, txs);
    // Bank = 50k - 10k (lend) + 5k (borrow) = 45k
    assert.equal(summaries[0].currentBalancePaise, 4500000);

    const cashflow = calculateMonthlyCashflow(txs, '2027-01');
    assert.equal(cashflow.actualIncomePaise, 0);
    assert.equal(cashflow.netExpensePaise, 0);

    const nw = calculateNetWorth(summaries, { assets, debts });
    assert.equal(nw.liquidAssetsPaise, 4500000);
    assert.equal(nw.investmentAssetsPaise, 2200000);
    assert.equal(nw.receivablesPaise, 1000000);
    assert.equal(nw.debtLiabilitiesPaise, 500000);
    // Net Worth = 45k + 22k + 10k - 5k = 72k (unchanged by lending/borrowing!)
    assert.equal(nw.netWorthPaise, 7200000);
  });
});

describe('Financial Intelligence Engine', () => {
  it('surfaces unassigned money, investment readiness, and emergency coverage insights', () => {
    const views = calculatePoolBalances(defaultPools, [
      { id: '1', poolId: 'p_inv', kind: 'allocation', amountPaise: 4000000, month: '2027-01', description: '', relatedTxId: null, occurredAt: '' },
      { id: '2', poolId: 'p_em', kind: 'allocation', amountPaise: 4000000, month: '2027-01', description: '', relatedTxId: null, occurredAt: '' },
    ]);
    const insights = generateFinancialInsights({
      liquidAssetsPaise: 10000000,
      monthlyIncomePaise: 7500000,
      monthlyExpensePaise: 2500000,
      monthlyMandatoryPaise: 2000000,
      monthlyInvestedPaise: 0,
      poolViews: views,
      debts: [],
      recurringExpenses: [],
      recoveryPlans: [],
    });

    assert.ok(insights.some((i) => i.id === 'ins_unassigned'));
    assert.ok(insights.some((i) => i.id === 'ins_inv_reserve'));
    assert.ok(insights.some((i) => i.id === 'ins_em_low'));
  });
});

describe('Exact Conservation Identity (Zero Paisa Difference)', () => {
  it('ensures sum of ALL active pools + unassigned === Liquid Cash, and Liquid + Assets + Receivables - Liabilities === Net Worth', () => {
    const poolsWithBills: FinancialPool[] = [
      ...defaultPools,
      makePool({ id: 'pool_bills', name: 'Bills Reserve', kind: 'custom', allocationMode: 'manual', withdrawalPriority: 7, isProtected: true }),
    ];
    const movements: PoolMovement[] = [
      { id: '1', poolId: 'p_gen', kind: 'allocation', amountPaise: 1000000, month: '2027-01', description: '', relatedTxId: null, occurredAt: '' },
      { id: '2', poolId: 'p_spend', kind: 'allocation', amountPaise: 1200000, month: '2027-01', description: '', relatedTxId: null, occurredAt: '' },
      { id: '3', poolId: 'p_spend', kind: 'spend', amountPaise: -85000, month: '2027-01', description: '', relatedTxId: null, occurredAt: '' },
      { id: '4', poolId: 'p_goals', kind: 'allocation', amountPaise: 800000, month: '2027-01', description: '', relatedTxId: null, occurredAt: '' },
      { id: '5', poolId: 'p_inv', kind: 'allocation', amountPaise: 500000, month: '2027-01', description: '', relatedTxId: null, occurredAt: '' },
      { id: '6', poolId: 'p_save', kind: 'allocation', amountPaise: 2500000, month: '2027-01', description: '', relatedTxId: null, occurredAt: '' },
      { id: '7', poolId: 'p_em', kind: 'allocation', amountPaise: 3000000, month: '2027-01', description: '', relatedTxId: null, occurredAt: '' },
      { id: '8', poolId: 'pool_bills', kind: 'allocation', amountPaise: 350000, month: '2027-01', description: '', relatedTxId: null, occurredAt: '' },
    ];
    const views = calculatePoolBalances(poolsWithBills, movements);
    const totals = summarizePoolTotals(views);
    const liquidCash = 12270000; // ₹1,22,700
    const unassigned = liquidCash - totals.totalAllocatedPaise;

    assert.equal(totals.totalAllocatedPaise, 9265000); // ₹92,650
    assert.equal(unassigned, 3005000); // ₹30,050
    assert.equal(totals.totalAllocatedPaise + unassigned, liquidCash);

    const accounts: Account[] = [
      { id: 'bank', name: 'Bank', type: 'savings', purpose: 'everyday', description: null, openingBalancePaise: liquidCash, currency: 'INR', bankName: null, creditLimitPaise: null, isActive: true, createdAt: '', updatedAt: '' },
      { id: 'cc', name: 'Card', type: 'credit_card', purpose: 'credit', description: null, openingBalancePaise: -420000, currency: 'INR', bankName: null, creditLimitPaise: 10000000, isActive: true, createdAt: '', updatedAt: '' },
    ];
    const assets: Asset[] = [
      { id: 'a1', name: 'Nifty 50', kind: 'mutual_fund', accountId: null, contributedPaise: 4500000, currentValuePaise: 4920000, lastValuedAt: null, notes: null, createdAt: '', updatedAt: '' },
      { id: 'a2', name: 'Gold', kind: 'gold', accountId: null, contributedPaise: 1500000, currentValuePaise: 1650000, lastValuedAt: null, notes: null, createdAt: '', updatedAt: '' },
    ];
    const debts: Debt[] = [
      { id: 'd1', personName: 'Rahul', direction: 'i_owe', totalAmountPaise: 250000, paidAmountPaise: 50000, dueDate: null, notes: null, isSettled: false, createdAt: '', updatedAt: '' },
      { id: 'd2', personName: 'Aman', direction: 'owed_to_me', totalAmountPaise: 150000, paidAmountPaise: 0, dueDate: null, notes: null, isSettled: false, createdAt: '', updatedAt: '' },
    ];

    const nw = calculateNetWorth(calculateAccountBalances(accounts, []), { assets, debts });
    assert.equal(nw.liquidAssetsPaise, liquidCash);
    assert.equal(
      totals.totalAllocatedPaise + unassigned + nw.investmentAssetsPaise + nw.receivablesPaise - nw.totalLiabilitiesPaise,
      nw.netWorthPaise
    );
    assert.equal(nw.netWorthPaise, 18370000); // ₹1,83,700 exact
  });

  it('keeps Net Worth intact when investing ₹800 from bank cash into a holding and prevents negative Unassigned', () => {
    const accounts: Account[] = [
      { id: 'bank', name: 'Bank', type: 'savings', purpose: 'everyday', description: null, openingBalancePaise: 100000, currency: 'INR', bankName: null, creditLimitPaise: null, isActive: true, createdAt: '', updatedAt: '' },
    ];
    // ₹1,000 in bank, ₹1,000 in Monthly Spending pool (₹0 in Investment Reserve, ₹0 Unassigned)
    const investTx: Transaction[] = [
      { id: 'tx_inv', type: 'investment', amountPaise: 80000, accountId: 'bank', toAccountId: null, categoryId: 'cat_investment', subcategoryId: null, goalId: null, description: 'Nifty ETF', notes: null, tags: [], occurredAt: '2027-01-10T00:00:00.000Z', isRecurring: false, recurringRuleId: null, createdAt: '', updatedAt: '' },
    ];
    const assets: Asset[] = [
      { id: 'a_inv', name: 'Nifty ETF', kind: 'mutual_fund', accountId: null, contributedPaise: 80000, currentValuePaise: 80000, lastValuedAt: null, notes: null, createdAt: '', updatedAt: '' },
    ];
    const viewsBefore = calculatePoolBalances(defaultPools, [
      { id: 'm1', poolId: 'p_spend', kind: 'allocation', amountPaise: 100000, month: '2027-01', description: '', relatedTxId: null, occurredAt: '' },
    ]);
    // Cascading withdrawal takes ₹800 from Monthly Spending when Investment Reserve is ₹0
    const prop = proposeWithdrawal(80000, viewsBefore);
    assert.equal(prop.coveredPaise, 80000);
    assert.equal(prop.slices[0].pool.id, 'p_spend');
    assert.equal(prop.slices[0].withdrawPaise, 80000);

    const viewsAfter = calculatePoolBalances(defaultPools, [
      { id: 'm1', poolId: 'p_spend', kind: 'allocation', amountPaise: 100000, month: '2027-01', description: '', relatedTxId: null, occurredAt: '' },
      { id: 'm2', poolId: 'p_spend', kind: 'withdrawal', amountPaise: -80000, month: '2027-01', description: 'Invested', relatedTxId: 'tx_inv', occurredAt: '' },
    ]);
    const poolTotalsAfter = summarizePoolTotals(viewsAfter);
    const nw = calculateNetWorth(calculateAccountBalances(accounts, investTx), { assets });

    assert.equal(nw.liquidAssetsPaise, 20000); // ₹200 left in bank
    assert.equal(poolTotalsAfter.totalAllocatedPaise, 20000); // ₹200 left in pools
    assert.equal(nw.liquidAssetsPaise - poolTotalsAfter.totalAllocatedPaise, 0); // ZERO negative unassigned!
    assert.equal(nw.investmentAssetsPaise, 80000); // ₹800 holding created!
    assert.equal(nw.netWorthPaise, 100000); // Net Worth still ₹1,000!
  });
});
