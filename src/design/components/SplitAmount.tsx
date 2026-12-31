import React from 'react';
import { Text, TextStyle } from 'react-native';
import { CURRENCY_SYMBOL, PAISE_PER_RUPEE } from '../../domain/constants';
import { formatIndianDigits } from '../../domain/money';
import { Paise } from '../../domain/types';
import { FONT } from '../tokens';

/**
 * Editorial split-decimal rupee display: renders the integer rupee amount bold
 * and crisp in Plus Jakarta Sans, with `.paise` softly muted at a smaller scale.
 */
export function SplitAmount({
  amountPaise,
  size = 40,
  color,
  mutedColor,
  showDecimals = true,
  showSign = false,
  fontFamily = FONT.extrabold,
  style,
}: {
  amountPaise: Paise;
  size?: number;
  color: string;
  mutedColor: string;
  showDecimals?: boolean;
  showSign?: boolean;
  fontFamily?: string;
  style?: TextStyle;
}) {
  const safe = Math.trunc(amountPaise);
  const isNeg = safe < 0;
  const abs = Math.abs(safe);
  const rupees = Math.floor(abs / PAISE_PER_RUPEE);
  const paise = abs % PAISE_PER_RUPEE;
  const prefix = isNeg ? '−' : showSign && safe > 0 ? '+' : '';
  const decimalText = showDecimals || paise !== 0 ? `.${String(paise).padStart(2, '0')}` : '';

  return (
    <Text
      style={[
        {
          color,
          fontFamily,
          fontSize: size,
          lineHeight: Math.round(size * 1.15),
          letterSpacing: size >= 32 ? -1.4 : -0.5,
          fontVariant: ['tabular-nums'],
        },
        style,
      ]}
      numberOfLines={1}
      adjustsFontSizeToFit
    >
      {prefix}
      {CURRENCY_SYMBOL}
      {formatIndianDigits(rupees)}
      {decimalText ? (
        <Text
          style={{
            color: mutedColor,
            fontFamily: FONT.semibold,
            fontSize: Math.round(size * 0.62),
            letterSpacing: -0.4,
          }}
        >
          {decimalText}
        </Text>
      ) : null}
    </Text>
  );
}
