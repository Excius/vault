import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { addDays, formatShortDate, getTodayDate } from '../../domain/dates';
import { useTheme } from '../theme';
import { FONT, RADIUS, SPACE, TYPE } from '../tokens';

/**
 * Lightweight, zero-dependency date selector for Android with quick jumps & day steppers.
 */
export function DateStepperField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (nextDate: string) => void;
}) {
  const { colors } = useTheme();
  const today = getTodayDate();

  return (
    <View style={{ gap: 6 }}>
      <Text style={[TYPE.label, { color: colors.textSecondary }]}>{label}</Text>
      <View style={[styles.row, { backgroundColor: colors.surfaceTonal }]}>
        <Pressable
          onPress={() => onChange(addDays(value, -1))}
          hitSlop={8}
          style={styles.stepBtn}
          accessibilityLabel="Previous day"
        >
          <Ionicons name="chevron-back" size={18} color={colors.textPrimary} />
        </Pressable>
        <View style={styles.center}>
          <Text style={[TYPE.headline, TYPE.tabular, { color: colors.textPrimary, fontSize: 15 }]}>
            {formatShortDate(value, today)}
          </Text>
          <Text style={[TYPE.caption, TYPE.tabular, { color: colors.textMuted }]}>{value}</Text>
        </View>
        <Pressable
          onPress={() => onChange(addDays(value, 1))}
          hitSlop={8}
          style={styles.stepBtn}
          accessibilityLabel="Next day"
        >
          <Ionicons name="chevron-forward" size={18} color={colors.textPrimary} />
        </Pressable>
      </View>
      <View style={styles.quickRow}>
        {[
          { label: 'Today', date: today },
          { label: 'Yesterday', date: addDays(today, -1) },
          { label: '+1 week', date: addDays(today, 7) },
        ].map((q) => {
          const active = value === q.date;
          return (
            <Pressable
              key={q.label}
              onPress={() => onChange(q.date)}
              style={[
                styles.quickPill,
                { backgroundColor: active ? colors.accentSoft : colors.surfaceTonal },
              ]}
            >
              <Text
                style={[
                  TYPE.caption,
                  { color: active ? colors.accent : colors.textSecondary, fontFamily: FONT.semibold },
                ]}
              >
                {q.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderRadius: RADIUS.md,
    minHeight: 52,
    paddingHorizontal: SPACE.xs,
  },
  stepBtn: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  center: {
    alignItems: 'center',
  },
  quickRow: {
    flexDirection: 'row',
    gap: SPACE.sm,
  },
  quickPill: {
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: RADIUS.pill,
  },
});
