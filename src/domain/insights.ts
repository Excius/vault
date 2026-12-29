import { getRecentMonths, monthEndDate } from './dates';
import { computeMonthlyCashflow, transactionSignedImpact } from './ledger';
import {
  BillDefinition,
  Category,
  MonthKey,
  Paise,
  Pool,
  PoolTransfer,
  Transaction,
} from './types';

export interface MonthlyComparisonPoint {
  month: MonthKey;
  incomePaise: Paise;
  expensePaise: Paise;
  allocatedPaise: Paise;
}

export function computeMonthlyComparisonSeries(
  transactions: Transaction[],
  transfers: PoolTransfer[],
  endMonth: MonthKey,
  count = 6
): MonthlyComparisonPoint[] {
  const months = getRecentMonths(endMonth, count);
  return months.map((month) => {
    const cf = computeMonthlyCashflow(transactions, transfers, month);
    return {
      month,
      incomePaise: cf.incomePaise,
      expensePaise: cf.netExpensePaise,
      allocatedPaise: cf.allocatedPaise,
    };
  });
}

export interface BreakdownItem {
  id: string;
  label: string;
  color: string;
  icon: string;
  amountPaise: Paise;
  sharePercent: number;
}

export function computeSpendingByPool(
  transactions: Transaction[],
  pools: Pool[],
  month: MonthKey
): BreakdownItem[] {
  const poolMap = new Map(pools.map((p) => [p.id, p]));
  const totals = new Map<string, Paise>();

  for (const tx of transactions) {
    if (tx.isDeleted || tx.type !== 'expense' || !tx.occurredDate.startsWith(month) || !tx.poolId) {
      continue;
    }
    totals.set(tx.poolId, (totals.get(tx.poolId) ?? 0) + tx.amountPaise);
  }

  const grandTotal = Array.from(totals.values()).reduce((s, v) => s + v, 0);
  return Array.from(totals.entries())
    .map(([id, amountPaise]) => {
      const pool = poolMap.get(id);
      return {
        id,
        label: pool?.name ?? 'Archived Pool',
        color: pool?.color ?? '#475569',
        icon: pool?.icon ?? 'wallet-outline',
        amountPaise,
        sharePercent: grandTotal > 0 ? Math.round((amountPaise * 100) / grandTotal) : 0,
      };
    })
    .sort((a, b) => b.amountPaise - a.amountPaise);
}

export function computeSpendingByCategory(
  transactions: Transaction[],
  categories: Category[],
  month: MonthKey
): BreakdownItem[] {
  const catMap = new Map(categories.map((c) => [c.id, c]));
  const totals = new Map<string, Paise>();

  for (const tx of transactions) {
    if (tx.isDeleted || tx.type !== 'expense' || !tx.occurredDate.startsWith(month)) continue;
    const key = tx.categoryId ?? 'uncategorized';
    totals.set(key, (totals.get(key) ?? 0) + tx.amountPaise);
  }

  const grandTotal = Array.from(totals.values()).reduce((s, v) => s + v, 0);
  return Array.from(totals.entries())
    .map(([id, amountPaise]) => {
      const cat = catMap.get(id);
      return {
        id,
        label: cat?.name ?? 'Uncategorized',
        color: cat?.color ?? '#475569',
        icon: cat?.icon ?? 'ellipsis-horizontal-circle-outline',
        amountPaise,
        sharePercent: grandTotal > 0 ? Math.round((amountPaise * 100) / grandTotal) : 0,
      };
    })
    .sort((a, b) => b.amountPaise - a.amountPaise);
}

export interface PoolBalancePoint {
  month: MonthKey;
  balancePaise: Paise;
}

export function computePoolBalanceHistory(
  poolId: string,
  transactions: Transaction[],
  transfers: PoolTransfer[],
  endMonth: MonthKey,
  count = 6
): PoolBalancePoint[] {
  const months = getRecentMonths(endMonth, count);

  return months.map((month) => {
    const cutoff = monthEndDate(month);
    let balancePaise = 0;

    for (const tx of transactions) {
      if (tx.isDeleted || tx.poolId !== poolId || tx.occurredDate > cutoff) continue;
      balancePaise += transactionSignedImpact(tx);
    }

    for (const tr of transfers) {
      if (tr.monthKey > month) continue;
      if (tr.toPoolId === poolId) balancePaise += tr.amountPaise;
      if (tr.fromPoolId === poolId) balancePaise -= tr.amountPaise;
    }

    return { month, balancePaise };
  });
}

export function estimateMonthlyRecurringBillsPaise(definitions: BillDefinition[]): Paise {
  let monthly = 0;
  for (const def of definitions) {
    if (!def.isActive) continue;
    switch (def.recurrence) {
      case 'weekly':
        monthly += Math.round((def.expectedAmountPaise * 52) / 12);
        break;
      case 'monthly':
        monthly += def.expectedAmountPaise;
        break;
      case 'quarterly':
        monthly += Math.round(def.expectedAmountPaise / 3);
        break;
      case 'yearly':
        monthly += Math.round(def.expectedAmountPaise / 12);
        break;
      case 'one_time':
        break;
    }
  }
  return monthly;
}
