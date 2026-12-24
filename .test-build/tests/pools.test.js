"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const strict_1 = __importDefault(require("node:assert/strict"));
const node_test_1 = require("node:test");
const calculations_1 = require("../src/engine/calculations");
const intelligence_1 = require("../src/engine/intelligence");
const pools_1 = require("../src/engine/pools");
const makePool = (overrides) => ({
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
const defaultPools = [
    makePool({ id: 'p_spend', name: 'Monthly Spending', kind: 'spending', behavior: 'reset_to_general', allocationValue: 2500, withdrawalPriority: 1, rolloverTargetPoolId: 'p_gen' }),
    makePool({ id: 'p_gen', name: 'General Available', kind: 'general', allocationMode: 'manual', withdrawalPriority: 2 }),
    makePool({ id: 'p_goals', name: 'Future Goals', kind: 'goals', behavior: 'flexible', allocationValue: 1000, withdrawalPriority: 3 }),
    makePool({ id: 'p_inv', name: 'Investment Reserve', kind: 'investment_reserve', allocationValue: 2500, withdrawalPriority: 4 }),
    makePool({ id: 'p_save', name: 'Long-Term Savings', kind: 'savings', allocationValue: 2000, withdrawalPriority: 5, isProtected: true }),
    makePool({ id: 'p_em', name: 'Emergency Fund', kind: 'emergency', allocationValue: 2000, withdrawalPriority: 6, isProtected: true }),
];
(0, node_test_1.describe)('Financial Pools & Rollover Engine', () => {
    (0, node_test_1.it)('allocates monthly income across fixed & percentage pools with zero rounding loss', () => {
        const pools = [
            makePool({ id: 'p_gen', name: 'General', kind: 'general', allocationMode: 'manual', withdrawalPriority: 1 }),
            makePool({ id: 'p_fixed', name: 'Fixed Goal', kind: 'goals', allocationMode: 'fixed', allocationValue: 500000, withdrawalPriority: 2 }),
            makePool({ id: 'p_inv', name: 'Invest Reserve', kind: 'investment_reserve', allocationMode: 'percentage', allocationValue: 5000, withdrawalPriority: 3 }),
            makePool({ id: 'p_em', name: 'Emergency', kind: 'emergency', allocationMode: 'percentage', allocationValue: 5000, withdrawalPriority: 4, isProtected: true }),
        ];
        const res = (0, pools_1.suggestMonthlyPoolAllocations)(4500000, pools);
        strict_1.default.equal(res.totalAllocatedPaise, 4500000);
        strict_1.default.equal(res.unassignedPaise, 0);
        strict_1.default.equal(res.items.find((i) => i.pool.id === 'p_fixed')?.suggestedPaise, 500000);
        strict_1.default.equal(res.items.find((i) => i.pool.id === 'p_inv')?.suggestedPaise, 2000000);
        strict_1.default.equal(res.items.find((i) => i.pool.id === 'p_em')?.suggestedPaise, 2000000);
    });
    (0, node_test_1.it)('accumulates investment reserve across months cleanly without fake bank transactions', () => {
        const movements = [
            { id: '1', poolId: 'p_inv', kind: 'allocation', amountPaise: 1500000, month: '2027-01', description: 'Jan alloc', relatedTxId: null, occurredAt: '' },
            { id: '2', poolId: 'p_inv', kind: 'allocation', amountPaise: 1500000, month: '2027-02', description: 'Feb alloc', relatedTxId: null, occurredAt: '' },
            { id: '3', poolId: 'p_inv', kind: 'allocation', amountPaise: 1500000, month: '2027-03', description: 'Mar alloc', relatedTxId: null, occurredAt: '' },
            { id: '4', poolId: 'p_inv', kind: 'withdrawal', amountPaise: -3000000, month: '2027-03', description: 'Deployed to Nifty ETF', relatedTxId: null, occurredAt: '' },
        ];
        const views = (0, pools_1.calculatePoolBalances)(defaultPools, movements);
        strict_1.default.equal(views.find((v) => v.pool.id === 'p_inv')?.balancePaise, 1500000);
    });
    (0, node_test_1.it)('sweeps reset_to_general spending leftover to General Available without losing money', () => {
        const movements = [
            { id: '1', poolId: 'p_spend', kind: 'allocation', amountPaise: 800000, month: '2027-01', description: '', relatedTxId: null, occurredAt: '' },
            { id: '2', poolId: 'p_spend', kind: 'spend', amountPaise: -550000, month: '2027-01', description: '', relatedTxId: null, occurredAt: '' },
        ];
        const views = (0, pools_1.calculatePoolBalances)(defaultPools, movements);
        const instructions = (0, pools_1.calculateRolloverInstructions)(views);
        strict_1.default.equal(instructions.length, 1);
        strict_1.default.equal(instructions[0].fromPoolId, 'p_spend');
        strict_1.default.equal(instructions[0].toPoolId, 'p_gen');
        strict_1.default.equal(instructions[0].amountPaise, 250000);
    });
});
(0, node_test_1.describe)('Withdrawal Priority Engine', () => {
    (0, node_test_1.it)('matches prompt example: ₹20,000 needed pulls ₹5k General + ₹8k Spending + ₹7k Goals without touching protected pools', () => {
        const movements = [
            { id: '1', poolId: 'p_gen', kind: 'allocation', amountPaise: 500000, month: '2027-01', description: '', relatedTxId: null, occurredAt: '' },
            { id: '2', poolId: 'p_spend', kind: 'allocation', amountPaise: 800000, month: '2027-01', description: '', relatedTxId: null, occurredAt: '' },
            { id: '3', poolId: 'p_goals', kind: 'allocation', amountPaise: 1000000, month: '2027-01', description: '', relatedTxId: null, occurredAt: '' },
            { id: '4', poolId: 'p_inv', kind: 'allocation', amountPaise: 1500000, month: '2027-01', description: '', relatedTxId: null, occurredAt: '' },
            { id: '5', poolId: 'p_save', kind: 'allocation', amountPaise: 4000000, month: '2027-01', description: '', relatedTxId: null, occurredAt: '' },
            { id: '6', poolId: 'p_em', kind: 'allocation', amountPaise: 3000000, month: '2027-01', description: '', relatedTxId: null, occurredAt: '' },
        ];
        const views = (0, pools_1.calculatePoolBalances)(defaultPools, movements);
        const proposal = (0, pools_1.proposeWithdrawal)(2000000, views);
        strict_1.default.equal(proposal.coveredPaise, 2000000);
        strict_1.default.equal(proposal.uncoveredPaise, 0);
        strict_1.default.equal(proposal.requiresProtectedConfirmation, false);
        strict_1.default.deepEqual(proposal.slices.map((s) => ({ id: s.pool.id, take: s.withdrawPaise })), [
            { id: 'p_spend', take: 800000 },
            { id: 'p_gen', take: 500000 },
            { id: 'p_goals', take: 700000 },
        ]);
    });
    (0, node_test_1.it)('flags explicit confirmation when a withdrawal touches protected Savings or Emergency Fund', () => {
        const movements = [
            { id: '1', poolId: 'p_gen', kind: 'allocation', amountPaise: 500000, month: '2027-01', description: '', relatedTxId: null, occurredAt: '' },
            { id: '2', poolId: 'p_save', kind: 'allocation', amountPaise: 2000000, month: '2027-01', description: '', relatedTxId: null, occurredAt: '' },
        ];
        const views = (0, pools_1.calculatePoolBalances)(defaultPools, movements);
        const proposal = (0, pools_1.proposeWithdrawal)(1000000, views);
        strict_1.default.equal(proposal.requiresProtectedConfirmation, true);
        strict_1.default.equal(proposal.slices[1].pool.id, 'p_save');
        strict_1.default.equal(proposal.slices[1].requiresConfirmation, true);
        strict_1.default.equal(proposal.slices[1].withdrawPaise, 500000);
    });
});
(0, node_test_1.describe)('Lending, Borrowing, Assets & Net Worth Integrity', () => {
    (0, node_test_1.it)('excludes lend/borrow/repayment from consumption income/expenses and includes assets/receivables in net worth', () => {
        const accounts = [
            {
                id: 'bank', name: 'Bank', type: 'savings', purpose: 'everyday', description: null,
                openingBalancePaise: 5000000, currency: 'INR', bankName: null, creditLimitPaise: null,
                isActive: true, createdAt: '', updatedAt: '',
            },
        ];
        const txs = [
            { id: '1', type: 'lend', amountPaise: 1000000, accountId: 'bank', toAccountId: null, categoryId: null, subcategoryId: null, goalId: null, description: 'Lent to friend', notes: null, tags: [], occurredAt: '2027-01-05T00:00:00.000Z', isRecurring: false, recurringRuleId: null, createdAt: '', updatedAt: '' },
            { id: '2', type: 'borrow', amountPaise: 500000, accountId: 'bank', toAccountId: null, categoryId: null, subcategoryId: null, goalId: null, description: 'Borrowed', notes: null, tags: [], occurredAt: '2027-01-06T00:00:00.000Z', isRecurring: false, recurringRuleId: null, createdAt: '', updatedAt: '' },
        ];
        const debts = [
            { id: 'd1', personName: 'Friend', direction: 'owed_to_me', totalAmountPaise: 1000000, paidAmountPaise: 0, dueDate: null, notes: null, isSettled: false, createdAt: '', updatedAt: '' },
            { id: 'd2', personName: 'Sibling', direction: 'i_owe', totalAmountPaise: 500000, paidAmountPaise: 0, dueDate: null, notes: null, isSettled: false, createdAt: '', updatedAt: '' },
        ];
        const assets = [
            { id: 'a1', name: 'Nifty 50 Index', kind: 'mutual_fund', accountId: null, contributedPaise: 2000000, currentValuePaise: 2200000, lastValuedAt: '2027-01-01', notes: null, createdAt: '', updatedAt: '' },
        ];
        const summaries = (0, calculations_1.calculateAccountBalances)(accounts, txs);
        // Bank = 50k - 10k (lend) + 5k (borrow) = 45k
        strict_1.default.equal(summaries[0].currentBalancePaise, 4500000);
        const cashflow = (0, calculations_1.calculateMonthlyCashflow)(txs, '2027-01');
        strict_1.default.equal(cashflow.actualIncomePaise, 0);
        strict_1.default.equal(cashflow.netExpensePaise, 0);
        const nw = (0, calculations_1.calculateNetWorth)(summaries, { assets, debts });
        strict_1.default.equal(nw.liquidAssetsPaise, 4500000);
        strict_1.default.equal(nw.investmentAssetsPaise, 2200000);
        strict_1.default.equal(nw.receivablesPaise, 1000000);
        strict_1.default.equal(nw.debtLiabilitiesPaise, 500000);
        // Net Worth = 45k + 22k + 10k - 5k = 72k (unchanged by lending/borrowing!)
        strict_1.default.equal(nw.netWorthPaise, 7200000);
    });
});
(0, node_test_1.describe)('Financial Intelligence Engine', () => {
    (0, node_test_1.it)('surfaces unassigned money, investment readiness, and emergency coverage insights', () => {
        const views = (0, pools_1.calculatePoolBalances)(defaultPools, [
            { id: '1', poolId: 'p_inv', kind: 'allocation', amountPaise: 4000000, month: '2027-01', description: '', relatedTxId: null, occurredAt: '' },
            { id: '2', poolId: 'p_em', kind: 'allocation', amountPaise: 4000000, month: '2027-01', description: '', relatedTxId: null, occurredAt: '' },
        ]);
        const insights = (0, intelligence_1.generateFinancialInsights)({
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
        strict_1.default.ok(insights.some((i) => i.id === 'ins_unassigned'));
        strict_1.default.ok(insights.some((i) => i.id === 'ins_inv_reserve'));
        strict_1.default.ok(insights.some((i) => i.id === 'ins_em_low'));
    });
});
(0, node_test_1.describe)('Exact Conservation Identity (Zero Paisa Difference)', () => {
    (0, node_test_1.it)('ensures sum of ALL active pools + unassigned === Liquid Cash, and Liquid + Assets + Receivables - Liabilities === Net Worth', () => {
        const poolsWithBills = [
            ...defaultPools,
            makePool({ id: 'pool_bills', name: 'Bills Reserve', kind: 'custom', allocationMode: 'manual', withdrawalPriority: 7, isProtected: true }),
        ];
        const movements = [
            { id: '1', poolId: 'p_gen', kind: 'allocation', amountPaise: 1000000, month: '2027-01', description: '', relatedTxId: null, occurredAt: '' },
            { id: '2', poolId: 'p_spend', kind: 'allocation', amountPaise: 1200000, month: '2027-01', description: '', relatedTxId: null, occurredAt: '' },
            { id: '3', poolId: 'p_spend', kind: 'spend', amountPaise: -85000, month: '2027-01', description: '', relatedTxId: null, occurredAt: '' },
            { id: '4', poolId: 'p_goals', kind: 'allocation', amountPaise: 800000, month: '2027-01', description: '', relatedTxId: null, occurredAt: '' },
            { id: '5', poolId: 'p_inv', kind: 'allocation', amountPaise: 500000, month: '2027-01', description: '', relatedTxId: null, occurredAt: '' },
            { id: '6', poolId: 'p_save', kind: 'allocation', amountPaise: 2500000, month: '2027-01', description: '', relatedTxId: null, occurredAt: '' },
            { id: '7', poolId: 'p_em', kind: 'allocation', amountPaise: 3000000, month: '2027-01', description: '', relatedTxId: null, occurredAt: '' },
            { id: '8', poolId: 'pool_bills', kind: 'allocation', amountPaise: 350000, month: '2027-01', description: '', relatedTxId: null, occurredAt: '' },
        ];
        const views = (0, pools_1.calculatePoolBalances)(poolsWithBills, movements);
        const totals = (0, pools_1.summarizePoolTotals)(views);
        const liquidCash = 12270000; // ₹1,22,700
        const unassigned = liquidCash - totals.totalAllocatedPaise;
        strict_1.default.equal(totals.totalAllocatedPaise, 9265000); // ₹92,650
        strict_1.default.equal(unassigned, 3005000); // ₹30,050
        strict_1.default.equal(totals.totalAllocatedPaise + unassigned, liquidCash);
        const accounts = [
            { id: 'bank', name: 'Bank', type: 'savings', purpose: 'everyday', description: null, openingBalancePaise: liquidCash, currency: 'INR', bankName: null, creditLimitPaise: null, isActive: true, createdAt: '', updatedAt: '' },
            { id: 'cc', name: 'Card', type: 'credit_card', purpose: 'credit', description: null, openingBalancePaise: -420000, currency: 'INR', bankName: null, creditLimitPaise: 10000000, isActive: true, createdAt: '', updatedAt: '' },
        ];
        const assets = [
            { id: 'a1', name: 'Nifty 50', kind: 'mutual_fund', accountId: null, contributedPaise: 4500000, currentValuePaise: 4920000, lastValuedAt: null, notes: null, createdAt: '', updatedAt: '' },
            { id: 'a2', name: 'Gold', kind: 'gold', accountId: null, contributedPaise: 1500000, currentValuePaise: 1650000, lastValuedAt: null, notes: null, createdAt: '', updatedAt: '' },
        ];
        const debts = [
            { id: 'd1', personName: 'Rahul', direction: 'i_owe', totalAmountPaise: 250000, paidAmountPaise: 50000, dueDate: null, notes: null, isSettled: false, createdAt: '', updatedAt: '' },
            { id: 'd2', personName: 'Aman', direction: 'owed_to_me', totalAmountPaise: 150000, paidAmountPaise: 0, dueDate: null, notes: null, isSettled: false, createdAt: '', updatedAt: '' },
        ];
        const nw = (0, calculations_1.calculateNetWorth)((0, calculations_1.calculateAccountBalances)(accounts, []), { assets, debts });
        strict_1.default.equal(nw.liquidAssetsPaise, liquidCash);
        strict_1.default.equal(totals.totalAllocatedPaise + unassigned + nw.investmentAssetsPaise + nw.receivablesPaise - nw.totalLiabilitiesPaise, nw.netWorthPaise);
        strict_1.default.equal(nw.netWorthPaise, 18370000); // ₹1,83,700 exact
    });
    (0, node_test_1.it)('keeps Net Worth intact when investing ₹800 from bank cash into a holding and prevents negative Unassigned', () => {
        const accounts = [
            { id: 'bank', name: 'Bank', type: 'savings', purpose: 'everyday', description: null, openingBalancePaise: 100000, currency: 'INR', bankName: null, creditLimitPaise: null, isActive: true, createdAt: '', updatedAt: '' },
        ];
        // ₹1,000 in bank, ₹1,000 in Monthly Spending pool (₹0 in Investment Reserve, ₹0 Unassigned)
        const investTx = [
            { id: 'tx_inv', type: 'investment', amountPaise: 80000, accountId: 'bank', toAccountId: null, categoryId: 'cat_investment', subcategoryId: null, goalId: null, description: 'Nifty ETF', notes: null, tags: [], occurredAt: '2027-01-10T00:00:00.000Z', isRecurring: false, recurringRuleId: null, createdAt: '', updatedAt: '' },
        ];
        const assets = [
            { id: 'a_inv', name: 'Nifty ETF', kind: 'mutual_fund', accountId: null, contributedPaise: 80000, currentValuePaise: 80000, lastValuedAt: null, notes: null, createdAt: '', updatedAt: '' },
        ];
        const viewsBefore = (0, pools_1.calculatePoolBalances)(defaultPools, [
            { id: 'm1', poolId: 'p_spend', kind: 'allocation', amountPaise: 100000, month: '2027-01', description: '', relatedTxId: null, occurredAt: '' },
        ]);
        // Cascading withdrawal takes ₹800 from Monthly Spending when Investment Reserve is ₹0
        const prop = (0, pools_1.proposeWithdrawal)(80000, viewsBefore);
        strict_1.default.equal(prop.coveredPaise, 80000);
        strict_1.default.equal(prop.slices[0].pool.id, 'p_spend');
        strict_1.default.equal(prop.slices[0].withdrawPaise, 80000);
        const viewsAfter = (0, pools_1.calculatePoolBalances)(defaultPools, [
            { id: 'm1', poolId: 'p_spend', kind: 'allocation', amountPaise: 100000, month: '2027-01', description: '', relatedTxId: null, occurredAt: '' },
            { id: 'm2', poolId: 'p_spend', kind: 'withdrawal', amountPaise: -80000, month: '2027-01', description: 'Invested', relatedTxId: 'tx_inv', occurredAt: '' },
        ]);
        const poolTotalsAfter = (0, pools_1.summarizePoolTotals)(viewsAfter);
        const nw = (0, calculations_1.calculateNetWorth)((0, calculations_1.calculateAccountBalances)(accounts, investTx), { assets });
        strict_1.default.equal(nw.liquidAssetsPaise, 20000); // ₹200 left in bank
        strict_1.default.equal(poolTotalsAfter.totalAllocatedPaise, 20000); // ₹200 left in pools
        strict_1.default.equal(nw.liquidAssetsPaise - poolTotalsAfter.totalAllocatedPaise, 0); // ZERO negative unassigned!
        strict_1.default.equal(nw.investmentAssetsPaise, 80000); // ₹800 holding created!
        strict_1.default.equal(nw.netWorthPaise, 100000); // Net Worth still ₹1,000!
    });
});
