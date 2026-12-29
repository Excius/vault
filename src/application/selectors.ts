import { computeBillsRecommendation } from '../domain/allocation';
import { buildBillInstanceViews, summarizeBills } from '../domain/bills';
import { SETTING_KEYS } from '../domain/constants';
import { addDays, getCurrentMonthKey, getTodayDate, monthEndDate, monthStartDate, shiftMonth } from '../domain/dates';
import { buildActivityFeed, computeLedgerSnapshot, computeMonthlyCashflow } from '../domain/ledger';
import {
  ActivityItem,
  BillInstanceView,
  BillsRecommendation,
  LedgerSnapshot,
  MonthKey,
  VaultStateData,
} from '../domain/types';

export function resolveBillsPoolId(state: VaultStateData): string | null {
  const configured = state.settings[SETTING_KEYS.DEFAULT_BILLS_POOL_ID];
  if (configured && state.pools.some((p) => p.id === configured && !p.isArchived)) {
    return configured;
  }
  const byName = state.pools.find((p) => !p.isArchived && p.name.toLowerCase().includes('bill'));
  return byName?.id ?? null;
}

export function selectHomeViewModel(
  state: VaultStateData,
  today = getTodayDate(),
  currentMonth = getCurrentMonthKey()
): {
  snapshot: LedgerSnapshot;
  monthCashflow: ReturnType<typeof computeMonthlyCashflow>;
  activePoolBalances: LedgerSnapshot['poolBalances'];
  upcomingBills: BillInstanceView[];
  overdueCount: number;
  recentActivity: ActivityItem[];
  isFreshStart: boolean;
  previousUnreviewedMonth: MonthKey | null;
} {
  const snapshot = computeLedgerSnapshot(state.pools, state.transactions, state.transfers);
  const monthCashflow = computeMonthlyCashflow(state.transactions, state.transfers, currentMonth);
  const activePoolBalances = snapshot.poolBalances.filter((pb) => !pb.pool.isArchived);

  const billViews = buildBillInstanceViews(state.billDefinitions, state.billInstances, state.transactions, today);
  const upcomingBills = billViews
    .filter((v) => v.displayStatus === 'overdue' || v.displayStatus === 'upcoming')
    .slice(0, 3);
  const overdueCount = billViews.filter((v) => v.displayStatus === 'overdue').length;

  const recentActivity = buildActivityFeed(state.transactions, state.transfers).slice(0, 5);
  const isFreshStart =
    snapshot.totalBalancePaise === 0 &&
    state.transactions.filter((t) => !t.isDeleted).length === 0;

  // Prompt month-end review only if previous month has activity and hasn't been completed/skipped
  const prevMonth = shiftMonth(currentMonth, -1);
  const hasPrevReview = state.monthReviews.some((r) => r.monthKey === prevMonth);
  const prevHadActivity =
    state.transactions.some((t) => !t.isDeleted && t.occurredDate.startsWith(prevMonth)) ||
    state.transfers.some((tr) => tr.monthKey === prevMonth);
  const previousUnreviewedMonth = !hasPrevReview && prevHadActivity ? prevMonth : null;

  return {
    snapshot,
    monthCashflow,
    activePoolBalances,
    upcomingBills,
    overdueCount,
    recentActivity,
    isFreshStart,
    previousUnreviewedMonth,
  };
}

export function selectBillsViewModel(state: VaultStateData, today = getTodayDate()) {
  const views = buildBillInstanceViews(state.billDefinitions, state.billInstances, state.transactions, today);
  const summary = summarizeBills(views);
  const billsPoolId = resolveBillsPoolId(state);
  const snapshot = computeLedgerSnapshot(state.pools, state.transactions, state.transfers);
  const billsPoolBalancePaise = billsPoolId
    ? snapshot.poolBalances.find((pb) => pb.pool.id === billsPoolId)?.availableBalancePaise ?? 0
    : 0;

  return {
    upcoming: views.filter((v) => v.displayStatus === 'upcoming'),
    overdue: views.filter((v) => v.displayStatus === 'overdue'),
    paid: views.filter((v) => v.displayStatus === 'paid').reverse(),
    skipped: views.filter((v) => v.displayStatus === 'skipped'),
    all: views,
    summary,
    billsPoolId,
    billsPoolBalancePaise,
  };
}

export function selectBillsRecommendation(
  state: VaultStateData,
  windowMode: 'this_week' | 'this_month' | 'next_30_days',
  today = getTodayDate()
): BillsRecommendation {
  const snapshot = computeLedgerSnapshot(state.pools, state.transactions, state.transfers);
  const billsPoolId = resolveBillsPoolId(state);
  const currentMonth = today.slice(0, 7);
  const windowStart = windowMode === 'this_month' ? monthStartDate(currentMonth) : today;
  const windowEnd =
    windowMode === 'this_week'
      ? addDays(today, 7)
      : windowMode === 'this_month'
        ? monthEndDate(currentMonth)
        : addDays(today, 30);

  return computeBillsRecommendation({
    definitions: state.billDefinitions,
    instances: state.billInstances,
    poolBalances: snapshot.poolBalances,
    billsPoolId,
    windowStart,
    windowEnd,
    includeOverdue: true,
  });
}
