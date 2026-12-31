import { advanceRecurrenceDate, diffDays, getTodayDate, parseISODate } from './dates';
import {
  BillDefinition,
  BillDisplayStatus,
  BillInstance,
  BillInstanceView,
  ISODate,
  Transaction,
} from './types';

/**
 * Computes which due dates should exist for a bill definition up to `horizonDate`.
 * Never marks anything paid and never creates transactions.
 */
export function generateDueDatesForBill(
  def: BillDefinition,
  horizonDate: ISODate,
  existingDueDates: Set<ISODate>
): ISODate[] {
  if (!def.isActive) return [];

  const anchorDay = def.dueDay ?? parseISODate(def.startDate).day;
  const effectiveEnd = def.endDate && def.endDate < horizonDate ? def.endDate : horizonDate;
  const missing: ISODate[] = [];

  let cursor: ISODate | null = def.startDate;
  let guard = 0;

  while (cursor && cursor <= effectiveEnd && guard < 200) {
    if (!existingDueDates.has(cursor)) {
      missing.push(cursor);
    }
    cursor = advanceRecurrenceDate(cursor, def.recurrence, anchorDay);
    guard += 1;
  }

  return missing;
}

export function deriveBillDisplayStatus(
  instance: BillInstance,
  today: ISODate = getTodayDate()
): BillDisplayStatus {
  if (instance.status === 'paid') return 'paid';
  if (instance.status === 'skipped') return 'skipped';
  return instance.dueDate < today ? 'overdue' : 'upcoming';
}

export function buildBillInstanceViews(
  definitions: BillDefinition[],
  instances: BillInstance[],
  transactions: Transaction[],
  today: ISODate = getTodayDate()
): BillInstanceView[] {
  const defMap = new Map(definitions.map((d) => [d.id, d]));
  const txMap = new Map(transactions.filter((t) => !t.isDeleted).map((t) => [t.id, t]));

  const views: BillInstanceView[] = [];
  for (const instance of instances) {
    const definition = defMap.get(instance.billDefinitionId);
    if (!definition) continue;
    const displayStatus = deriveBillDisplayStatus(instance, today);
    const linkedTransaction = instance.linkedTransactionId
      ? txMap.get(instance.linkedTransactionId) ?? null
      : null;

    views.push({
      instance,
      definition,
      displayStatus,
      daysUntilDue: diffDays(today, instance.dueDate),
      linkedTransaction,
    });
  }

  return views.sort((a, b) => a.instance.dueDate.localeCompare(b.instance.dueDate));
}

export function summarizeBills(views: BillInstanceView[]): {
  upcomingCount: number;
  upcomingTotalPaise: number;
  overdueCount: number;
  overdueTotalPaise: number;
  paidCount: number;
  paidTotalPaise: number;
} {
  let upcomingCount = 0;
  let upcomingTotalPaise = 0;
  let overdueCount = 0;
  let overdueTotalPaise = 0;
  let paidCount = 0;
  let paidTotalPaise = 0;

  for (const v of views) {
    if (v.displayStatus === 'upcoming') {
      upcomingCount += 1;
      upcomingTotalPaise += v.instance.expectedAmountPaise;
    } else if (v.displayStatus === 'overdue') {
      overdueCount += 1;
      overdueTotalPaise += v.instance.expectedAmountPaise;
    } else if (v.displayStatus === 'paid') {
      paidCount += 1;
      paidTotalPaise += v.linkedTransaction?.amountPaise ?? v.instance.expectedAmountPaise;
    }
  }

  return {
    upcomingCount,
    upcomingTotalPaise,
    overdueCount,
    overdueTotalPaise,
    paidCount,
    paidTotalPaise,
  };
}
