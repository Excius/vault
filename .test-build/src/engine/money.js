"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.TOTAL_BASIS_POINTS = exports.PAISE_PER_RUPEE = void 0;
exports.parseInrToPaise = parseInrToPaise;
exports.formatPaise = formatPaise;
exports.formatIndianInteger = formatIndianInteger;
exports.paiseToInputString = paiseToInputString;
exports.divRound = divRound;
exports.allocateByWeights = allocateByWeights;
exports.PAISE_PER_RUPEE = 100;
exports.TOTAL_BASIS_POINTS = 10000;
/**
 * Safely converts a user-entered INR string (e.g. "1234.50" or "75,000")
 * into integer paise without floating-point rounding drift.
 */
function parseInrToPaise(input) {
    const cleaned = input.replace(/[₹,\s]/g, '');
    if (!cleaned)
        return null;
    const match = /^(-?)(\d+)(?:\.(\d{0,2}))?$/.exec(cleaned);
    if (!match)
        return null;
    const sign = match[1] === '-' ? -1 : 1;
    const rupees = Number.parseInt(match[2], 10);
    const paiseStr = (match[3] ?? '').padEnd(2, '0');
    const paise = Number.parseInt(paiseStr || '0', 10);
    if (!Number.isSafeInteger(rupees) || !Number.isSafeInteger(paise)) {
        return null;
    }
    const total = sign * (rupees * exports.PAISE_PER_RUPEE + paise);
    return Number.isSafeInteger(total) ? total : null;
}
/**
 * Formats integer paise into Indian Rupee notation (e.g., ₹1,26,000 or ₹1,26,000.50).
 */
function formatPaise(amountPaise, options = {}) {
    const { showDecimals = false, showSign = false, compact = false } = options;
    const safe = Math.trunc(amountPaise);
    const isNegative = safe < 0;
    const abs = Math.abs(safe);
    if (compact) {
        if (abs >= 1_00_00_000_00) {
            const crores = abs / 1_00_00_000_00;
            return `${isNegative ? '-' : showSign ? '+' : ''}₹${crores.toFixed(crores >= 10 ? 1 : 2)}Cr`;
        }
        if (abs >= 1_00_000_00) {
            const lakhs = abs / 1_00_000_00;
            return `${isNegative ? '-' : showSign ? '+' : ''}₹${lakhs.toFixed(lakhs >= 10 ? 1 : 2)}L`;
        }
        if (abs >= 10_000_00) {
            const thousands = abs / 1_000_00;
            return `${isNegative ? '-' : showSign ? '+' : ''}₹${thousands.toFixed(1)}k`;
        }
    }
    const rupees = Math.floor(abs / exports.PAISE_PER_RUPEE);
    const paise = abs % exports.PAISE_PER_RUPEE;
    const formattedRupees = formatIndianInteger(rupees);
    let prefix = '';
    if (isNegative)
        prefix = '-';
    else if (showSign && safe > 0)
        prefix = '+';
    if (showDecimals || paise !== 0) {
        return `${prefix}₹${formattedRupees}.${String(paise).padStart(2, '0')}`;
    }
    return `${prefix}₹${formattedRupees}`;
}
/**
 * Formats a non-negative integer using the Indian numbering system (last 3, then groups of 2).
 */
function formatIndianInteger(value) {
    const str = String(Math.abs(Math.trunc(value)));
    if (str.length <= 3)
        return str;
    const lastThree = str.slice(-3);
    const rest = str.slice(0, -3);
    const formattedRest = rest.replace(/\B(?=(\d{2})+(?!\d))/g, ',');
    return `${formattedRest},${lastThree}`;
}
/**
 * Converts integer paise to a plain INR editable string (no symbol or commas).
 */
function paiseToInputString(amountPaise) {
    const abs = Math.abs(Math.trunc(amountPaise));
    const rupees = Math.floor(abs / exports.PAISE_PER_RUPEE);
    const paise = abs % exports.PAISE_PER_RUPEE;
    const sign = amountPaise < 0 ? '-' : '';
    if (paise === 0)
        return `${sign}${rupees}`;
    return `${sign}${rupees}.${String(paise).padStart(2, '0')}`;
}
/**
 * Safe integer division rounded to nearest integer.
 */
function divRound(numerator, denominator) {
    if (denominator === 0)
        return 0;
    const sign = (numerator < 0) !== (denominator < 0) ? -1 : 1;
    const absN = Math.abs(Math.trunc(numerator));
    const absD = Math.abs(Math.trunc(denominator));
    return sign * Math.floor((absN + Math.floor(absD / 2)) / absD);
}
/**
 * Allocates an exact integer paise amount across weights using the
 * Largest Remainder Method so the sum of allocations ALWAYS equals `totalPaise`.
 */
function allocateByWeights(totalPaise, weights) {
    const total = Math.max(0, Math.trunc(totalPaise));
    if (weights.length === 0)
        return [];
    const weightSum = weights.reduce((acc, w) => acc + Math.max(0, Math.trunc(w)), 0);
    if (total === 0 || weightSum === 0) {
        return weights.map(() => 0);
    }
    const parts = weights.map((rawWeight, index) => {
        const w = Math.max(0, Math.trunc(rawWeight));
        const exactNumerator = BigInt(total) * BigInt(w);
        const denom = BigInt(weightSum);
        const base = Number(exactNumerator / denom);
        const remainder = exactNumerator % denom;
        return { index, base, remainder };
    });
    let allocated = parts.reduce((acc, p) => acc + p.base, 0);
    let remaining = total - allocated;
    // Deterministic tie-breaking: largest remainder, then lowest index.
    const sorted = [...parts].sort((a, b) => {
        if (b.remainder !== a.remainder)
            return b.remainder > a.remainder ? 1 : -1;
        return a.index - b.index;
    });
    for (let i = 0; i < sorted.length && remaining > 0; i++) {
        sorted[i].base += 1;
        remaining -= 1;
    }
    const result = new Array(weights.length);
    for (const part of sorted) {
        result[part.index] = part.base;
    }
    return result;
}
