import { BASIS_POINTS_FULL, CURRENCY_SYMBOL, PAISE_PER_RUPEE } from './constants';
import { BasisPoints, Paise } from './types';

/**
 * Safely parses a user-entered INR string (e.g. "1234.50", "₹75,000", "250")
 * into exact integer paise without floating-point arithmetic.
 */
export function parseInrToPaise(input: string): Paise | null {
  const cleaned = input.replace(/[₹,\s]/g, '');
  if (!cleaned) return null;

  const match = /^(-?)(\d+)(?:\.(\d{0,2}))?$/.exec(cleaned);
  if (!match) return null;

  const sign = match[1] === '-' ? -1 : 1;
  const rupees = Number.parseInt(match[2], 10);
  const paiseDigits = (match[3] ?? '').padEnd(2, '0');
  const paise = Number.parseInt(paiseDigits || '0', 10);

  if (!Number.isSafeInteger(rupees) || !Number.isSafeInteger(paise)) {
    return null;
  }

  const total = sign * (rupees * PAISE_PER_RUPEE + paise);
  if (!Number.isSafeInteger(total)) return null;
  return total === 0 ? 0 : total;
}

/**
 * Parses a percentage string like "21.33" into integer basis points (2133).
 * Clamps rejection outside [0, 100].
 */
export function parsePercentToBasisPoints(input: string): BasisPoints | null {
  const cleaned = input.replace(/[%\s]/g, '');
  if (!cleaned) return null;

  const match = /^(\d{1,3})(?:\.(\d{0,2}))?$/.exec(cleaned);
  if (!match) return null;

  const whole = Number.parseInt(match[1], 10);
  const frac = Number.parseInt((match[2] ?? '').padEnd(2, '0') || '0', 10);
  const bps = whole * 100 + frac;
  if (bps < 0 || bps > BASIS_POINTS_FULL) return null;
  return bps;
}

export function formatBasisPoints(bps: BasisPoints): string {
  const safe = Math.max(0, Math.min(BASIS_POINTS_FULL, Math.trunc(bps)));
  const whole = Math.floor(safe / 100);
  const frac = safe % 100;
  if (frac === 0) return `${whole}%`;
  const trimmed = String(frac).padStart(2, '0').replace(/0+$/, '');
  return `${whole}.${trimmed}%`;
}

export function basisPointsToInputString(bps: BasisPoints): string {
  const safe = Math.max(0, Math.min(BASIS_POINTS_FULL, Math.trunc(bps)));
  const whole = Math.floor(safe / 100);
  const frac = safe % 100;
  if (frac === 0) return String(whole);
  return `${whole}.${String(frac).padStart(2, '0').replace(/0+$/, '')}`;
}

/**
 * Computes floor(basePaise * bps / 10000) using BigInt to guarantee zero
 * floating-point error or overflow. Any fractional paise remainder stays unallocated.
 */
export function computePercentagePaise(basePaise: Paise, bps: BasisPoints): Paise {
  const safeBase = Math.max(0, Math.trunc(basePaise));
  const safeBps = Math.max(0, Math.min(BASIS_POINTS_FULL, Math.trunc(bps)));
  if (safeBase === 0 || safeBps === 0) return 0;
  const result = (BigInt(safeBase) * BigInt(safeBps)) / BigInt(BASIS_POINTS_FULL);
  return Number(result);
}

/**
 * Formats a non-negative integer using Indian grouping (last 3 digits, then pairs).
 */
export function formatIndianDigits(value: number): string {
  const str = String(Math.abs(Math.trunc(value)));
  if (str.length <= 3) return str;
  const tail = str.slice(-3);
  const head = str.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ',');
  return `${head},${tail}`;
}

export interface FormatPaiseOptions {
  /** Always show .00 even for whole rupees. Defaults to false (shows decimals only if non-zero). */
  alwaysDecimals?: boolean;
  /** Prefix positive amounts with "+". */
  showSign?: boolean;
  /** Use true typographic minus "−" instead of hyphen "-". */
  typographicMinus?: boolean;
  /** Shorten very large numbers (e.g., ₹1.2L, ₹2.4Cr) for chart axes only. */
  compact?: boolean;
}

/**
 * Formats integer paise for display using Indian Rupee conventions.
 */
export function formatPaise(amountPaise: Paise, options: FormatPaiseOptions = {}): string {
  const {
    alwaysDecimals = false,
    showSign = false,
    typographicMinus = true,
    compact = false,
  } = options;

  const safe = Math.trunc(amountPaise);
  const isNeg = safe < 0;
  const abs = Math.abs(safe);
  const minus = typographicMinus ? '−' : '-';
  const prefix = isNeg ? minus : showSign && safe > 0 ? '+' : '';

  if (compact) {
    if (abs >= 1_00_00_000_00) {
      const crores = Math.floor(abs / 1_00_00_000) / 100;
      const num = crores >= 10 ? crores.toFixed(1) : crores.toFixed(2).replace(/\.?0+$/, '');
      return `${prefix}${CURRENCY_SYMBOL}${num}Cr`;
    }
    if (abs >= 1_00_000_00) {
      const lakhs = Math.floor(abs / 1_00_000) / 100;
      const num = lakhs >= 10 ? lakhs.toFixed(1) : lakhs.toFixed(2).replace(/\.?0+$/, '');
      return `${prefix}${CURRENCY_SYMBOL}${num}L`;
    }
    if (abs >= 10_000_00) {
      const thousands = Math.floor(abs / 1_000_0) / 10;
      const num = thousands.toFixed(1).replace(/\.0$/, '');
      return `${prefix}${CURRENCY_SYMBOL}${num}k`;
    }
  }

  const rupees = Math.floor(abs / PAISE_PER_RUPEE);
  const paise = abs % PAISE_PER_RUPEE;
  const rupeeText = formatIndianDigits(rupees);

  if (alwaysDecimals || paise !== 0) {
    return `${prefix}${CURRENCY_SYMBOL}${rupeeText}.${String(paise).padStart(2, '0')}`;
  }
  return `${prefix}${CURRENCY_SYMBOL}${rupeeText}`;
}

export function paiseToInputString(amountPaise: Paise): string {
  const safe = Math.trunc(amountPaise);
  const abs = Math.abs(safe);
  const rupees = Math.floor(abs / PAISE_PER_RUPEE);
  const paise = abs % PAISE_PER_RUPEE;
  const sign = safe < 0 ? '-' : '';
  if (paise === 0) return `${sign}${rupees}`;
  return `${sign}${rupees}.${String(paise).padStart(2, '0')}`;
}

export function assertSafeIntegerPaise(value: number, label = 'amount'): Paise {
  if (!Number.isSafeInteger(value)) {
    throw new Error(`Invalid monetary value for ${label}: must be safe integer paise.`);
  }
  return value;
}
