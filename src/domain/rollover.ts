import { monthEndDate, monthStartDate } from './dates';
import { transactionSignedImpact } from './ledger';
import {
  MonthKey,
  Paise,
  Pool,
  PoolMonthSummary,
  PoolTransfer,
  RolloverProposedActionKind,
  Transaction,
} from './types';

export function buildRolloverActionKey(monthKey: MonthKey, poolId: string): string {
  return `rollover:${monthKey}:${poolId}`;
}

/**
 * Computes each pool's full month reconciliation and its *proposed* rollover action.
 * Never mutates balances; proposals are strictly separate from completed actions.
 */
export function computeMonthReviewSummaries(params: {
  monthKey: MonthKey;
  pools: Pool[];
  transactions: Transaction[];
  transfers: PoolTransfer[];
}): PoolMonthSummary[] {
  const { monthKey, pools, transactions, transfers } = params;
  const start = monthStartDate(monthKey);
  const end = monthEndDate(monthKey);

  const completedKeys = new Set(
    transfers.filter((t) => t.rolloverActionKey !== null).map((t) => t.rolloverActionKey!)
  );

  const sortedPools = [...pools]
    .filter((p) => !p.isArchived)
    .sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name));

  return sortedPools.map((pool) => {
    let openingBalancePaise: Paise = 0;
    let allocatedInPaise: Paise = 0;
    let transfersInPaise: Paise = 0;
    let transfersOutPaise: Paise = 0;
    let refundsPaise: Paise = 0;
    let expensesPaise: Paise = 0;
    let correctionsPaise: Paise = 0;

    for (const tx of transactions) {
      if (tx.isDeleted || tx.poolId !== pool.id) continue;
      if (tx.occurredDate < start) {
        openingBalancePaise += transactionSignedImpact(tx);
      } else if (tx.occurredDate <= end) {
        if (tx.type === 'expense') expensesPaise += tx.amountPaise;
        else if (tx.type === 'refund') refundsPaise += tx.amountPaise;
        else if (tx.type === 'correction') correctionsPaise += tx.amountPaise;
        else openingBalancePaise += transactionSignedImpact(tx);
      }
    }

    for (const tr of transfers) {
      const isBefore = tr.monthKey < monthKey;
      const isInMonth = tr.monthKey === monthKey;
      if (!isBefore && !isInMonth) continue;

      // Rollover transfers executed *for* this month are completed actions, not part of pre-rollover closing
      const isThisMonthRollover = tr.rolloverActionKey === buildRolloverActionKey(monthKey, pool.id);
      if (isThisMonthRollover) continue;

      if (tr.toPoolId === pool.id) {
        if (isBefore) {
          openingBalancePaise += tr.amountPaise;
        } else if (tr.kind === 'allocation') {
          allocatedInPaise += tr.amountPaise;
        } else {
          transfersInPaise += tr.amountPaise;
        }
      }
      if (tr.fromPoolId === pool.id) {
        if (isBefore) {
          openingBalancePaise -= tr.amountPaise;
        } else {
          transfersOutPaise += tr.amountPaise;
        }
      }
    }

    const closingBalancePaise =
      openingBalancePaise +
      allocatedInPaise +
      transfersInPaise -
      transfersOutPaise +
      refundsPaise -
      expensesPaise +
      correctionsPaise;

    let proposedAction: RolloverProposedActionKind = 'keep';
    let proposedAmountPaise: Paise = 0;
    let proposedNote = 'Balance rolls over intact into next month.';

    if (closingBalancePaise > 0) {
      if (pool.rolloverPolicy === 'maintain_target' && pool.targetBalancePaise !== null) {
        const excess = Math.max(0, closingBalancePaise - pool.targetBalancePaise);
        if (excess > 0) {
          proposedAction = 'move_excess_to_unallocated';
          proposedAmountPaise = excess;
          proposedNote = `Move excess above target back to unallocated.`;
        } else {
          proposedAction = 'keep';
          proposedNote = 'At or below target — keep full balance.';
        }
      } else if (pool.rolloverPolicy === 'return_remainder') {
        proposedAction = 'return_all_to_unallocated';
        proposedAmountPaise = closingBalancePaise;
        proposedNote = 'Offer to return remaining balance to unallocated.';
      } else if (pool.rolloverPolicy === 'custom') {
        proposedAction = 'custom_decide';
        proposedAmountPaise = closingBalancePaise;
        proposedNote = 'Choose to keep, return to unallocated, or transfer.';
      }
    }

    const actionKey = buildRolloverActionKey(monthKey, pool.id);

    return {
      pool,
      openingBalancePaise,
      allocatedInPaise,
      transfersInPaise,
      transfersOutPaise,
      refundsPaise,
      expensesPaise,
      correctionsPaise,
      closingBalancePaise,
      proposedAction,
      proposedAmountPaise,
      proposedNote,
      actionKey,
      isCompleted: completedKeys.has(actionKey),
    };
  });
}
