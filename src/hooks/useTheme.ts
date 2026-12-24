import { useColorScheme } from 'react-native';
import { useFinanceStore } from '../store/useFinanceStore';
import { resolveColors, ThemeColors } from '../theme/tokens';

export function useTheme(): { colors: ThemeColors; isDark: boolean } {
  const systemScheme = useColorScheme();
  const themeMode = useFinanceStore((s) => s.themeMode);
  const colors = resolveColors(themeMode, systemScheme);
  const isDark = themeMode === 'dark' || (themeMode === 'system' && systemScheme === 'dark');
  return { colors, isDark };
}
