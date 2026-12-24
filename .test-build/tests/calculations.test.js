"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const strict_1 = __importDefault(require("node:assert/strict"));
const node_test_1 = require("node:test");
const calculations_1 = require("../src/engine/calculations");
const date_1 = require("../src/engine/date");
const money_1 = require("../src/engine/money");
const basePolicy = {
    id: 'pol_1',
    name: 'Balanced',
    effectiveFromMonth: '2027-01',
    isActive: true,
    createdAt: '2027-01-01T00:00:00.000Z',
    buckets: [
        { key: 'emergency', label: 'Emergency', basisPoints: 3333, priority: 1, protected: true, minimumPaise: 500000 },
        { key: 'investments', label: 'Investments', basisPoints: 3333, priority: 2, protected: true, minimumPaise: 500000 },
        { key: 'lifestyle', label: 'Lifestyle', basisPoints: 2222, priority: 3, protected: false, minimumPaise: 0 },
        { key: 'future_purchases', label: 'Future', basisPoints: 1112, priority: 4, protected: false, minimumPaise: 0 },
    ],
};
(0, node_test_1.describe)('Money & INR precision', () => {
    (0, node_test_1.it)('parses INR strings to exact integer paise without float drift', () => {
        strict_1.default.equal((0, money_1.parseInrToPaise)('75,000'), 7500000);
        strict_1.default.equal((0, money_1.parseInrToPaise)('₹1,234.56'), 123456);
        strict_1.default.equal((0, money_1.parseInrToPaise)('19.99'), 1999);
        strict_1.default.equal((0, money_1.parseInrToPaise)('100.5'), 10050);
        strict_1.default.equal((0, money_1.parseInrToPaise)('-250'), -25000);
        strict_1.default.equal((0, money_1.parseInrToPaise)('invalid'), null);
    });
    (0, node_test_1.it)('formats paise using Indian numbering system', () => {
        strict_1.default.equal((0, money_1.formatPaise)(12600000), '₹1,26,000');
        strict_1.default.equal((0, money_1.formatPaise)(7500000), '₹75,000');
        strict_1.default.equal((0, money_1.formatPaise)(15050), '₹150.50');
        strict_1.default.equal((0, money_1.formatPaise)(-1200000), '-₹12,000');
        strict_1.default.equal((0, money_1.formatPaise)(20000000, { compact: true }), '₹2.00L');
    });
    (0, node_test_1.it)('allocates remainders deterministically so sum equals exact total', () => {
        const allocs = (0, money_1.allocateByWeights)(100, [3333, 3333, 2222, 1112]);
        strict_1.default.equal(allocs.reduce((a, b) => a + b, 0), 100);
        const odd = (0, money_1.allocateByWeights)(1, [1, 1, 1]);
        strict_1.default.deepEqual(odd, [1, 0, 0]);
        const zero = (0, money_1.allocateByWeights)(0, [50, 50]);
        strict_1.default.deepEqual(zero, [0, 0]);
    });
});
(0, node_test_1.describe)('Date boundaries and leap years', () => {
    (0, node_test_1.it)('handles leap years correctly', () => {
        strict_1.default.equal((0, date_1.isLeapYear)(2024), true);
        strict_1.default.equal((0, date_1.isLeapYear)(2027), false);
        strict_1.default.equal((0, date_1.isLeapYear)(2000), true);
        strict_1.default.equal((0, date_1.isLeapYear)(1900), false);
        strict_1.default.equal((0, date_1.getDaysInMonth)('2024-02'), 29);
        strict_1.default.equal((0, date_1.getDaysInMonth)('2027-02'), 28);
        strict_1.default.equal((0, date_1.getDaysInMonth)('2027-04'), 30);
        strict_1.default.equal((0, date_1.getDaysInMonth)('2027-01'), 31);
    });
});
(0, node_test_1.describe)('Income & scheduled changes', () => {
    const sources = [
        {
            id: 'inc_1',
            name: 'Internship Stipend',
            kind: 'stipend',
            expectedTakeHomePaise: 7500000, // ₹75,000
            reportedCtcAnnualPaise: null,
            frequency: 'monthly',
            creditDayOfMonth: 1,
            effectiveFromMonth: '2027-01',
            effectiveToMonth: '2027-06',
            accountId: 'acc_1',
            isActive: true,
            notes: null,
            createdAt: '',
            updatedAt: '',
        },
        {
            id: 'inc_2',
            name: 'Full-Time Salary',
            kind: 'salary',
            expectedTakeHomePaise: 10500000, // ₹1,05,000 take-home (never uses CTC!)
            reportedCtcAnnualPaise: 180000000, // ₹18 LPA CTC informational
            frequency: 'monthly',
            creditDayOfMonth: 1,
            effectiveFromMonth: '2027-07',
            effectiveToMonth: null,
            accountId: 'acc_1',
            isActive: true,
            notes: null,
            createdAt: '',
            updatedAt: '',
        },
    ];
    (0, node_test_1.it)('switches income automatically by month and never treats CTC as take-home', () => {
        strict_1.default.equal((0, calculations_1.calculatePlannedMonthlyIncome)(sources, '2026-12'), 0);
        strict_1.default.equal((0, calculations_1.calculatePlannedMonthlyIncome)(sources, '2027-03'), 7500000);
        strict_1.default.equal((0, calculations_1.calculatePlannedMonthlyIncome)(sources, '2027-06'), 7500000);
        strict_1.default.equal((0, calculations_1.calculatePlannedMonthlyIncome)(sources, '2027-07'), 10500000);
    });
});
(0, node_test_1.describe)('Mandatory expenses & frequency normalization', () => {
    (0, node_test_1.it)('normalizes recurring frequencies and excludes optional items by default', () => {
        strict_1.default.equal((0, calculations_1.normalizeToMonthlyPaise)(1200000, 'yearly'), 100000);
        strict_1.default.equal((0, calculations_1.normalizeToMonthlyPaise)(300000, 'quarterly'), 100000);
        strict_1.default.equal((0, calculations_1.normalizeToMonthlyPaise)(50000, 'one_time'), 0);
        const expenses = [
            {
                id: 'r1', name: 'Rent', categoryId: 'cat_rent', amountPaise: 1200000,
                isFixed: true, frequency: 'monthly', dueDayOfMonth: 5, accountId: null,
                isEssential: true, isActive: true, notes: null, createdAt: '', updatedAt: '',
            },
            {
                id: 'r2', name: 'Streaming', categoryId: 'cat_sub', amountPaise: 50000,
                isFixed: true, frequency: 'monthly', dueDayOfMonth: 10, accountId: null,
                isEssential: false, isActive: true, notes: null, createdAt: '', updatedAt: '',
            },
            {
                id: 'r3', name: 'Inactive Gym', categoryId: 'cat_life', amountPaise: 200000,
                isFixed: true, frequency: 'monthly', dueDayOfMonth: 1, accountId: null,
                isEssential: true, isActive: false, notes: null, createdAt: '', updatedAt: '',
            },
        ];
        strict_1.default.equal((0, calculations_1.calculateMandatoryExpenses)(expenses), 1200000);
        strict_1.default.equal((0, calculations_1.calculateMandatoryExpenses)(expenses, { includeOptional: true }), 1250000);
    });
});
(0, node_test_1.describe)('Budget allocation engine', () => {
    (0, node_test_1.it)('allocates available income with zero rounding loss', () => {
        const plan = (0, calculations_1.generateBudgetAllocations)(7500000, 3000000, basePolicy);
        strict_1.default.equal(plan.availableToAllocatePaise, 4500000);
        strict_1.default.equal(plan.isInsufficientIncome, false);
        const total = plan.allocations.reduce((s, a) => s + a.allocatedPaise, 0);
        strict_1.default.equal(total, 4500000);
        strict_1.default.equal(plan.protectedShortfallPaise, 0);
    });
    (0, node_test_1.it)('surfaces shortfalls on insufficient income instead of silently dropping protected buckets', () => {
        const plan = (0, calculations_1.generateBudgetAllocations)(2000000, 2500000, basePolicy);
        strict_1.default.equal(plan.isInsufficientIncome, true);
        strict_1.default.equal(plan.deficitPaise, 500000);
        strict_1.default.equal(plan.availableToAllocatePaise, 0);
        strict_1.default.equal(plan.protectedShortfallPaise, 1000000); // Both ₹5k protected minimums flagged
    });
    (0, node_test_1.it)('handles partial protected minimum funding in priority order', () => {
        const plan = (0, calculations_1.generateBudgetAllocations)(3200000, 2500000, basePolicy);
        // Available = ₹7,000 -> Emergency (priority 1) gets ₹5,000, Investments (priority 2) gets ₹2,000 (shortfall ₹3,000)
        const em = plan.allocations.find((a) => a.bucketKey === 'emergency');
        const inv = plan.allocations.find((a) => a.bucketKey === 'investments');
        strict_1.default.equal(em.allocatedPaise, 500000);
        strict_1.default.equal(em.shortfallPaise, 0);
        strict_1.default.equal(inv.allocatedPaise, 200000);
        strict_1.default.equal(inv.shortfallPaise, 300000);
        strict_1.default.equal(plan.isInsufficientIncome, true);
    });
});
(0, node_test_1.describe)('Account ledger, transfers, credit cards & net worth', () => {
    const accounts = [
        { id: 'bank', name: 'Bank', type: 'savings', purpose: 'everyday', description: null, openingBalancePaise: 7500000, currency: 'INR', bankName: null, creditLimitPaise: null, isActive: true, createdAt: '', updatedAt: '' },
        { id: 'cc', name: 'Card', type: 'credit_card', purpose: 'credit', description: null, openingBalancePaise: 0, currency: 'INR', bankName: null, creditLimitPaise: 5000000, isActive: true, createdAt: '', updatedAt: '' },
        { id: 'inv', name: 'Demat', type: 'investment', purpose: 'investment', description: null, openingBalancePaise: 0, currency: 'INR', bankName: null, creditLimitPaise: null, isActive: true, createdAt: '', updatedAt: '' },
    ];
    const txs = [
        { id: '1', type: 'income', amountPaise: 7500000, accountId: 'bank', toAccountId: null, categoryId: null, subcategoryId: null, goalId: null, description: 'Salary', notes: null, tags: [], occurredAt: '2027-01-01T10:00:00.000Z', isRecurring: false, recurringRuleId: null, createdAt: '', updatedAt: '' },
        { id: '2', type: 'expense', amountPaise: 1200000, accountId: 'bank', toAccountId: null, categoryId: null, subcategoryId: null, goalId: null, description: 'Rent', notes: null, tags: [], occurredAt: '2027-01-02T10:00:00.000Z', isRecurring: false, recurringRuleId: null, createdAt: '', updatedAt: '' },
        { id: '3', type: 'expense', amountPaise: 200000, accountId: 'bank', toAccountId: null, categoryId: null, subcategoryId: null, goalId: null, description: 'Groceries', notes: null, tags: [], occurredAt: '2027-01-03T10:00:00.000Z', isRecurring: false, recurringRuleId: null, createdAt: '', updatedAt: '' },
        { id: '4', type: 'investment', amountPaise: 1000000, accountId: 'bank', toAccountId: 'inv', categoryId: null, subcategoryId: null, goalId: null, description: 'Index Fund', notes: null, tags: [], occurredAt: '2027-01-04T10:00:00.000Z', isRecurring: false, recurringRuleId: null, createdAt: '', updatedAt: '' },
        // Credit card purchase ₹5,000 + refund ₹500 + bill payment transfer ₹4,500
        { id: '5', type: 'expense', amountPaise: 500000, accountId: 'cc', toAccountId: null, categoryId: null, subcategoryId: null, goalId: null, description: 'Flight', notes: null, tags: [], occurredAt: '2027-01-05T10:00:00.000Z', isRecurring: false, recurringRuleId: null, createdAt: '', updatedAt: '' },
        { id: '6', type: 'refund', amountPaise: 50000, accountId: 'cc', toAccountId: null, categoryId: null, subcategoryId: null, goalId: null, description: 'Flight cashback', notes: null, tags: [], occurredAt: '2027-01-06T10:00:00.000Z', isRecurring: false, recurringRuleId: null, createdAt: '', updatedAt: '' },
        { id: '7', type: 'transfer', amountPaise: 450000, accountId: 'bank', toAccountId: 'cc', categoryId: null, subcategoryId: null, goalId: null, description: 'CC Bill Payment', notes: null, tags: [], occurredAt: '2027-01-07T10:00:00.000Z', isRecurring: false, recurringRuleId: null, createdAt: '', updatedAt: '' },
    ];
    (0, node_test_1.it)('calculates exact bank balance and does not double-count credit card payments', () => {
        const summaries = (0, calculations_1.calculateAccountBalances)(accounts, txs);
        const bank = summaries.find((s) => s.account.id === 'bank');
        const cc = summaries.find((s) => s.account.id === 'cc');
        const inv = summaries.find((s) => s.account.id === 'inv');
        // 75k + 75k - 12k - 2k - 10k - 4.5k = 121.5k
        strict_1.default.equal(bank.currentBalancePaise, 12150000);
        // Card: -5k + 0.5k + 4.5k = 0 (fully paid)
        strict_1.default.equal(cc.currentBalancePaise, 0);
        strict_1.default.equal(cc.outstandingLiabilityPaise, 0);
        // Investment account received ₹10k
        strict_1.default.equal(inv.currentBalancePaise, 1000000);
        const cashflow = (0, calculations_1.calculateMonthlyCashflow)(txs, '2027-01');
        strict_1.default.equal(cashflow.actualIncomePaise, 7500000);
        // Net consumption expense = 12k + 2k + 5k - 0.5k = 18.5k (transfer & investment excluded!)
        strict_1.default.equal(cashflow.netExpensePaise, 1850000);
        strict_1.default.equal(cashflow.investmentPaise, 1000000);
        const nw = (0, calculations_1.calculateNetWorth)(summaries);
        strict_1.default.equal(nw.liquidAssetsPaise, 12150000);
        strict_1.default.equal(nw.investmentAssetsPaise, 1000000);
        strict_1.default.equal(nw.totalLiabilitiesPaise, 0);
        strict_1.default.equal(nw.netWorthPaise, 13150000);
    });
});
(0, node_test_1.describe)('Adaptive budgeting & goal progress', () => {
    (0, node_test_1.it)('computes daily allowance matching prompt example (₹8k budget, ₹6.5k spent by day 15 of 30)', () => {
        const insight = (0, calculations_1.calculateAdaptiveInsight)({
            label: 'Food',
            bucketKey: 'category',
            budgetPaise: 800000,
            spentPaise: 650000,
            month: '2027-04', // 30 days
            referenceDate: new Date(2027, 3, 15),
        });
        strict_1.default.equal(insight.remainingPaise, 150000);
        strict_1.default.equal(insight.daysRemaining, 15);
        strict_1.default.equal(insight.dailyAllowancePaise, 10000); // ₹100/day
        strict_1.default.equal(insight.risk, 'overspending');
    });
    (0, node_test_1.it)('computes goal progress and required monthly contribution', () => {
        const goal = {
            id: 'g1',
            name: 'Emergency Fund',
            targetAmountPaise: 20000000,
            currentAmountPaise: 5000000,
            linkedAccountId: null,
            targetDate: '2027-11-01',
            priority: 'critical',
            monthlyTargetPaise: 1500000,
            icon: 'shield-outline',
            color: '#0F766E',
            isCompleted: false,
            createdAt: '',
            updatedAt: '',
        };
        const res = (0, calculations_1.calculateGoalProgress)(goal, '2027-01');
        strict_1.default.equal(res.percentComplete, 25);
        strict_1.default.equal(res.remainingPaise, 15000000);
        strict_1.default.equal(res.monthsRemaining, 10);
        strict_1.default.equal(res.suggestedMonthlyPaise, 1500000);
        strict_1.default.equal(res.isOnTrack, true);
    });
});
