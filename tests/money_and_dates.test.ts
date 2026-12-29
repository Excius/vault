import assert from 'node:assert/strict';
import test from 'node:test';
import {
  advanceRecurrenceDate,
  diffDays,
  formatISODate,
  shiftMonth,
} from '../src/domain/dates';
import {
  basisPointsToInputString,
  computePercentagePaise,
  formatBasisPoints,
  formatPaise,
  parseInrToPaise,
  parsePercentToBasisPoints,
} from '../src/domain/money';

test('parseInrToPaise converts integer and decimal rupee strings accurately', () => {
  assert.equal(parseInrToPaise('0'), 0);
  assert.equal(parseInrToPaise('100'), 10000);
  assert.equal(parseInrToPaise('₹1,26,000'), 12600000);
  assert.equal(parseInrToPaise('1234.5'), 123450);
  assert.equal(parseInrToPaise('1234.56'), 123456);
  assert.equal(parseInrToPaise('0.05'), 5);
  assert.equal(parseInrToPaise('-250.25'), -25025);
  assert.equal(parseInrToPaise('12.345'), null);
  assert.equal(parseInrToPaise('abc'), null);
  assert.equal(parseInrToPaise(''), null);
});

test('formatPaise applies Indian numbering conventions and typographic minus', () => {
  assert.equal(formatPaise(0), '₹0');
  assert.equal(formatPaise(99900), '₹999');
  assert.equal(formatPaise(100000), '₹1,000');
  assert.equal(formatPaise(12600000), '₹1,26,000');
  assert.equal(formatPaise(12600050), '₹1,26,000.50');
  assert.equal(formatPaise(12600000, { alwaysDecimals: true }), '₹1,26,000.00');
  assert.equal(formatPaise(12345678900), '₹12,34,56,789');
  assert.equal(formatPaise(-50000), '−₹500');
  assert.equal(formatPaise(50000, { showSign: true }), '+₹500');
  assert.equal(formatPaise(15000000, { compact: true }), '₹1.5L');
  assert.equal(formatPaise(2500000000, { compact: true }), '₹2.5Cr');
});

test('percentage basis points math stays integer-exact without float drift', () => {
  assert.equal(parsePercentToBasisPoints('40'), 4000);
  assert.equal(parsePercentToBasisPoints('21.33'), 2133);
  assert.equal(parsePercentToBasisPoints('10.67%'), 1067);
  assert.equal(parsePercentToBasisPoints('100.01'), null);
  assert.equal(formatBasisPoints(2133), '21.33%');
  assert.equal(formatBasisPoints(4000), '40%');
  assert.equal(basisPointsToInputString(2130), '21.3');

  // 100 paise * 33.33% = 33 paise (fractional 0.33 paise stays unallocated)
  assert.equal(computePercentagePaise(100, 3333), 33);
  // 75,000.00 * 21.33% = 15,997.50 -> 1599750 paise
  assert.equal(computePercentagePaise(7500000, 2133), 1599750);
  // Very large amount (₹10 Crore) remains exact via BigInt
  assert.equal(computePercentagePaise(10_00_00_000_00, 2500), 2_50_00_000_00);
});

test('dates handle month-end clamping and leap years safely', () => {
  assert.equal(shiftMonth('2026-01', -1), '2025-12');
  assert.equal(shiftMonth('2026-12', 1), '2027-01');
  assert.equal(formatISODate(2024, 2, 31), '2024-02-29'); // leap year
  assert.equal(formatISODate(2026, 2, 31), '2026-02-28');
  assert.equal(advanceRecurrenceDate('2026-01-31', 'monthly', 31), '2026-02-28');
  assert.equal(advanceRecurrenceDate('2026-02-28', 'monthly', 31), '2026-03-31');
  assert.equal(advanceRecurrenceDate('2026-01-15', 'quarterly', 15), '2026-04-15');
  assert.equal(advanceRecurrenceDate('2024-02-29', 'yearly', 29), '2025-02-28');
  assert.equal(advanceRecurrenceDate('2026-05-01', 'one_time', 1), null);
  assert.equal(diffDays('2026-12-01', '2026-12-10'), 9);
});
