import { getTodayDate } from './dates';
import {
  ActivityItem,
  LedgerSnapshot,
  MonthKey,
  Paise,
  Pool,
  PoolBalance,
  PoolTransfer,
  Transaction,
} from './types';

/**
 * Signed balance impact of a single transaction on:
 * - totalBalance (wallet cash position)
 * - poolBalance (if poolId != null) OR unallocatedBalance (if poolId == null)
 */
export function transactionSignedImpact(tx: Transaction): Paise {
  if (tx.isDeleted) return 0;
  switch (tx.type) {
    case 'opening_balance':
    case 'income':
    case 'refund':
      return tx.amountPaise;
    case 'expense':
      return -tx.amountPaise;
    case 'correction':
      return tx.amountPaise; // already signed
  }
}

/**
 * Derives the exact canonical financial position strictly from committed
 * transactions and pool transfers. Zero cached counters, zero drift.
 *
 * Canonical invariant:
 *   totalBalancePaise === unallocatedBalancePaise + sum(pool.availableBalancePaise)
 */
export function computeLedgerSnapshot(
  pools: Pool[],
  transactions: Transaction[],
  transfers: PoolTransfer[]
): LedgerSnapshot {
  const poolTotals = new Map<string, Paise>();
  for (const p of pools) {
    poolTotals.set(p.id, 0);
  }

  let totalBalancePaise = 0;
  let unallocatedBalancePaise = 0;

  for (const tx of transactions) {
    if (tx.isDeleted) continue;
    const delta = transactionSignedImpact(tx);
    totalBalancePaise += delta;

    if (tx.poolId === null) {
      unallocatedBalancePaise += delta;
    } else {
      poolTotals.set(tx.poolId, (poolTotals.get(tx.poolId) ?? 0) + delta);
    }
  }

  for (const tr of transfers) {
    const amt = tr.amountPaise;
    // Subtract from source
    if (tr.fromPoolId === null) {
      unallocatedBalancePaise -= amt;
    } else {
      poolTotals.set(tr.fromPoolId, (poolTotals.get(tr.fromPoolId) ?? 0) - amt);
    }
    // Add to destination
    if (tr.toPoolId === null) {
      unallocatedBalancePaise += amt;
    } else {
      poolTotals.set(tr.toPoolId, (poolTotals.get(tr.toPoolId) ?? 0) + amt);
    }
  }

  const orderedPools = [...pools].sort(
    (a, b) => Number(a.isArchived) - Number(b.isArchived) || a.sortOrder - b.sortOrder || a.name.localeCompare(b.name)
  );

  const poolBalances: PoolBalance[] = orderedPools.map((pool) => ({
    pool,
    availableBalancePaise: poolTotals.get(pool.id) ?? 0,
  }));

  // Include every pool balance (including any archived pool holding funds)
  const totalAllocatedPaise = poolBalances.reduce((sum, pb) => sum + pb.availableBalancePaise, 0);
  const invariantHolds = totalBalancePaise === unallocatedBalancePaise + totalAllocatedPaise;

  return {
    totalBalancePaise,
    unallocatedBalancePaise,
    totalAllocatedPaise,
    poolBalances,
    invariantHolds,
  };
}

export function getPoolBalancePaise(snapshot: LedgerSnapshot, poolId: string): Paise {
  return snapshot.poolBalances.find((pb) => pb.pool.id === poolId)?.availableBalancePaise ?? 0;
}

export interface MonthlyCashflow {
  month: MonthKey;
  incomePaise: Paise;
  grossExpensePaise: Paise;
  refundsPaise: Paise;
  netExpensePaise: Paise;
  openingBalancePaise: Paise;
  correctionsNetPaise: Paise;
  allocatedPaise: Paise;
}

/**
 * Computes monthly cashflow totals.
 * Allocations & transfers NEVER count as income or spending.
 */
export function computeMonthlyCashflow(
  transactions: Transaction[],
  transfers: PoolTransfer[],
  month: MonthKey
): MonthlyCashflow {
  let incomePaise = 0;
  let grossExpensePaise = 0;
  let refundsPaise = 0;
  let openingBalancePaise = 0;
  let correctionsNetPaise = 0;

  for (const tx of transactions) {
    if (tx.isDeleted || !tx.occurredDate.startsWith(month)) continue;
    switch (tx.type) {
      case 'income':
        incomePaise += tx.amountPaise;
        break;
      case 'expense':
        grossExpensePaise += tx.amountPaise;
        break;
      case 'refund':
        refundsPaise += tx.amountPaise;
        break;
      case 'opening_balance':
        openingBalancePaise += tx.amountPaise;
        break;
      case 'correction':
        correctionsNetPaise += tx.amountPaise;
        break;
    }
  }

  let allocatedPaise = 0;
  for (const tr of transfers) {
    if (tr.kind === 'allocation' && tr.monthKey === month) {
      allocatedPaise += tr.amountPaise;
    }
  }

  return {
    month,
    incomePaise,
    grossExpensePaise,
    refundsPaise,
    netExpensePaise: Math.max(0, grossExpensePaise - refundsPaise),
    openingBalancePaise,
    correctionsNetPaise,
    allocatedPaise,
  };
}

/**
 * Builds a single deterministically ordered chronological feed combining
 * real transactions and pool transfers/allocations.
 */
export function buildActivityFeed(
  transactions: Transaction[],
  transfers: PoolTransfer[],
  options: { poolId?: string; includeDeleted?: boolean } = {}
): ActivityItem[] {
  const { poolId, includeDeleted = false } = options;
  const items: ActivityItem[] = [];

  for (const tx of transactions) {
    if (!includeDeleted && tx.isDeleted) continue;
    if (poolId && tx.poolId !== poolId) continue;
    const timePart = tx.occurredTime ?? '12:00';
    items.push({
      kind: 'transaction',
      id: `tx:${tx.id}`,
      sortKey: `${tx.occurredDate}T${timePart}:${tx.createdAt}`,
      date: tx.occurredDate,
      transaction: tx,
    });
  }

  for (const tr of transfers) {
    if (poolId && tr.fromPoolId !== poolId && tr.toPoolId !== poolId) continue;
    const parsed = new Date(tr.occurredAt);
    const hasValidDate = !Number.isNaN(parsed.getTime());
    const date = hasValidDate ? getTodayDate(parsed) : tr.occurredAt.slice(0, 10);
    const timePart = hasValidDate
      ? `${String(parsed.getHours()).padStart(2, '0')}:${String(parsed.getMinutes()).padStart(2, '0')}`
      : tr.occurredAt.slice(11, 16) || '12:00';
    items.push({
      kind: 'transfer',
      id: `tr:${tr.id}`,
      sortKey: `${date}T${timePart}:${tr.createdAt}`,
      date,
      transfer: tr,
    });
  }

  items.sort((a, b) => (a.sortKey < b.sortKey ? 1 : a.sortKey > b.sortKey ? -1 : a.id.localeCompare(b.id)));
  return items;
}

export function getRecentPayees(transactions: Transaction[], limit = 8): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  const sorted = [...transactions]
    .filter((t) => !t.isDeleted && t.payee && t.payee.trim().length > 0)
    .sort((a, b) => (a.occurredDate < b.occurredDate ? 1 : a.createdAt < b.createdAt ? 1 : -1));

  for (const t of sorted) {
    const clean = t.payee!.trim();
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(clean);
    if (out.length >= limit) break;
  }
  return out;
}
