"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.generateFinancialInsights = generateFinancialInsights;
const money_1 = require("./money");
const pools_1 = require("./pools");
/**
 * Generates contextual, stress-free financial intelligence recommendations.
 * Never fabricates returns or pushes unnecessary warnings.
 */
function generateFinancialInsights(params) {
    const { liquidAssetsPaise, monthlyIncomePaise, monthlyExpensePaise, monthlyMandatoryPaise, monthlyInvestedPaise, poolViews, debts, recurringExpenses, recoveryPlans, transactions = [], selectedMonth, } = params;
    const insights = [];
    const pools = (0, pools_1.summarizePoolTotals)(poolViews);
    // 1. Unassigned liquid money check
    const unassigned = liquidAssetsPaise - pools.totalAllocatedPaise;
    if (unassigned >= 100000) {
        insights.push({
            id: 'ins_unassigned',
            severity: 'info',
            title: `${(0, money_1.formatPaise)(unassigned)} unassigned`,
            detail: 'Assign this liquid money into pools so every rupee has a clear purpose.',
            icon: 'layers-outline',
            route: '/money',
        });
    }
    // 2. Investment reserve readiness
    if (pools.investmentReservePaise >= 500000) {
        insights.push({
            id: 'ins_inv_reserve',
            severity: 'positive',
            title: `${(0, money_1.formatPaise)(pools.investmentReservePaise)} ready to invest`,
            detail: 'Accumulated in your Investment Reserve. Deploy into mutual funds, ETFs, or FDs when ready.',
            icon: 'trending-up-outline',
            route: '/assets',
        });
    }
    // 3. Emergency fund coverage
    if (monthlyMandatoryPaise > 0) {
        const monthsCovered = pools.emergencyFundPaise / monthlyMandatoryPaise;
        if (monthsCovered < 3) {
            insights.push({
                id: 'ins_em_low',
                severity: 'warning',
                title: `Emergency fund covers ~${monthsCovered.toFixed(1)} months`,
                detail: 'Aim to build 6 months of essential bills for strong protection.',
                icon: 'shield-outline',
                route: '/money',
            });
        }
        else if (monthsCovered >= 6) {
            insights.push({
                id: 'ins_em_strong',
                severity: 'positive',
                title: `Emergency fund covers ~${monthsCovered.toFixed(1)} months`,
                detail: 'Strong safety net. Consider directing new income more toward investments.',
                icon: 'shield-checkmark-outline',
                route: '/money',
            });
        }
    }
    // 4. Savings rate insight
    if (monthlyIncomePaise > 0) {
        const saved = Math.max(0, monthlyIncomePaise - monthlyExpensePaise);
        const rate = Math.round((saved / monthlyIncomePaise) * 100);
        if (rate >= 40) {
            insights.push({
                id: 'ins_save_rate',
                severity: 'positive',
                title: `${rate}% savings rate this month`,
                detail: `Keeping ${(0, money_1.formatPaise)(saved + monthlyInvestedPaise)} between unspent cash and investments.`,
                icon: 'sparkles-outline',
            });
        }
        else if (monthlyExpensePaise > monthlyIncomePaise) {
            insights.push({
                id: 'ins_overspend',
                severity: 'warning',
                title: 'Spending exceeds income this month',
                detail: `Short by ${(0, money_1.formatPaise)(monthlyExpensePaise - monthlyIncomePaise)}. Use the Withdrawal Planner if covering a large expense.`,
                icon: 'alert-circle-outline',
                route: '/money',
            });
        }
    }
    // 5. Pending debts to pay
    const owedPaise = debts
        .filter((d) => !d.isSettled && d.direction === 'i_owe')
        .reduce((s, d) => s + Math.max(0, d.totalAmountPaise - d.paidAmountPaise), 0);
    if (owedPaise > 0) {
        insights.push({
            id: 'ins_debts',
            severity: 'info',
            title: `${(0, money_1.formatPaise)(owedPaise)} in pending debts`,
            detail: 'Track repayments in Debts so liabilities never slip through the cracks.',
            icon: 'people-outline',
            route: '/debts',
        });
    }
    // 6. Active recovery plans
    const activeRecoveries = recoveryPlans.filter((r) => !r.isResolved);
    if (activeRecoveries.length > 0) {
        const remainingToRecover = activeRecoveries.reduce((s, r) => s + Math.max(0, r.originalWithdrawalPaise - r.recoveredPaise), 0);
        insights.push({
            id: 'ins_recovery',
            severity: 'warning',
            title: `${(0, money_1.formatPaise)(remainingToRecover)} left to replenish`,
            detail: `${activeRecoveries.length} pool(s) were tapped recently. Replenish gradually at your own pace.`,
            icon: 'refresh-outline',
            route: '/money',
        });
    }
    // 7. Bill spike alert: flag any recurring bill paid >= 15% above expected this month
    if (selectedMonth && recurringExpenses.length > 0 && transactions.length > 0) {
        const activeBills = new Map();
        for (const r of recurringExpenses) {
            if (r.isActive && r.amountPaise > 0) {
                activeBills.set(r.name.trim().toLowerCase(), r);
            }
        }
        for (const tx of transactions) {
            if (tx.type !== 'expense' || !tx.occurredAt.startsWith(selectedMonth))
                continue;
            const rule = activeBills.get(tx.description.trim().toLowerCase());
            if (!rule)
                continue;
            const diff = tx.amountPaise - rule.amountPaise;
            if (diff > 0 && diff * 100 >= rule.amountPaise * 15) {
                insights.push({
                    id: `ins_spike_${tx.id}`,
                    severity: 'warning',
                    title: `${rule.name} spike (+${(0, money_1.formatPaise)(diff)})`,
                    detail: `Paid ${(0, money_1.formatPaise)(tx.amountPaise)} vs expected ${(0, money_1.formatPaise)(rule.amountPaise)}. Update the bill if permanent.`,
                    icon: 'trending-up-outline',
                    route: '/expenses',
                });
                break;
            }
        }
    }
    // 8. Excess Bills Reserve check (e.g. skipped bill left surplus above monthly need)
    const billsPoolBal = poolViews.find((v) => v.pool.id === 'pool_bills')?.balancePaise ?? 0;
    if (monthlyMandatoryPaise > 0 && billsPoolBal > monthlyMandatoryPaise + 10000) {
        const excess = billsPoolBal - monthlyMandatoryPaise;
        insights.push({
            id: 'ins_bills_excess',
            severity: 'info',
            title: `${(0, money_1.formatPaise)(excess)} extra in Bills Reserve`,
            detail: 'Above your monthly essential bills. Next income tops up less automatically, or move it now.',
            icon: 'swap-horizontal-outline',
            route: '/money',
        });
    }
    return insights.slice(0, 5);
}
