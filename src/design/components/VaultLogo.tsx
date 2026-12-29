import React from 'react';
import Svg, { Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg';

/**
 * Vault signature brand emblem — crisp geometric hexagon-shield "V"
 * cradling a floating lime-sage/white faceted diamond, styled to match
 * the Emerald Editorial UI.
 */
export function VaultLogo({
  size = 84,
  variant = 'emblem',
}: {
  size?: number;
  /** 'emblem' includes the rounded emerald badge; 'mark' renders the transparent glyph only. */
  variant?: 'emblem' | 'mark';
}) {
  return (
    <Svg width={size} height={size} viewBox="0 0 100 100">
      <Defs>
        <LinearGradient id="vaultLogoBg" x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0%" stopColor="#08423D" />
          <Stop offset="55%" stopColor="#0E6D61" />
          <Stop offset="100%" stopColor="#22B89F" />
        </LinearGradient>
        <LinearGradient id="vaultLogoV" x1="0.2" y1="0" x2="0.8" y2="1">
          <Stop offset="0%" stopColor="#FFFFFF" />
          <Stop offset="100%" stopColor="#DCF3B8" />
        </LinearGradient>
      </Defs>

      {variant === 'emblem' ? (
        <>
          <Rect x="2" y="2" width="96" height="96" rx="28" fill="url(#vaultLogoBg)" />
          {/* Subtle inner rim */}
          <Rect
            x="4"
            y="4"
            width="92"
            height="92"
            rx="26"
            fill="none"
            stroke="#FFFFFF"
            strokeOpacity="0.2"
            strokeWidth="1.5"
          />
        </>
      ) : null}

      {/* Floating lime-white faceted diamond (purpose / value) */}
      <Path
        d="M50 22 L61 32 L50 43 L39 32 Z"
        fill="#DCF3B8"
      />
      <Path
        d="M50 22 L61 32 L50 32 Z"
        fill="#FFFFFF"
        fillOpacity="0.65"
      />

      {/* Crisp geometric V vault cradle */}
      <Path
        d="M24 38 L37 38 L50 64 L63 38 L76 38 L56.5 76 C53.8 81 46.2 81 43.5 76 Z"
        fill="url(#vaultLogoV)"
      />
    </Svg>
  );
}
