"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const strict_1 = __importDefault(require("node:assert/strict"));
const node_test_1 = require("node:test");
const envelopes_1 = require("../src/engine/envelopes");
const policy = {
    id: 'p1',
    name: 'Balanced',
    effectiveFromMonth: '2027-01',
    isActive: true,
    createdAt: '',
    buckets: [
        { key: 'emergency', label: 'Main Savings', basisPoints: 4000, priority: 1, protected: true, minimumPaise: 0 },
        { key: 'investments', label: 'Investments', basisPoints: 2000, priority: 2, protected: true, minimumPaise: 0 },
        { key: 'lifestyle', label: 'Lifestyle', basisPoints: 3000, priority: 3, protected: false, minimumPaise: 0 },
        { key: 'future_purchases', label: 'Future Purchases', basisPoints: 1000, priority: 4, protected: false, minimumPaise: 0 },
    ],
};
const income = [
    {
        id: 'inc1', name: 'Stipend', kind: 'stipend', expectedTakeHomePaise: 1000000, // ₹10,000
        reportedCtcAnnualPaise: null, frequency: 'monthly', creditDayOfMonth: 1,
        effectiveFromMonth: '2027-01', effectiveToMonth: null, accountId: null, isActive: true,
        notes: null, createdAt: '', updatedAt: '',
    },
];
const bills = [];
(0, node_test_1.describe)('Virtual Envelope Waterfall & Cumulative Carryover Engine', () => {
    (0, node_test_1.it)('computes automatic Main Savings with zero savings transaction and carries over uninvested ₹500', () => {
        const txs = [
            { id: '1', type: 'income', amountPaise: 1000000, accountId: 'a1', toAccountId: null, categoryId: 'cat_stipend', subcategoryId: null, goalId: null, description: 'Stipend', notes: null, tags: [], occurredAt: '2027-01-01T10:00:00.000Z', isRecurring: false, recurringRuleId: null, createdAt: '', updatedAt: '' },
            { id: '2', type: 'investment', amountPaise: 150000, accountId: 'a1', toAccountId: null, categoryId: 'cat_investment', subcategoryId: null, goalId: null, description: 'SIP', notes: null, tags: [], occurredAt: '2027-01-05T10:00:00.000Z', isRecurring: false, recurringRuleId: null, createdAt: '', updatedAt: '' },
            { id: '3', type: 'expense', amountPaise: 250000, accountId: 'a1', toAccountId: null, categoryId: 'cat_food', subcategoryId: null, goalId: null, description: 'Food', notes: null, tags: [], occurredAt: '2027-01-10T10:00:00.000Z', isRecurring: false, recurringRuleId: null, createdAt: '', updatedAt: '' },
        ];
        const m1 = (0, envelopes_1.calculateMonthlyEnvelope)({
            month: '2027-01', transactions: txs, incomeSources: income, recurringExpenses: bills, policy,
        });
        strict_1.default.equal(m1.allocatedEmergencyPaise, 400000);
        strict_1.default.equal(m1.mainSavingsDeltaPaise, 400000);
        strict_1.default.equal(m1.investmentLeftoverPaise, 50000); // ₹500 carried forward!
        strict_1.default.equal(m1.absorbedByFuturePaise, 0);
        strict_1.default.equal(m1.absorbedByInvestmentsPaise, 0);
        strict_1.default.equal(m1.overspendCoveredFromSavingsPaise, 0);
    });
    (0, node_test_1.it)('deducts overspend in strict waterfall order: Lifestyle -> Future -> Investments -> Main Savings', () => {
        // Income ₹10,000 => Main Savings ₹4,000 | Investments ₹2,000 | Lifestyle ₹3,000 | Future ₹1,000
        const txs = [
            { id: '1', type: 'income', amountPaise: 1000000, accountId: 'a1', toAccountId: null, categoryId: 'cat_stipend', subcategoryId: null, goalId: null, description: 'Stipend', notes: null, tags: [], occurredAt: '2027-01-01T10:00:00.000Z', isRecurring: false, recurringRuleId: null, createdAt: '', updatedAt: '' },
            // Spent ₹5,500 => overflow ₹2,500
            // Future absorbs ₹1,000, Investments absorbs ₹1,500, Main Savings untouched at ₹4,000!
            { id: '2', type: 'expense', amountPaise: 550000, accountId: 'a1', toAccountId: null, categoryId: 'cat_lifestyle', subcategoryId: null, goalId: null, description: 'Big month', notes: null, tags: [], occurredAt: '2027-01-12T10:00:00.000Z', isRecurring: false, recurringRuleId: null, createdAt: '', updatedAt: '' },
        ];
        const m1 = (0, envelopes_1.calculateMonthlyEnvelope)({
            month: '2027-01', transactions: txs, incomeSources: income, recurringExpenses: bills, policy,
        });
        strict_1.default.equal(m1.absorbedByFuturePaise, 100000); // ₹1,000
        strict_1.default.equal(m1.futureLeftoverPaise, 0);
        strict_1.default.equal(m1.absorbedByInvestmentsPaise, 150000); // ₹1,500
        strict_1.default.equal(m1.investmentLeftoverPaise, 50000); // ₹500 left
        strict_1.default.equal(m1.overspendCoveredFromSavingsPaise, 0);
        strict_1.default.equal(m1.mainSavingsDeltaPaise, 400000); // Protected ₹4,000!
    });
    (0, node_test_1.it)('touches Main Savings only after Lifestyle, Future, AND Investments are exhausted', () => {
        const txs = [
            { id: '1', type: 'income', amountPaise: 1000000, accountId: 'a1', toAccountId: null, categoryId: 'cat_stipend', subcategoryId: null, goalId: null, description: 'Stipend', notes: null, tags: [], occurredAt: '2027-01-01T10:00:00.000Z', isRecurring: false, recurringRuleId: null, createdAt: '', updatedAt: '' },
            // Spent ₹7,000 => overflow ₹4,000 -> Future ₹1,000 + Inv ₹2,000 + Main Savings ₹1,000
            { id: '2', type: 'expense', amountPaise: 700000, accountId: 'a1', toAccountId: null, categoryId: 'cat_lifestyle', subcategoryId: null, goalId: null, description: 'Emergency trip', notes: null, tags: [], occurredAt: '2027-01-12T10:00:00.000Z', isRecurring: false, recurringRuleId: null, createdAt: '', updatedAt: '' },
        ];
        const goals = [
            { id: 'g1', name: 'Laptop', targetAmountPaise: 5000000, currentAmountPaise: 1000000, linkedAccountId: null, targetDate: null, priority: 'high', monthlyTargetPaise: 500000, icon: 'laptop-outline', color: '#2563EB', isCompleted: false, createdAt: '', updatedAt: '' },
        ];
        const cum = (0, envelopes_1.calculateCumulativeEnvelopes)({
            upToMonth: '2027-01',
            transactions: txs,
            incomeSources: income,
            recurringExpenses: bills,
            budgetPolicies: [policy],
            goals,
        });
        strict_1.default.equal(cum.totalAbsorbedByFuturePaise, 100000);
        strict_1.default.equal(cum.totalAbsorbedByInvestmentsPaise, 200000);
        strict_1.default.equal(cum.totalOverspendAbsorbedPaise, 100000);
        strict_1.default.equal(cum.cumulativeMainSavingsPaise, 300000); // ₹4,000 - ₹1,000 = ₹3,000
        strict_1.default.equal(cum.cumulativeGoalsPaise, 1000000);
    });
});
