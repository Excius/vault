"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.normalizeToMonthlyPaise = normalizeToMonthlyPaise;
exports.calculatePlannedMonthlyIncome = calculatePlannedMonthlyIncome;
exports.calculateMandatoryExpenses = calculateMandatoryExpenses;
exports.calculateMonthlyCashflow = calculateMonthlyCashflow;
exports.generateBudgetAllocations = generateBudgetAllocations;
exports.calculateAccountBalances = calculateAccountBalances;
exports.calculateNetWorth = calculateNetWorth;
exports.calculateAdaptiveInsight = calculateAdaptiveInsight;
exports.calculateGoalProgress = calculateGoalProgress;
const date_1 = require("./date");
const money_1 = require("./money");
/**
 * Normalizes a recurring monetary amount into a monthly equivalent (integer paise).
 */
function normalizeToMonthlyPaise(amountPaise, frequency) {
    const safe = Math.max(0, Math.trunc(amountPaise));
    switch (frequency) {
        case 'daily':
            return safe * 30;
        case 'weekly':
            return (0, money_1.divRound)(safe * 52, 12);
        case 'biweekly':
            return (0, money_1.divRound)(safe * 26, 12);
        case 'monthly':
            return safe;
        case 'quarterly':
            return (0, money_1.divRound)(safe, 3);
        case 'yearly':
            return (0, money_1.divRound)(safe, 12);
        case 'one_time':
            return 0;
    }
}
/**
 * Calculates planned monthly take-home income for a given month,
 * honoring effectiveFromMonth / effectiveToMonth schedules.
 * NEVER uses reportedCtcAnnualPaise as take-home income.
 */
function calculatePlannedMonthlyIncome(sources, month) {
    return sources.reduce((sum, src) => {
        if (!src.isActive)
            return sum;
        if (!(0, date_1.isMonthInRange)(month, src.effectiveFromMonth, src.effectiveToMonth)) {
            return sum;
        }
        return sum + normalizeToMonthlyPaise(src.expectedTakeHomePaise, src.frequency);
    }, 0);
}
/**
 * Calculates monthly reserved mandatory expenses (essential active recurring items).
 */
function calculateMandatoryExpenses(expenses, options = {}) {
    return expenses.reduce((sum, item) => {
        if (!item.isActive)
            return sum;
        if (!options.includeOptional && !item.isEssential)
            return sum;
        return sum + normalizeToMonthlyPaise(item.amountPaise, item.frequency);
    }, 0);
}
/**
 * Calculates actual recorded income, expenses, investments, savings, and refunds
 * for a given month. Transfers and balance adjustments are excluded from income/expense.
 */
function calculateMonthlyCashflow(transactions, month) {
    let actualIncomePaise = 0;
    let grossExpensePaise = 0;
    let refundsPaise = 0;
    let investmentPaise = 0;
    let savingsPaise = 0;
    for (const tx of transactions) {
        if (!tx.occurredAt.startsWith(month))
            continue;
        const amt = Math.trunc(tx.amountPaise);
        switch (tx.type) {
            case 'income':
                actualIncomePaise += amt;
                break;
            case 'expense':
                grossExpensePaise += amt;
                break;
            case 'refund':
                refundsPaise += amt;
                break;
            case 'investment':
                investmentPaise += amt;
                break;
            case 'savings':
                savingsPaise += amt;
                break;
            case 'transfer':
            case 'adjustment':
            case 'lend':
            case 'borrow':
            case 'repayment':
                // Explicitly excluded from consumption income/expense totals
                break;
        }
    }
    const netExpensePaise = Math.max(0, grossExpensePaise - refundsPaise);
    const netCashflowPaise = actualIncomePaise - netExpensePaise;
    return {
        actualIncomePaise,
        grossExpensePaise,
        refundsPaise,
        netExpensePaise,
        investmentPaise,
        savingsPaise,
        netCashflowPaise,
    };
}
/**
 * Priority-based automatic budget allocation engine.
 *
 * Rules:
 * 1. Mandatory expenses are reserved first (never treated as bank deductions).
 * 2. Protected buckets receive up to their minimum amount in priority order.
 * 3. Remaining available income is distributed across buckets by basisPoints
 *    using the Largest Remainder Method (zero rounding loss).
 * 4. If income is insufficient, protected shortfalls are explicitly surfaced —
 *    protected savings/investments are NEVER silently zeroed out.
 */
function generateBudgetAllocations(incomePaise, mandatoryReservedPaise, policy) {
    const safeIncome = Math.max(0, Math.trunc(incomePaise));
    const safeMandatory = Math.max(0, Math.trunc(mandatoryReservedPaise));
    const deficitPaise = Math.max(0, safeMandatory - safeIncome);
    const availableToAllocatePaise = Math.max(0, safeIncome - safeMandatory);
    const sortedBuckets = [...policy.buckets].sort((a, b) => a.priority - b.priority);
    // Step 1: Reserve minimums for protected buckets in priority order
    const allocatedMap = new Map();
    const shortfallMap = new Map();
    let remaining = availableToAllocatePaise;
    let protectedShortfallPaise = 0;
    for (const bucket of sortedBuckets) {
        const min = bucket.protected ? Math.max(0, Math.trunc(bucket.minimumPaise)) : 0;
        if (min > 0) {
            const granted = Math.min(remaining, min);
            allocatedMap.set(bucket.key, granted);
            remaining -= granted;
            const shortfall = min - granted;
            shortfallMap.set(bucket.key, shortfall);
            protectedShortfallPaise += shortfall;
        }
        else {
            allocatedMap.set(bucket.key, 0);
            shortfallMap.set(bucket.key, 0);
        }
    }
    // Step 2: Distribute remaining funds across buckets by basisPoints
    // If no protected minimums were triggered, use full availableToAllocatePaise directly.
    const weights = sortedBuckets.map((b) => Math.max(0, Math.trunc(b.basisPoints)));
    const distributed = (0, money_1.allocateByWeights)(remaining, weights);
    const allocations = sortedBuckets.map((bucket, idx) => {
        const base = allocatedMap.get(bucket.key) ?? 0;
        const extra = distributed[idx] ?? 0;
        return {
            bucketKey: bucket.key,
            label: bucket.label,
            basisPoints: bucket.basisPoints,
            allocatedPaise: base + extra,
            minimumProtectedPaise: bucket.protected ? bucket.minimumPaise : 0,
            shortfallPaise: shortfallMap.get(bucket.key) ?? 0,
        };
    });
    const totalAllocated = allocations.reduce((s, a) => s + a.allocatedPaise, 0);
    const unallocatedRemainderPaise = Math.max(0, availableToAllocatePaise - totalAllocated);
    return {
        incomePaise: safeIncome,
        mandatoryReservedPaise: safeMandatory,
        availableToAllocatePaise,
        deficitPaise,
        isInsufficientIncome: deficitPaise > 0 || protectedShortfallPaise > 0,
        allocations,
        protectedShortfallPaise,
        unallocatedRemainderPaise,
    };
}
/**
 * Computes account balances directly from the transaction ledger.
 *
 * Asset accounts (savings, checking, cash, investment):
 *   balance = opening + income + refund - expense - investment - savings
 *             + incoming transfers - outgoing transfers + adjustment
 *
 * Credit card accounts:
 *   Tracks balance where negative = owed (liability).
 *   Purchase (expense) decreases balance (increases liability).
 *   Bill payment (transfer TO credit card) increases balance (reduces liability)
 *   without double-counting as a second expense.
 */
function calculateAccountBalances(accounts, transactions) {
    const balances = new Map();
    for (const acc of accounts) {
        balances.set(acc.id, {
            balance: Math.trunc(acc.openingBalancePaise),
            inflow: 0,
            outflow: 0,
        });
    }
    for (const tx of transactions) {
        const amt = Math.trunc(tx.amountPaise);
        const source = balances.get(tx.accountId);
        switch (tx.type) {
            case 'income':
            case 'refund':
                if (source) {
                    source.balance += amt;
                    source.inflow += amt;
                }
                break;
            case 'expense':
                if (source) {
                    source.balance -= amt;
                    source.outflow += amt;
                }
                break;
            case 'investment':
                if (source) {
                    source.balance -= amt;
                    source.outflow += amt;
                }
                if (tx.toAccountId) {
                    const dest = balances.get(tx.toAccountId);
                    if (dest) {
                        dest.balance += amt;
                        dest.inflow += amt;
                    }
                }
                break;
            case 'savings':
                // Only move money between real bank accounts when a destination account is selected.
                // Without a destination account, the money stays inside the source bank account
                // and is tracked in the corresponding Financial Pool / Goal (never vanishes!).
                if (tx.toAccountId) {
                    if (source) {
                        source.balance -= amt;
                        source.outflow += amt;
                    }
                    const dest = balances.get(tx.toAccountId);
                    if (dest) {
                        dest.balance += amt;
                        dest.inflow += amt;
                    }
                }
                break;
            case 'transfer':
                if (source) {
                    source.balance -= amt;
                    source.outflow += amt;
                }
                if (tx.toAccountId) {
                    const dest = balances.get(tx.toAccountId);
                    if (dest) {
                        dest.balance += amt;
                        dest.inflow += amt;
                    }
                }
                break;
            case 'adjustment':
                if (source) {
                    source.balance += amt;
                    if (amt >= 0)
                        source.inflow += amt;
                    else
                        source.outflow += Math.abs(amt);
                }
                break;
            case 'lend':
                // Lending reduces source account (creates a receivable, NOT an expense).
                if (source) {
                    source.balance -= amt;
                    source.outflow += amt;
                }
                break;
            case 'borrow':
                // Borrowing increases account (creates a liability, NOT income).
                if (source) {
                    source.balance += amt;
                    source.inflow += amt;
                }
                break;
            case 'repayment':
                // Signed repayment: negative = paying back a debt, positive = receiving owed money.
                if (source) {
                    source.balance += amt;
                    if (amt >= 0)
                        source.inflow += amt;
                    else
                        source.outflow += Math.abs(amt);
                }
                break;
        }
    }
    return accounts.map((account) => {
        const entry = balances.get(account.id) ?? {
            balance: account.openingBalancePaise,
            inflow: 0,
            outflow: 0,
        };
        const isCredit = account.type === 'credit_card';
        return {
            account,
            currentBalancePaise: entry.balance,
            outstandingLiabilityPaise: isCredit && entry.balance < 0 ? Math.abs(entry.balance) : 0,
            inflowPaise: entry.inflow,
            outflowPaise: entry.outflow,
        };
    });
}
/**
 * Calculates net worth separating liquid cash/bank assets, investment/manual assets,
 * receivables (money owed to me), and liabilities (cards + debts I owe).
 * Never double-counts pool allocations or fabricates investment valuations.
 */
function calculateNetWorth(summaries, extras = {}) {
    let liquidAssetsPaise = 0;
    let investmentAssetsPaise = 0;
    let cardLiabilitiesPaise = 0;
    for (const s of summaries) {
        if (!s.account.isActive)
            continue;
        if (s.account.type === 'credit_card') {
            if (s.currentBalancePaise < 0) {
                cardLiabilitiesPaise += Math.abs(s.currentBalancePaise);
            }
            else {
                liquidAssetsPaise += s.currentBalancePaise;
            }
        }
        else if (s.account.type === 'investment' || s.account.type === 'asset') {
            if (s.currentBalancePaise >= 0) {
                investmentAssetsPaise += s.currentBalancePaise;
            }
            else {
                cardLiabilitiesPaise += Math.abs(s.currentBalancePaise);
            }
        }
        else {
            if (s.currentBalancePaise >= 0) {
                liquidAssetsPaise += s.currentBalancePaise;
            }
            else {
                cardLiabilitiesPaise += Math.abs(s.currentBalancePaise);
            }
        }
    }
    // Add manually tracked assets/investments NOT already mirrored as an active account balance
    if (extras.assets) {
        for (const a of extras.assets) {
            if (!a.accountId) {
                investmentAssetsPaise += Math.max(0, Math.trunc(a.currentValuePaise));
            }
        }
    }
    let receivablesPaise = 0;
    let debtLiabilitiesPaise = 0;
    if (extras.debts) {
        for (const d of extras.debts) {
            if (d.isSettled)
                continue;
            const rem = Math.max(0, Math.trunc(d.totalAmountPaise) - Math.trunc(d.paidAmountPaise));
            if (d.direction === 'owed_to_me')
                receivablesPaise += rem;
            else
                debtLiabilitiesPaise += rem;
        }
    }
    const totalAssetsPaise = liquidAssetsPaise + investmentAssetsPaise + receivablesPaise;
    const totalLiabilitiesPaise = cardLiabilitiesPaise + debtLiabilitiesPaise;
    return {
        liquidAssetsPaise,
        investmentAssetsPaise,
        receivablesPaise,
        totalAssetsPaise,
        cardLiabilitiesPaise,
        debtLiabilitiesPaise,
        totalLiabilitiesPaise,
        netWorthPaise: totalAssetsPaise - totalLiabilitiesPaise,
    };
}
/**
 * Generates adaptive spending insight for a budget bucket or category.
 */
function calculateAdaptiveInsight(params) {
    const { label, bucketKey, budgetPaise, spentPaise, month, referenceDate = new Date() } = params;
    const { daysInMonth, daysElapsed, daysRemaining } = (0, date_1.getMonthProgress)(month, referenceDate);
    const safeBudget = Math.max(0, Math.trunc(budgetPaise));
    const safeSpent = Math.max(0, Math.trunc(spentPaise));
    const remainingPaise = safeBudget - safeSpent;
    const percentUsed = safeBudget > 0 ? Math.round((safeSpent / safeBudget) * 100) : safeSpent > 0 ? 100 : 0;
    const dailySpendRatePaise = daysElapsed > 0 ? (0, money_1.divRound)(safeSpent, daysElapsed) : 0;
    const dailyAllowancePaise = remainingPaise > 0 && daysRemaining > 0 ? Math.floor(remainingPaise / daysRemaining) : 0;
    const projectedMonthEndPaise = daysElapsed > 0 ? dailySpendRatePaise * daysInMonth : safeSpent;
    const expectedByNow = daysInMonth > 0 ? (0, money_1.divRound)(safeBudget * daysElapsed, daysInMonth) : safeBudget;
    let risk = 'on_track';
    let recommendation = 'Spending is within plan. Keep steady.';
    if (safeSpent > safeBudget && safeBudget >= 0) {
        risk = 'exceeded';
        recommendation = `Exceeded by ₹${Math.round((safeSpent - safeBudget) / 100).toLocaleString('en-IN')}. Pause discretionary spend in ${label} until next month.`;
    }
    else if (projectedMonthEndPaise > (0, money_1.divRound)(safeBudget * 115, 100) && safeSpent > expectedByNow) {
        risk = 'overspending';
        recommendation = `At current pace you may exceed ${label}. Cap daily spend at ₹${Math.round(dailyAllowancePaise / 100).toLocaleString('en-IN')}/day.`;
    }
    else if (safeSpent > expectedByNow) {
        risk = 'caution';
        recommendation = `Slightly ahead of pace. Aim for ₹${Math.round(dailyAllowancePaise / 100).toLocaleString('en-IN')}/day over the next ${daysRemaining} days.`;
    }
    return {
        label,
        bucketKey,
        budgetPaise: safeBudget,
        spentPaise: safeSpent,
        remainingPaise,
        percentUsed,
        daysElapsed,
        daysRemaining,
        dailyAllowancePaise,
        dailySpendRatePaise,
        projectedMonthEndPaise,
        risk,
        recommendation,
    };
}
/**
 * Calculates goal progress and required monthly contribution.
 */
function calculateGoalProgress(goal, currentMonth) {
    const target = Math.max(1, Math.trunc(goal.targetAmountPaise));
    const current = Math.max(0, Math.trunc(goal.currentAmountPaise));
    const remainingPaise = Math.max(0, target - current);
    const percentComplete = Math.min(100, Math.round((current / target) * 100));
    let monthsRemaining = null;
    let suggestedMonthlyPaise = goal.monthlyTargetPaise;
    if (goal.targetDate) {
        monthsRemaining = (0, date_1.getMonthsBetween)(currentMonth, goal.targetDate);
        if (remainingPaise === 0) {
            suggestedMonthlyPaise = 0;
        }
        else if (monthsRemaining > 0) {
            suggestedMonthlyPaise = Math.ceil(remainingPaise / monthsRemaining);
        }
        else {
            suggestedMonthlyPaise = remainingPaise;
        }
    }
    const isOnTrack = remainingPaise === 0 ||
        goal.monthlyTargetPaise >= suggestedMonthlyPaise ||
        suggestedMonthlyPaise === 0;
    return {
        percentComplete,
        remainingPaise,
        monthsRemaining,
        suggestedMonthlyPaise,
        isOnTrack,
    };
}
