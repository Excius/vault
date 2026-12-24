"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.calculatePoolBalances = calculatePoolBalances;
exports.suggestMonthlyPoolAllocations = suggestMonthlyPoolAllocations;
exports.proposeWithdrawal = proposeWithdrawal;
exports.calculateRolloverInstructions = calculateRolloverInstructions;
exports.summarizePoolTotals = summarizePoolTotals;
const money_1 = require("./money");
/**
 * Derives every pool's current balance strictly from the immutable `pool_movements` ledger.
 * Pool balances are virtual assignments of real money — never bank transactions.
 */
function calculatePoolBalances(pools, movements) {
    const totals = new Map();
    for (const p of pools)
        totals.set(p.id, 0);
    for (const m of movements) {
        totals.set(m.poolId, (totals.get(m.poolId) ?? 0) + Math.trunc(m.amountPaise));
    }
    return pools
        .map((pool) => ({
        pool,
        balancePaise: totals.get(pool.id) ?? 0,
    }))
        .sort((a, b) => a.pool.withdrawalPriority - b.pool.withdrawalPriority);
}
/**
 * Suggests a monthly pool allocation for a given available amount (income - mandatory bills).
 *
 * Rules:
 * 1. Fixed-amount pools are funded first (capped at remaining available).
 * 2. Percentage-based pools split the remaining amount via Largest Remainder Method.
 * 3. Any unallocated remainder stays in General Available (`pool_general`).
 */
function suggestMonthlyPoolAllocations(availablePaise, pools) {
    const safeAvailable = Math.max(0, Math.trunc(availablePaise));
    const active = pools.filter((p) => p.isActive);
    let remaining = safeAvailable;
    const allocatedMap = new Map();
    // Step 1: Fixed-amount pools in withdrawal priority order (lowest priority number first? No, highest protection first)
    const fixedPools = active
        .filter((p) => p.allocationMode === 'fixed' && p.allocationValue > 0)
        .sort((a, b) => Number(b.isProtected) - Number(a.isProtected) || a.withdrawalPriority - b.withdrawalPriority);
    for (const p of fixedPools) {
        const grant = Math.min(remaining, Math.max(0, Math.trunc(p.allocationValue)));
        allocatedMap.set(p.id, grant);
        remaining -= grant;
    }
    // Step 2: Percentage-based pools
    const pctPools = active.filter((p) => p.allocationMode === 'percentage' && p.allocationValue > 0);
    if (pctPools.length > 0 && remaining > 0) {
        const pctSum = pctPools.reduce((s, p) => s + Math.max(0, Math.trunc(p.allocationValue)), 0);
        const distributable = pctSum >= 10000 ? remaining : Math.floor((remaining * pctSum) / 10000);
        const weights = pctPools.map((p) => Math.max(0, Math.trunc(p.allocationValue)));
        const shares = (0, money_1.allocateByWeights)(distributable, weights);
        pctPools.forEach((p, idx) => {
            allocatedMap.set(p.id, (allocatedMap.get(p.id) ?? 0) + (shares[idx] ?? 0));
        });
        remaining = Math.max(0, remaining - shares.reduce((s, x) => s + x, 0));
    }
    // Step 3: Put unassigned remainder into General Available if present
    const generalPool = active.find((p) => p.kind === 'general');
    if (generalPool && remaining > 0) {
        allocatedMap.set(generalPool.id, (allocatedMap.get(generalPool.id) ?? 0) + remaining);
    }
    const items = active.map((pool) => ({
        pool,
        suggestedPaise: allocatedMap.get(pool.id) ?? 0,
    }));
    const totalAllocatedPaise = items.reduce((s, i) => s + i.suggestedPaise, 0);
    return {
        items,
        totalAllocatedPaise,
        unassignedPaise: Math.max(0, safeAvailable - totalAllocatedPaise),
    };
}
/**
 * Withdrawal Priority Engine.
 *
 * Proposes which pools should cover a sudden/large expense in ascending
 * `withdrawalPriority` order (General -> Spending -> Goals -> Investment Reserve
 * -> Long-Term Savings -> Emergency Fund).
 * Protected pools are explicitly flagged as `requiresConfirmation: true`.
 */
function proposeWithdrawal(requestedPaise, poolViews) {
    const safeReq = Math.max(0, Math.trunc(requestedPaise));
    const sorted = [...poolViews]
        .filter((v) => v.pool.isActive && v.balancePaise > 0)
        .sort((a, b) => a.pool.withdrawalPriority - b.pool.withdrawalPriority);
    let remaining = safeReq;
    const slices = [];
    let requiresProtectedConfirmation = false;
    for (const view of sorted) {
        if (remaining <= 0)
            break;
        const usable = Math.max(0, Math.trunc(view.balancePaise) - Math.max(0, view.pool.minBalancePaise));
        if (usable <= 0)
            continue;
        const take = Math.min(remaining, usable);
        if (take <= 0)
            continue;
        if (view.pool.isProtected) {
            requiresProtectedConfirmation = true;
        }
        slices.push({
            pool: view.pool,
            availablePaise: view.balancePaise,
            withdrawPaise: take,
            requiresConfirmation: view.pool.isProtected,
            remainingAfterPaise: view.balancePaise - take,
        });
        remaining -= take;
    }
    return {
        requestedPaise: safeReq,
        coveredPaise: safeReq - remaining,
        uncoveredPaise: remaining,
        slices,
        requiresProtectedConfirmation,
    };
}
/**
 * Computes non-destructive rollover transfers at month close according to each pool's behavior.
 * - `accumulate` & `flexible`: balance remains in place.
 * - `reset_to_general`: leftover moves to `General Available`.
 * - `reset_to_pool`: leftover moves to `rolloverTargetPoolId`.
 */
function calculateRolloverInstructions(poolViews) {
    const general = poolViews.find((v) => v.pool.kind === 'general')?.pool;
    const instructions = [];
    for (const v of poolViews) {
        if (!v.pool.isActive || v.balancePaise <= 0)
            continue;
        if (v.pool.behavior === 'reset_to_general' && general && general.id !== v.pool.id) {
            instructions.push({
                fromPoolId: v.pool.id,
                toPoolId: general.id,
                amountPaise: v.balancePaise,
                description: `Month-end rollover from ${v.pool.name} to ${general.name}`,
            });
        }
        else if (v.pool.behavior === 'reset_to_pool' && v.pool.rolloverTargetPoolId) {
            const target = poolViews.find((x) => x.pool.id === v.pool.rolloverTargetPoolId)?.pool;
            if (target && target.id !== v.pool.id) {
                instructions.push({
                    fromPoolId: v.pool.id,
                    toPoolId: target.id,
                    amountPaise: v.balancePaise,
                    description: `Month-end rollover from ${v.pool.name} to ${target.name}`,
                });
            }
        }
    }
    return instructions;
}
/**
 * Summarizes Layer B pools into clean high-level totals without double-counting.
 */
function summarizePoolTotals(poolViews) {
    let totalAllocatedPaise = 0;
    let generalAvailablePaise = 0;
    let monthlySpendingPaise = 0;
    let investmentReservePaise = 0;
    let longTermSavingsPaise = 0;
    let emergencyFundPaise = 0;
    let goalsPoolPaise = 0;
    for (const v of poolViews) {
        if (!v.pool.isActive)
            continue;
        totalAllocatedPaise += v.balancePaise;
        switch (v.pool.kind) {
            case 'general':
                generalAvailablePaise += v.balancePaise;
                break;
            case 'spending':
                monthlySpendingPaise += v.balancePaise;
                break;
            case 'investment_reserve':
                investmentReservePaise += v.balancePaise;
                break;
            case 'savings':
                longTermSavingsPaise += v.balancePaise;
                break;
            case 'emergency':
                emergencyFundPaise += v.balancePaise;
                break;
            case 'goals':
                goalsPoolPaise += v.balancePaise;
                break;
            case 'custom':
                break;
        }
    }
    return {
        totalAllocatedPaise,
        generalAvailablePaise,
        monthlySpendingPaise,
        investmentReservePaise,
        longTermSavingsPaise,
        emergencyFundPaise,
        goalsPoolPaise,
    };
}
