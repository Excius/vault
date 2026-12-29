import { ColorSchemeName } from 'react-native';
import { ThemeMode } from '../domain/types';

export interface Palette {
  bg: string;
  surface: string;
  surfaceTonal: string;
  surfacePressed: string;
  border: string;
  borderStrong: string;
  textPrimary: string;
  textSecondary: string;
  textMuted: string;
  accent: string;
  accentSoft: string;
  onAccent: string;
  heroTop: string;
  heroMid: string;
  heroBottom: string;
  heroText: string;
  heroTextMuted: string;
  heroGlass: string;
  heroGlassBorder: string;
  calloutBg: string;
  calloutText: string;
  calloutBtnBg: string;
  calloutBtnText: string;
  ink: string;
  onInk: string;
  income: string;
  incomeSoft: string;
  expense: string;
  expenseSoft: string;
  warning: string;
  warningSoft: string;
  transfer: string;
  transferSoft: string;
  overlay: string;
  tabBar: string;
  unallocatedBar: string;
}

/** Vault Editorial — Light ("Crisp Paper & Deep Emerald") */
export const LIGHT_PALETTE: Palette = {
  bg: '#F7F8F6',
  surface: '#FFFFFF',
  surfaceTonal: '#EFF1ED',
  surfacePressed: '#E5E8E2',
  border: '#E6E9E3',
  borderStrong: '#CCD2C9',
  textPrimary: '#111517',
  textSecondary: '#586469',
  textMuted: '#869297',
  accent: '#0E7C6B',
  accentSoft: '#E1F4F0',
  onAccent: '#FFFFFF',
  heroTop: '#042A27',
  heroMid: '#0B5A52',
  heroBottom: '#18A08B',
  heroText: '#FFFFFF',
  heroTextMuted: 'rgba(255, 255, 255, 0.68)',
  heroGlass: 'rgba(255, 255, 255, 0.16)',
  heroGlassBorder: 'rgba(255, 255, 255, 0.22)',
  calloutBg: '#DCF3B8',
  calloutText: '#142608',
  calloutBtnBg: '#FFFFFF',
  calloutBtnText: '#111517',
  ink: '#111517',
  onInk: '#FFFFFF',
  income: '#0A7A4E',
  incomeSoft: '#E3F6EC',
  expense: '#C23838',
  expenseSoft: '#FDECEC',
  warning: '#9A5B06',
  warningSoft: '#FEF3DE',
  transfer: '#4B4FD8',
  transferSoft: '#ECEDFE',
  overlay: 'rgba(11, 15, 18, 0.48)',
  tabBar: '#F1F2EE',
  unallocatedBar: 'rgba(255, 255, 255, 0.3)',
};

/** Vault Editorial — Dark ("Obsidian & Glowing Emerald") */
export const DARK_PALETTE: Palette = {
  bg: '#0C0F11',
  surface: '#151A1E',
  surfaceTonal: '#1D2429',
  surfacePressed: '#252E34',
  border: '#232C32',
  borderStrong: '#344149',
  textPrimary: '#F4F6F6',
  textSecondary: '#9CA8AE',
  textMuted: '#6D7A80',
  accent: '#2AD0B7',
  accentSoft: '#102D29',
  onAccent: '#061A17',
  heroTop: '#061A19',
  heroMid: '#0D3E38',
  heroBottom: '#167567',
  heroText: '#FFFFFF',
  heroTextMuted: 'rgba(255, 255, 255, 0.62)',
  heroGlass: 'rgba(255, 255, 255, 0.12)',
  heroGlassBorder: 'rgba(255, 255, 255, 0.16)',
  calloutBg: '#D4F0A8',
  calloutText: '#102006',
  calloutBtnBg: '#FFFFFF',
  calloutBtnText: '#111517',
  ink: '#F4F6F6',
  onInk: '#0C0F11',
  income: '#44D89C',
  incomeSoft: '#102A1F',
  expense: '#F87A7A',
  expenseSoft: '#2E1518',
  warning: '#FBBF42',
  warningSoft: '#2B200C',
  transfer: '#9CA4FF',
  transferSoft: '#1B1F3A',
  overlay: 'rgba(0, 0, 0, 0.72)',
  tabBar: '#1B2126',
  unallocatedBar: 'rgba(255, 255, 255, 0.22)',
};

export function resolvePalette(
  mode: ThemeMode,
  systemScheme: ColorSchemeName | null | undefined
): { palette: Palette; isDark: boolean } {
  const isDark = mode === 'dark' ? true : mode === 'light' ? false : systemScheme === 'dark';
  return { palette: isDark ? DARK_PALETTE : LIGHT_PALETTE, isDark };
}

export const SPACE = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  xxxl: 32,
  section: 28,
} as const;

export const RADIUS = {
  sm: 10,
  md: 14,
  lg: 20,
  xl: 26,
  hero: 32,
  pill: 999,
} as const;

export const SHADOW = {
  floating: {
    shadowColor: '#0B1715',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.12,
    shadowRadius: 24,
    elevation: 10,
  },
  soft: {
    shadowColor: '#0B1715',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.05,
    shadowRadius: 12,
    elevation: 3,
  },
} as const;

export const FONT = {
  regular: 'PlusJakartaSans_400Regular',
  medium: 'PlusJakartaSans_500Medium',
  semibold: 'PlusJakartaSans_600SemiBold',
  bold: 'PlusJakartaSans_700Bold',
  extrabold: 'PlusJakartaSans_800ExtraBold',
} as const;

export const TYPE = {
  display: {
    fontFamily: FONT.extrabold,
    fontSize: 40,
    lineHeight: 46,
    letterSpacing: -1.4,
    fontVariant: ['tabular-nums' as const],
  },
  titleLarge: {
    fontFamily: FONT.bold,
    fontSize: 28,
    lineHeight: 34,
    letterSpacing: -0.7,
  },
  titleMedium: {
    fontFamily: FONT.bold,
    fontSize: 19,
    lineHeight: 25,
    letterSpacing: -0.3,
  },
  headline: {
    fontFamily: FONT.semibold,
    fontSize: 16,
    lineHeight: 22,
    letterSpacing: -0.2,
  },
  body: {
    fontFamily: FONT.regular,
    fontSize: 15,
    lineHeight: 22,
  },
  label: {
    fontFamily: FONT.semibold,
    fontSize: 13,
    lineHeight: 18,
    letterSpacing: 0.05,
  },
  caption: {
    fontFamily: FONT.medium,
    fontSize: 12,
    lineHeight: 16,
    letterSpacing: 0.1,
  },
  eyebrow: {
    fontFamily: FONT.bold,
    fontSize: 11,
    lineHeight: 14,
    letterSpacing: 0.9,
    textTransform: 'uppercase' as const,
  },
  tabular: {
    fontVariant: ['tabular-nums' as const],
  },
} as const;

/** Translucent tinted background helper from any hex color. */
export function hexWithAlpha(hex: string, alphaHex: string): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return hex;
  return `#${clean}${alphaHex}`;
}
