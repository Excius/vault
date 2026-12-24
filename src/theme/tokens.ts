import { ColorSchemeName } from 'react-native';
import { ThemeMode } from '../types/finance';

export interface ThemeColors {
  background: string;
  surface: string;
  surfaceElevated: string;
  surfaceSubtle: string;
  border: string;
  borderStrong: string;
  textPrimary: string;
  textSecondary: string;
  textMuted: string;
  textInverse: string;
  accent: string;
  accentSoft: string;
  income: string;
  incomeSoft: string;
  expense: string;
  expenseSoft: string;
  warning: string;
  warningSoft: string;
  investment: string;
  investmentSoft: string;
  savings: string;
  savingsSoft: string;
  info: string;
  infoSoft: string;
  tabBar: string;
  tabBarBorder: string;
  overlay: string;
}

export const LIGHT_COLORS: ThemeColors = {
  background: '#F7F8FA',
  surface: '#FFFFFF',
  surfaceElevated: '#FFFFFF',
  surfaceSubtle: '#F0F2F5',
  border: '#E6EAF0',
  borderStrong: '#CFD6DF',
  textPrimary: '#0F172A',
  textSecondary: '#475569',
  textMuted: '#64748B',
  textInverse: '#FFFFFF',
  accent: '#0F766E',
  accentSoft: '#E6F5F3',
  income: '#059669',
  incomeSoft: '#ECFDF5',
  expense: '#DC2626',
  expenseSoft: '#FEF2F2',
  warning: '#B45309',
  warningSoft: '#FFFBEB',
  investment: '#1D4ED8',
  investmentSoft: '#EFF6FF',
  savings: '#0D9488',
  savingsSoft: '#F0FDFA',
  info: '#4338CA',
  infoSoft: '#EEF2FF',
  tabBar: '#FFFFFF',
  tabBarBorder: '#E6EAF0',
  overlay: 'rgba(15, 23, 42, 0.48)',
};

export const DARK_COLORS: ThemeColors = {
  background: '#0A0D10',
  surface: '#12171E',
  surfaceElevated: '#181F29',
  surfaceSubtle: '#1A222D',
  border: '#1F2937',
  borderStrong: '#334155',
  textPrimary: '#F5F7FA',
  textSecondary: '#9AA4B2',
  textMuted: '#6B7787',
  textInverse: '#0A0D10',
  accent: '#14B8A6',
  accentSoft: '#0E2927',
  income: '#34D399',
  incomeSoft: '#0B271E',
  expense: '#F87171',
  expenseSoft: '#2D1417',
  warning: '#FBBF24',
  warningSoft: '#2B200C',
  investment: '#60A5FA',
  investmentSoft: '#13223B',
  savings: '#2DD4BF',
  savingsSoft: '#0E2927',
  info: '#818CF8',
  infoSoft: '#1B1D38',
  tabBar: '#0D1117',
  tabBarBorder: '#1C2430',
  overlay: 'rgba(0, 0, 0, 0.7)',
};

export function resolveColors(mode: ThemeMode, systemScheme: ColorSchemeName | null | undefined): ThemeColors {
  if (mode === 'dark') return DARK_COLORS;
  if (mode === 'light') return LIGHT_COLORS;
  return systemScheme === 'dark' ? DARK_COLORS : LIGHT_COLORS;
}

export const SPACING = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  xxxl: 32,
} as const;

export const RADIUS = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 22,
  pill: 999,
} as const;

export const FONT_SIZE = {
  xs: 11,
  sm: 13,
  md: 15,
  lg: 17,
  xl: 20,
  xxl: 26,
  display: 34,
} as const;
