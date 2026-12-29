import { BillRecurrence, ISODate, MonthKey } from './types';

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function getTodayDate(now: Date = new Date()): ISODate {
  return `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())}`;
}

export function getCurrentTimeHHMM(now: Date = new Date()): string {
  return `${pad2(now.getHours())}:${pad2(now.getMinutes())}`;
}

export function getCurrentMonthKey(now: Date = new Date()): MonthKey {
  return `${now.getFullYear()}-${pad2(now.getMonth() + 1)}`;
}

export function dateToMonthKey(date: ISODate): MonthKey {
  return date.slice(0, 7);
}

export function parseISODate(date: ISODate): { year: number; month: number; day: number } {
  const [y, m, d] = date.split('-').map((n) => Number.parseInt(n, 10));
  return { year: y, month: m, day: d };
}

export function daysInMonth(year: number, month1To12: number): number {
  return new Date(Date.UTC(year, month1To12, 0)).getUTCDate();
}

export function formatISODate(year: number, month1To12: number, day: number): ISODate {
  const clampedDay = Math.max(1, Math.min(daysInMonth(year, month1To12), day));
  return `${year}-${pad2(month1To12)}-${pad2(clampedDay)}`;
}

export function monthStartDate(month: MonthKey): ISODate {
  return `${month}-01`;
}

export function monthEndDate(month: MonthKey): ISODate {
  const [y, m] = month.split('-').map((n) => Number.parseInt(n, 10));
  return `${month}-${pad2(daysInMonth(y, m))}`;
}

export function shiftMonth(month: MonthKey, delta: number): MonthKey {
  const [y, m] = month.split('-').map((n) => Number.parseInt(n, 10));
  const total = y * 12 + (m - 1) + delta;
  const nextYear = Math.floor(total / 12);
  const nextMonth = (total % 12 + 12) % 12 + 1;
  return `${nextYear}-${pad2(nextMonth)}`;
}

export function getRecentMonths(endMonth: MonthKey, count: number): MonthKey[] {
  const out: MonthKey[] = [];
  for (let i = count - 1; i >= 0; i--) {
    out.push(shiftMonth(endMonth, -i));
  }
  return out;
}

export function addDays(date: ISODate, days: number): ISODate {
  const { year, month, day } = parseISODate(date);
  const dt = new Date(Date.UTC(year, month - 1, day + days));
  return `${dt.getUTCFullYear()}-${pad2(dt.getUTCMonth() + 1)}-${pad2(dt.getUTCDate())}`;
}

export function diffDays(fromDate: ISODate, toDate: ISODate): number {
  const a = parseISODate(fromDate);
  const b = parseISODate(toDate);
  const msA = Date.UTC(a.year, a.month - 1, a.day);
  const msB = Date.UTC(b.year, b.month - 1, b.day);
  return Math.round((msB - msA) / 86_400_000);
}

/**
 * Advances a date by one recurrence step while clamping month-end days
 * (e.g., Jan 31 -> Feb 28/29 -> Mar 31 when `anchorDay = 31`).
 */
export function advanceRecurrenceDate(
  current: ISODate,
  recurrence: BillRecurrence,
  anchorDay: number | null
): ISODate | null {
  const { year, month, day } = parseISODate(current);
  const targetDay = anchorDay ?? day;

  switch (recurrence) {
    case 'one_time':
      return null;
    case 'weekly':
      return addDays(current, 7);
    case 'monthly': {
      const next = shiftMonth(`${year}-${pad2(month)}`, 1);
      const [ny, nm] = next.split('-').map((n) => Number.parseInt(n, 10));
      return formatISODate(ny, nm, targetDay);
    }
    case 'quarterly': {
      const next = shiftMonth(`${year}-${pad2(month)}`, 3);
      const [ny, nm] = next.split('-').map((n) => Number.parseInt(n, 10));
      return formatISODate(ny, nm, targetDay);
    }
    case 'yearly':
      return formatISODate(year + 1, month, targetDay);
  }
}

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

const MONTH_SHORT = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];

export function formatMonthLabel(month: MonthKey, style: 'long' | 'short' = 'long'): string {
  const [y, m] = month.split('-').map((n) => Number.parseInt(n, 10));
  const names = style === 'long' ? MONTH_NAMES : MONTH_SHORT;
  return `${names[(m - 1) % 12]} ${y}`;
}

export function formatShortDate(date: ISODate, today: ISODate = getTodayDate()): string {
  if (date === today) return 'Today';
  if (date === addDays(today, -1)) return 'Yesterday';
  if (date === addDays(today, 1)) return 'Tomorrow';
  const { year, month, day } = parseISODate(date);
  const todayYear = parseISODate(today).year;
  const label = `${day} ${MONTH_SHORT[(month - 1) % 12]}`;
  return year === todayYear ? label : `${label} ${year}`;
}

export function formatMonthShort(month: MonthKey): string {
  const m = Number.parseInt(month.slice(5, 7), 10);
  return MONTH_SHORT[(m - 1) % 12];
}
