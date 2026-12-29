import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import React from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  TextInputProps,
  View,
  ViewStyle,
} from 'react-native';
import { useTheme } from '../theme';
import { FONT, hexWithAlpha, RADIUS, SPACE, TYPE } from '../tokens';

export function SectionLabel({
  title,
  actionLabel,
  onAction,
  style,
}: {
  title: string;
  actionLabel?: string;
  onAction?: () => void;
  style?: ViewStyle;
}) {
  const { colors } = useTheme();
  return (
    <View style={[styles.sectionRow, style]}>
      <Text style={[TYPE.eyebrow, { color: colors.textMuted }]}>{title}</Text>
      {actionLabel && onAction ? (
        <Pressable
          onPress={onAction}
          hitSlop={10}
          accessibilityRole="button"
          accessibilityLabel={actionLabel}
        >
          <Text style={[TYPE.label, { color: colors.accent }]}>{actionLabel}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

export function PoolBadge({
  icon,
  color,
  size = 40,
}: {
  icon: string;
  color: string;
  size?: number;
}) {
  return (
    <View
      style={[
        styles.poolBadge,
        {
          width: size,
          height: size,
          borderRadius: Math.round(size * 0.32),
          backgroundColor: hexWithAlpha(color, '1F'),
        },
      ]}
    >
      <Ionicons
        name={icon as keyof typeof Ionicons.glyphMap}
        size={Math.round(size * 0.5)}
        color={color}
      />
    </View>
  );
}

export function StatusPill({
  label,
  icon,
  tone,
}: {
  label: string;
  icon?: keyof typeof Ionicons.glyphMap;
  tone: 'accent' | 'income' | 'expense' | 'warning' | 'transfer' | 'neutral';
}) {
  const { colors } = useTheme();
  const bg =
    tone === 'accent'
      ? colors.accentSoft
      : tone === 'income'
        ? colors.incomeSoft
        : tone === 'expense'
          ? colors.expenseSoft
          : tone === 'warning'
            ? colors.warningSoft
            : tone === 'transfer'
              ? colors.transferSoft
              : colors.surfaceTonal;
  const fg =
    tone === 'accent'
      ? colors.accent
      : tone === 'income'
        ? colors.income
        : tone === 'expense'
          ? colors.expense
          : tone === 'warning'
            ? colors.warning
            : tone === 'transfer'
              ? colors.transfer
              : colors.textSecondary;

  return (
    <View style={[styles.pill, { backgroundColor: bg }]}>
      {icon ? <Ionicons name={icon} size={12} color={fg} /> : null}
      <Text style={[styles.pillText, { color: fg }]}>{label}</Text>
    </View>
  );
}

export function PrimaryButton({
  label,
  onPress,
  icon,
  variant = 'primary',
  disabled = false,
  loading = false,
  style,
}: {
  label: string;
  onPress: () => void;
  icon?: keyof typeof Ionicons.glyphMap;
  variant?: 'primary' | 'secondary' | 'danger' | 'ghost';
  disabled?: boolean;
  loading?: boolean;
  style?: ViewStyle;
}) {
  const { colors } = useTheme();
  const bg =
    variant === 'primary'
      ? colors.accent
      : variant === 'danger'
        ? colors.expenseSoft
        : variant === 'secondary'
          ? colors.surfaceTonal
          : 'transparent';
  const fg =
    variant === 'primary'
      ? colors.onAccent
      : variant === 'danger'
        ? colors.expense
        : variant === 'secondary'
          ? colors.textPrimary
          : colors.accent;

  return (
    <Pressable
      onPress={() => {
        if (disabled || loading) return;
        void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        onPress();
      }}
      disabled={disabled || loading}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: disabled || loading }}
      style={({ pressed }) => [
        styles.button,
        {
          backgroundColor: bg,
          opacity: disabled ? 0.45 : pressed ? 0.86 : 1,
          transform: [{ scale: pressed && !disabled ? 0.985 : 1 }],
        },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator size="small" color={fg} />
      ) : (
        <>
          {icon ? <Ionicons name={icon} size={18} color={fg} /> : null}
          <Text style={[styles.buttonText, { color: fg }]}>{label}</Text>
        </>
      )}
    </Pressable>
  );
}

export function FilterChip({
  label,
  selected,
  onPress,
  icon,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
  icon?: keyof typeof Ionicons.glyphMap;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      style={({ pressed }) => [
        styles.chip,
        {
          backgroundColor: selected ? colors.accentSoft : colors.surface,
          borderColor: selected ? colors.accent : colors.border,
          opacity: pressed ? 0.82 : 1,
        },
      ]}
    >
      {icon ? (
        <Ionicons
          name={icon}
          size={14}
          color={selected ? colors.accent : colors.textSecondary}
        />
      ) : null}
      <Text
        style={[
          TYPE.label,
          { color: selected ? colors.accent : colors.textSecondary },
        ]}
      >
        {label}
      </Text>
    </Pressable>
  );
}

export function Field({
  label,
  error,
  style,
  inputStyle,
  ...props
}: TextInputProps & {
  label?: string;
  error?: string | null;
  style?: ViewStyle;
  inputStyle?: object;
}) {
  const { colors } = useTheme();
  return (
    <View style={style}>
      {label ? (
        <Text style={[TYPE.label, { color: colors.textSecondary, marginBottom: 6 }]}>
          {label}
        </Text>
      ) : null}
      <TextInput
        placeholderTextColor={colors.textMuted}
        {...props}
        style={[
          styles.input,
          {
            backgroundColor: colors.surfaceTonal,
            color: colors.textPrimary,
            borderColor: error ? colors.expense : 'transparent',
          },
          inputStyle,
        ]}
      />
      {error ? (
        <Text style={[TYPE.caption, { color: colors.expense, marginTop: 4 }]}>
          {error}
        </Text>
      ) : null}
    </View>
  );
}

export function Divider({ inset = 0 }: { inset?: number }) {
  const { colors } = useTheme();
  return (
    <View
      style={{
        height: StyleSheet.hairlineWidth,
        backgroundColor: colors.border,
        marginLeft: inset,
      }}
    />
  );
}

export function SurfaceGroup({
  children,
  style,
}: {
  children: React.ReactNode;
  style?: ViewStyle;
}) {
  const { colors } = useTheme();
  return (
    <View
      style={[
        styles.surfaceGroup,
        { backgroundColor: colors.surface, borderColor: colors.border },
        style,
      ]}
    >
      {children}
    </View>
  );
}

export function EmptyState({
  icon,
  title,
  message,
  actionLabel,
  onAction,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  message: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  const { colors } = useTheme();
  return (
    <View style={styles.empty}>
      <View style={[styles.emptyIcon, { backgroundColor: colors.surfaceTonal }]}>
        <Ionicons name={icon} size={26} color={colors.textMuted} />
      </View>
      <Text style={[TYPE.headline, { color: colors.textPrimary, textAlign: 'center' }]}>
        {title}
      </Text>
      <Text
        style={[
          TYPE.body,
          { color: colors.textSecondary, textAlign: 'center', maxWidth: 280 },
        ]}
      >
        {message}
      </Text>
      {actionLabel && onAction ? (
        <PrimaryButton
          label={actionLabel}
          onPress={onAction}
          style={{ marginTop: SPACE.sm, paddingHorizontal: SPACE.xxl }}
        />
      ) : null}
    </View>
  );
}

export function ProgressBar({
  progress,
  color,
  height = 5,
}: {
  progress: number;
  color: string;
  height?: number;
}) {
  const { colors } = useTheme();
  const clamped = Math.max(0, Math.min(1, Number.isFinite(progress) ? progress : 0));
  return (
    <View
      style={{
        height,
        borderRadius: RADIUS.pill,
        backgroundColor: colors.surfaceTonal,
        overflow: 'hidden',
      }}
    >
      <View
        style={{
          height,
          width: `${Math.round(clamped * 100)}%`,
          borderRadius: RADIUS.pill,
          backgroundColor: color,
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  sectionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: SPACE.sm,
  },
  poolBadge: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: RADIUS.pill,
    alignSelf: 'flex-start',
  },
  pillText: {
    fontFamily: FONT.semibold,
    fontSize: 11,
    letterSpacing: 0.1,
  },
  button: {
    minHeight: 50,
    borderRadius: RADIUS.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: SPACE.lg,
  },
  buttonText: {
    fontFamily: FONT.semibold,
    fontSize: 15,
    letterSpacing: 0.1,
  },
  chip: {
    minHeight: 36,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  input: {
    fontFamily: FONT.regular,
    minHeight: 48,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    paddingHorizontal: 14,
    fontSize: 15,
  },
  surfaceGroup: {
    borderRadius: RADIUS.lg,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  empty: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: SPACE.xxxl,
    paddingHorizontal: SPACE.xl,
    gap: 8,
  },
  emptyIcon: {
    width: 56,
    height: 56,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
});
