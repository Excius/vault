"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.isLeapYear = isLeapYear;
exports.getDaysInMonth = getDaysInMonth;
exports.toMonthKey = toMonthKey;
exports.toISODate = toISODate;
exports.shiftMonth = shiftMonth;
exports.compareMonths = compareMonths;
exports.isMonthInRange = isMonthInRange;
exports.getMonthBounds = getMonthBounds;
exports.formatMonthLabel = formatMonthLabel;
exports.formatShortDate = formatShortDate;
exports.getMonthProgress = getMonthProgress;
exports.getMonthsBetween = getMonthsBetween;
function isLeapYear(year) {
    return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}
function getDaysInMonth(month) {
    const [yStr, mStr] = month.split('-');
    const year = Number.parseInt(yStr, 10);
    const m = Number.parseInt(mStr, 10);
    if (m === 2)
        return isLeapYear(year) ? 29 : 28;
    if (m === 4 || m === 6 || m === 9 || m === 11)
        return 30;
    return 31;
}
function toMonthKey(date = new Date()) {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    return `${y}-${m}`;
}
function toISODate(date = new Date()) {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
}
function shiftMonth(month, delta) {
    const [yStr, mStr] = month.split('-');
    const year = Number.parseInt(yStr, 10);
    const m = Number.parseInt(mStr, 10) - 1;
    const target = new Date(year, m + delta, 1);
    return toMonthKey(target);
}
function compareMonths(a, b) {
    if (a === b)
        return 0;
    return a < b ? -1 : 1;
}
function isMonthInRange(month, start, end) {
    if (compareMonths(month, start) < 0)
        return false;
    if (end !== null && compareMonths(month, end) > 0)
        return false;
    return true;
}
function getMonthBounds(month) {
    const days = getDaysInMonth(month);
    return {
        startIso: `${month}-01T00:00:00.000Z`,
        endIso: `${month}-${String(days).padStart(2, '0')}T23:59:59.999Z`,
    };
}
function formatMonthLabel(month, short = false) {
    const [yStr, mStr] = month.split('-');
    const year = Number.parseInt(yStr, 10);
    const m = Number.parseInt(mStr, 10) - 1;
    const date = new Date(year, m, 1);
    return date.toLocaleDateString('en-IN', {
        month: short ? 'short' : 'long',
        year: 'numeric',
    });
}
function formatShortDate(isoDateTime) {
    const d = new Date(isoDateTime);
    if (Number.isNaN(d.getTime()))
        return isoDateTime.slice(0, 10);
    return d.toLocaleDateString('en-IN', {
        day: 'numeric',
        month: 'short',
    });
}
function getMonthProgress(month, referenceDate = new Date()) {
    const daysInMonth = getDaysInMonth(month);
    const currentMonth = toMonthKey(referenceDate);
    if (month < currentMonth) {
        return { daysInMonth, daysElapsed: daysInMonth, daysRemaining: 0 };
    }
    if (month > currentMonth) {
        return { daysInMonth, daysElapsed: 0, daysRemaining: daysInMonth };
    }
    const day = Math.min(referenceDate.getDate(), daysInMonth);
    return {
        daysInMonth,
        daysElapsed: Math.max(1, day),
        daysRemaining: Math.max(0, daysInMonth - day),
    };
}
function getMonthsBetween(startMonth, targetDate) {
    const [sy, sm] = startMonth.split('-').map((n) => Number.parseInt(n, 10));
    const [ty, tm] = targetDate.slice(0, 7).split('-').map((n) => Number.parseInt(n, 10));
    const diff = (ty - sy) * 12 + (tm - sm);
    return Math.max(0, diff);
}
