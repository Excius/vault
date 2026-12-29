import React, { createContext, useContext, useMemo } from 'react';
import { useColorScheme } from 'react-native';
import { ThemeMode } from '../domain/types';
import { Palette, resolvePalette } from './tokens';

interface ThemeContextValue {
  colors: Palette;
  isDark: boolean;
  mode: ThemeMode;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function ThemeProvider({
  mode,
  children,
}: {
  mode: ThemeMode;
  children: React.ReactNode;
}) {
  const systemScheme = useColorScheme();
  const value = useMemo<ThemeContextValue>(() => {
    const resolved = resolvePalette(mode, systemScheme);
    return { colors: resolved.palette, isDark: resolved.isDark, mode };
  }, [mode, systemScheme]);

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    // Safe fallback if rendered outside provider
    const resolved = resolvePalette('light', 'light');
    return { colors: resolved.palette, isDark: resolved.isDark, mode: 'light' };
  }
  return ctx;
}
