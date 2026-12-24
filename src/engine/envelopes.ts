import {
  BudgetPolicy,
  Goal,
  IncomeSource,
  MonthKey,
  Paise,
  RecurringExpense,
  Transaction,
} from '../types/finance';
import {
  calculateMandatoryExpenses,
  calculateMonthlyCashflow,
  calculatePlannedMonthlyIncome,
  generateBudgetAllocations,
} from './calculations';
import { compareMonths, shiftMonth } from './date';

export interface MonthlyEnvelopeResult {
  month: MonthKey;
  incomeBasisPaise: Paise;
  actualIncomePaise: Paise;
  mandatoryReservedPaise: Paise;
  availableToAllocatePaise: Paise;

  // Allocated targets from policy
  allocatedEmergencyPaise: Paise;
  allocatedInvestmentsPaise: Paise;
  allocatedLifestylePaise: Paise;
  allocatedFuturePaise: Paise;

  // Real recorded usage this month
  lifestyleSpentPaise: Paise;
  investmentsMadePaise: Paise;
  futurePurchasesUsedPaise: Paise;
  explicitGoalSavedPaise: Paise;

  // Waterfall overspend absorption (Lifestyle -> Future -> Investments -> Main Savings)
  absorbedByFuturePaise: Paise;
  absorbedByInvestmentsPaise: Paise;
  overspendCoveredFromSavingsPaise: Paise;

  /**
   * Automatic Main Savings for the month (stays in bank — NO transaction needed!).
   * Protected: only touched after Lifestyle, Future Purchases, AND unused Investments are exhausted.
   */
  mainSavingsDeltaPaise: Paise;
  investmentLeftoverPaise: Paise;
  futureLeftoverPaise: Paise;
  lifestyleLeftoverPaise: Paise;
}

export interface CumulativeEnvelopeSummary {
  monthsIncluded: MonthKey[];
  /** Total automatic Main Savings accumulated across all months (after last-resort overspend deductions). */
  cumulativeMainSavingsPaise: Paise;
  /** Total uninvested allocation left over from past months (e.g. ₹2,000 target - ₹1,500 invested = ₹500). */
  cumulativeInvestmentCarryoverPaise: Paise;
  /** Total unused Future Purchases allocation accumulated across months. */
  cumulativeFutureCarryoverPaise: Paise;
  /** Total Goals balance (tracked separately so Main Savings and Goals are clearly distinct). */
  cumulativeGoalsPaise: Paise;
  /** Total overspend absorbed from Future Purchases across all months. */
  totalAbsorbedByFuturePaise: Paise;
  /** Total overspend absorbed from Investments across all months. */
  totalAbsorbedByInvestmentsPaise: Paise;
  /** Total overspend absorbed from Main Savings across all months. */
  totalOverspendAbsorbedPaise: Paise;
  /** Total real invested transactions across all months. */
  totalInvestedAllTimePaise: Paise;
}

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
export function calculateMonthlyEnvelope(params: {
  month: MonthKey;
  transactions: Transaction[];
  incomeSources: IncomeSource[];
  recurringExpenses: RecurringExpense[];
  policy: BudgetPolicy | undefined;
}): MonthlyEnvelopeResult {
  const { month, transactions, incomeSources, recurringExpenses, policy } = params;

  const cashflow = calculateMonthlyCashflow(transactions, month);
  const plannedIncome = calculatePlannedMonthlyIncome(incomeSources, month);
  const incomeBasisPaise = cashflow.actualIncomePaise > 0 ? cashflow.actualIncomePaise : plannedIncome;
  const mandatoryReservedPaise = calculateMandatoryExpenses(recurringExpenses);

  const plan = policy
    ? generateBudgetAllocations(incomeBasisPaise, mandatoryReservedPaise, policy)
    : null;

  const allocOf = (key: string) =>
    plan?.allocations.find((a) => a.bucketKey === key)?.allocatedPaise ?? 0;

  const allocatedEmergencyPaise = allocOf('emergency');
  const allocatedInvestmentsPaise = allocOf('investments');
  const allocatedLifestylePaise = allocOf('lifestyle');
  const allocatedFuturePaise = allocOf('future_purchases');

  // Split Future Purchases out from Lifestyle so nothing is double-counted
  let futurePurchasesUsedPaise = 0;
  let explicitGoalSavedPaise = 0;
  for (const tx of transactions) {
    if (!tx.occurredAt.startsWith(month)) continue;
    if (tx.categoryId === 'cat_future_purchase') {
      if (tx.type === 'expense' || tx.type === 'savings') {
        futurePurchasesUsedPaise += Math.trunc(tx.amountPaise);
      } else if (tx.type === 'refund') {
        futurePurchasesUsedPaise -= Math.trunc(tx.amountPaise);
      }
    } else if (tx.type === 'savings') {
      explicitGoalSavedPaise += Math.trunc(tx.amountPaise);
    }
  }
  futurePurchasesUsedPaise = Math.max(0, futurePurchasesUsedPaise);

  const futureExpenseOnly = transactions
    .filter((tx) => tx.occurredAt.startsWith(month) && tx.categoryId === 'cat_future_purchase')
    .reduce(
      (s, tx) =>
        tx.type === 'expense'
          ? s + Math.trunc(tx.amountPaise)
          : tx.type === 'refund'
            ? s - Math.trunc(tx.amountPaise)
            : s,
      0
    );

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

  const mainSavingsDeltaPaise =
    allocatedEmergencyPaise - overspendCoveredFromSavingsPaise - explicitGoalSavedPaise;

  const investmentLeftoverPaise =
    allocatedInvestmentsPaise - investmentsMadePaise - absorbedByInvestmentsPaise;
  const futureLeftoverPaise =
    allocatedFuturePaise - futurePurchasesUsedPaise - absorbedByFuturePaise;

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
export function calculateCumulativeEnvelopes(params: {
  upToMonth: MonthKey;
  transactions: Transaction[];
  incomeSources: IncomeSource[];
  recurringExpenses: RecurringExpense[];
  budgetPolicies: BudgetPolicy[];
  goals: Goal[];
}): CumulativeEnvelopeSummary {
  const { upToMonth, transactions, incomeSources, recurringExpenses, budgetPolicies, goals } = params;

  const monthSet = new Set<MonthKey>();
  for (const tx of transactions) {
    const m = tx.occurredAt.slice(0, 7);
    if (compareMonths(m, upToMonth) <= 0) monthSet.add(m);
  }
  monthSet.add(upToMonth);

  const sortedStarts = Array.from(monthSet).sort(compareMonths);
  const firstMonth = sortedStarts[0] ?? upToMonth;

  const monthsIncluded: MonthKey[] = [];
  let cursor = firstMonth;
  let guard = 0;
  while (compareMonths(cursor, upToMonth) <= 0 && guard < 60) {
    monthsIncluded.push(cursor);
    cursor = shiftMonth(cursor, 1);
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
    const policy =
      budgetPolicies.find((p) => p.isActive && p.effectiveFromMonth <= m) ?? budgetPolicies[0];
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
