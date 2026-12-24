"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.calculateMonthlyEnvelope = calculateMonthlyEnvelope;
exports.calculateCumulativeEnvelopes = calculateCumulativeEnvelopes;
const calculations_1 = require("./calculations");
const date_1 = require("./date");
/**
 * Calculates virtual envelope numbers for a single month without requiring
 * fake "Emergency Savings" or "Future Goal" transfer transactions.
 *
 * Waterfall deduction order when normal expenses exceed Lifestyle:
 *   1. Lifestyle
 *   2. Future Purchases (unused budget)
 *   3. Investments (uninvested budget)
 *   4. Main Savings (last resort)
 */
function calculateMonthlyEnvelope(params) {
    const { month, transactions, incomeSources, recurringExpenses, policy } = params;
    const cashflow = (0, calculations_1.calculateMonthlyCashflow)(transactions, month);
    const plannedIncome = (0, calculations_1.calculatePlannedMonthlyIncome)(incomeSources, month);
    const incomeBasisPaise = cashflow.actualIncomePaise > 0 ? cashflow.actualIncomePaise : plannedIncome;
    const mandatoryReservedPaise = (0, calculations_1.calculateMandatoryExpenses)(recurringExpenses);
    const plan = policy
        ? (0, calculations_1.generateBudgetAllocations)(incomeBasisPaise, mandatoryReservedPaise, policy)
        : null;
    const allocOf = (key) => plan?.allocations.find((a) => a.bucketKey === key)?.allocatedPaise ?? 0;
    const allocatedEmergencyPaise = allocOf('emergency');
    const allocatedInvestmentsPaise = allocOf('investments');
    const allocatedLifestylePaise = allocOf('lifestyle');
    const allocatedFuturePaise = allocOf('future_purchases');
    // Split Future Purchases out from Lifestyle so nothing is double-counted
    let futurePurchasesUsedPaise = 0;
    let explicitGoalSavedPaise = 0;
    for (const tx of transactions) {
        if (!tx.occurredAt.startsWith(month))
            continue;
        if (tx.categoryId === 'cat_future_purchase') {
            if (tx.type === 'expense' || tx.type === 'savings') {
                futurePurchasesUsedPaise += Math.trunc(tx.amountPaise);
            }
            else if (tx.type === 'refund') {
                futurePurchasesUsedPaise -= Math.trunc(tx.amountPaise);
            }
        }
        else if (tx.type === 'savings') {
            explicitGoalSavedPaise += Math.trunc(tx.amountPaise);
        }
    }
    futurePurchasesUsedPaise = Math.max(0, futurePurchasesUsedPaise);
    const futureExpenseOnly = transactions
        .filter((tx) => tx.occurredAt.startsWith(month) && tx.categoryId === 'cat_future_purchase')
        .reduce((s, tx) => tx.type === 'expense'
        ? s + Math.trunc(tx.amountPaise)
        : tx.type === 'refund'
            ? s - Math.trunc(tx.amountPaise)
            : s, 0);
    const lifestyleSpentPaise = Math.max(0, cashflow.netExpensePaise - Math.max(0, futureExpenseOnly));
    const investmentsMadePaise = cashflow.investmentPaise;
    // Step 1: Lifestyle
    const lifestyleLeftoverPaise = Math.max(0, allocatedLifestylePaise - lifestyleSpentPaise);
    let overflow = Math.max(0, lifestyleSpentPaise - allocatedLifestylePaise);
    // Step 2: Future Purchases absorbs overflow next
    const availableFuture = Math.max(0, allocatedFuturePaise - futurePurchasesUsedPaise);
    const absorbedByFuturePaise = Math.min(overflow, availableFuture);
    overflow -= absorbedByFuturePaise;
    // Step 3: Unused Investments allocation absorbs remaining overflow next
    const availableInvest = Math.max(0, allocatedInvestmentsPaise - investmentsMadePaise);
    const absorbedByInvestmentsPaise = Math.min(overflow, availableInvest);
    overflow -= absorbedByInvestmentsPaise;
    // Step 4: Main Savings is the LAST resort
    const overspendCoveredFromSavingsPaise = overflow;
    const mainSavingsDeltaPaise = allocatedEmergencyPaise - overspendCoveredFromSavingsPaise - explicitGoalSavedPaise;
    const investmentLeftoverPaise = allocatedInvestmentsPaise - investmentsMadePaise - absorbedByInvestmentsPaise;
    const futureLeftoverPaise = allocatedFuturePaise - futurePurchasesUsedPaise - absorbedByFuturePaise;
    return {
        month,
        incomeBasisPaise,
        actualIncomePaise: cashflow.actualIncomePaise,
        mandatoryReservedPaise,
        availableToAllocatePaise: plan?.availableToAllocatePaise ?? 0,
        allocatedEmergencyPaise,
        allocatedInvestmentsPaise,
        allocatedLifestylePaise,
        allocatedFuturePaise,
        lifestyleSpentPaise,
        investmentsMadePaise,
        futurePurchasesUsedPaise,
        explicitGoalSavedPaise,
        absorbedByFuturePaise,
        absorbedByInvestmentsPaise,
        overspendCoveredFromSavingsPaise,
        mainSavingsDeltaPaise,
        investmentLeftoverPaise,
        futureLeftoverPaise,
        lifestyleLeftoverPaise,
    };
}
/**
 * Computes the cumulative virtual envelope dashboard from the earliest recorded
 * month up to `upToMonth`.
 */
function calculateCumulativeEnvelopes(params) {
    const { upToMonth, transactions, incomeSources, recurringExpenses, budgetPolicies, goals } = params;
    const monthSet = new Set();
    for (const tx of transactions) {
        const m = tx.occurredAt.slice(0, 7);
        if ((0, date_1.compareMonths)(m, upToMonth) <= 0)
            monthSet.add(m);
    }
    monthSet.add(upToMonth);
    const sortedStarts = Array.from(monthSet).sort(date_1.compareMonths);
    const firstMonth = sortedStarts[0] ?? upToMonth;
    const monthsIncluded = [];
    let cursor = firstMonth;
    let guard = 0;
    while ((0, date_1.compareMonths)(cursor, upToMonth) <= 0 && guard < 60) {
        monthsIncluded.push(cursor);
        cursor = (0, date_1.shiftMonth)(cursor, 1);
        guard++;
    }
    let cumulativeMainSavingsPaise = 0;
    let cumulativeInvestmentCarryoverPaise = 0;
    let cumulativeFutureCarryoverPaise = 0;
    let totalAbsorbedByFuturePaise = 0;
    let totalAbsorbedByInvestmentsPaise = 0;
    let totalOverspendAbsorbedPaise = 0;
    let totalInvestedAllTimePaise = 0;
    for (const m of monthsIncluded) {
        const policy = budgetPolicies.find((p) => p.isActive && p.effectiveFromMonth <= m) ?? budgetPolicies[0];
        const env = calculateMonthlyEnvelope({
            month: m,
            transactions,
            incomeSources,
            recurringExpenses,
            policy,
        });
        cumulativeMainSavingsPaise += env.mainSavingsDeltaPaise;
        cumulativeInvestmentCarryoverPaise += env.investmentLeftoverPaise;
        cumulativeFutureCarryoverPaise += env.futureLeftoverPaise;
        totalAbsorbedByFuturePaise += env.absorbedByFuturePaise;
        totalAbsorbedByInvestmentsPaise += env.absorbedByInvestmentsPaise;
        totalOverspendAbsorbedPaise += env.overspendCoveredFromSavingsPaise;
        totalInvestedAllTimePaise += env.investmentsMadePaise;
    }
    const cumulativeGoalsPaise = goals.reduce((s, g) => s + Math.max(0, Math.trunc(g.currentAmountPaise)), 0);
    return {
        monthsIncluded,
        cumulativeMainSavingsPaise,
        cumulativeInvestmentCarryoverPaise,
        cumulativeFutureCarryoverPaise,
        cumulativeGoalsPaise,
        totalAbsorbedByFuturePaise,
        totalAbsorbedByInvestmentsPaise,
        totalOverspendAbsorbedPaise,
        totalInvestedAllTimePaise,
    };
}
