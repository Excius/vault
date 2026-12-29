import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import React, { useMemo, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import {
  addDays,
  daysInMonth,
  formatISODate,
  formatMonthLabel,
  formatShortDate,
  getTodayDate,
  parseISODate,
  shiftMonth,
} from '../../domain/dates';
import { useTheme } from '../theme';
import { FONT, RADIUS, SHADOW, SPACE, TYPE } from '../tokens';

const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'] as const;

/**
 * Date selector with quick day steppers AND a full in-app Calendar Picker modal
 * when tapping the center date. Zero extra native dependencies.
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
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [viewMonth, setViewMonth] = useState(value.slice(0, 7));

  function openCalendar() {
    setViewMonth(value.slice(0, 7));
    setCalendarOpen(true);
    void Haptics.selectionAsync();
  }

  function pickDate(nextDate: string) {
    onChange(nextDate);
    setCalendarOpen(false);
    void Haptics.selectionAsync();
  }

  const cells = useMemo(() => {
    const [y, m] = viewMonth.split('-').map((n) => Number.parseInt(n, 10));
    const totalDays = daysInMonth(y, m);
    const firstWeekday = new Date(Date.UTC(y, m - 1, 1)).getUTCDay();
    const list: ({ key: string; day: number; iso: string } | null)[] = [];

    for (let i = 0; i < firstWeekday; i++) {
      list.push(null);
    }
    for (let d = 1; d <= totalDays; d++) {
      const iso = formatISODate(y, m, d);
      list.push({ key: iso, day: d, iso });
    }
    // Pad tail so the last row aligns cleanly into 7 columns
    while (list.length % 7 !== 0) {
      list.push(null);
    }
    return list;
  }, [viewMonth]);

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

        <Pressable
          onPress={openCalendar}
          style={({ pressed }) => [
            styles.center,
            { opacity: pressed ? 0.65 : 1 },
          ]}
          accessibilityRole="button"
          accessibilityLabel={`Select date on calendar, currently ${value}`}
        >
          <View style={styles.centerTop}>
            <Text style={[TYPE.headline, TYPE.tabular, { color: colors.textPrimary, fontSize: 15 }]}>
              {formatShortDate(value, today)}
            </Text>
            <Ionicons name="calendar-outline" size={14} color={colors.accent} />
          </View>
          <Text style={[TYPE.caption, TYPE.tabular, { color: colors.textMuted }]}>
            {value} · tap for calendar
          </Text>
        </Pressable>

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

      {/* In-app Calendar Picker Modal */}
      <Modal
        visible={calendarOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setCalendarOpen(false)}
      >
        <Pressable
          style={[styles.backdrop, { backgroundColor: colors.overlay }]}
          onPress={() => setCalendarOpen(false)}
        >
          <Pressable
            style={[
              styles.sheet,
              SHADOW.floating,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
            onPress={() => {}}
          >
            {/* Month Header */}
            <View style={styles.calHeader}>
              <Pressable
                onPress={() => setViewMonth((m) => shiftMonth(m, -1))}
                style={[styles.navBtn, { backgroundColor: colors.surfaceTonal }]}
                accessibilityLabel="Previous month"
              >
                <Ionicons name="chevron-back" size={18} color={colors.textPrimary} />
              </Pressable>
              <Text style={[TYPE.titleMedium, { color: colors.textPrimary, fontSize: 17 }]}>
                {formatMonthLabel(viewMonth)}
              </Text>
              <Pressable
                onPress={() => setViewMonth((m) => shiftMonth(m, 1))}
                style={[styles.navBtn, { backgroundColor: colors.surfaceTonal }]}
                accessibilityLabel="Next month"
              >
                <Ionicons name="chevron-forward" size={18} color={colors.textPrimary} />
              </Pressable>
            </View>

            {/* Weekday labels */}
            <View style={styles.weekRow}>
              {WEEKDAYS.map((w) => (
                <Text key={w} style={[styles.weekLabel, { color: colors.textMuted }]}>
                  {w}
                </Text>
              ))}
            </View>

            {/* Calendar Grid */}
            <View style={styles.grid}>
              {cells.map((cell, idx) => {
                if (!cell) {
                  return <View key={`empty_${idx}`} style={styles.daySlot} />;
                }
                const isSelected = cell.iso === value;
                const isToday = cell.iso === today;
                return (
                  <Pressable
                    key={cell.key}
                    onPress={() => pickDate(cell.iso)}
                    style={styles.daySlot}
                    accessibilityRole="button"
                    accessibilityLabel={`${parseISODate(cell.iso).day} ${formatMonthLabel(viewMonth)}`}
                    accessibilityState={{ selected: isSelected }}
                  >
                    <View
                      style={[
                        styles.dayCircle,
                        isSelected
                          ? { backgroundColor: colors.accent }
                          : isToday
                            ? { borderWidth: 1.5, borderColor: colors.accent }
                            : null,
                      ]}
                    >
                      <Text
                        style={[
                          styles.dayText,
                          {
                            color: isSelected
                              ? colors.onAccent
                              : isToday
                                ? colors.accent
                                : colors.textPrimary,
                            fontFamily: isSelected || isToday ? FONT.bold : FONT.medium,
                          },
                        ]}
                      >
                        {cell.day}
                      </Text>
                    </View>
                  </Pressable>
                );
              })}
            </View>

            {/* Bottom actions */}
            <View style={[styles.calFooter, { borderTopColor: colors.border }]}>
              <Pressable
                onPress={() => pickDate(today)}
                style={[styles.footerBtn, { backgroundColor: colors.accentSoft }]}
              >
                <Text style={[TYPE.label, { color: colors.accent }]}>Jump to today</Text>
              </Pressable>
              <Pressable
                onPress={() => setCalendarOpen(false)}
                style={[styles.footerBtn, { backgroundColor: colors.surfaceTonal }]}
              >
                <Text style={[TYPE.label, { color: colors.textSecondary }]}>Close</Text>
              </Pressable>
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderRadius: RADIUS.md,
    minHeight: 54,
    paddingHorizontal: SPACE.xs,
  },
  stepBtn: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  center: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 6,
    gap: 1,
  },
  centerTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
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
  backdrop: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: SPACE.xl,
  },
  sheet: {
    width: '100%',
    maxWidth: 360,
    borderRadius: RADIUS.xl,
    borderWidth: StyleSheet.hairlineWidth,
    padding: SPACE.lg,
    gap: SPACE.md,
  },
  calHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  navBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },
  weekRow: {
    flexDirection: 'row',
  },
  weekLabel: {
    width: '14.2857%',
    textAlign: 'center',
    fontFamily: FONT.semibold,
    fontSize: 12,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  daySlot: {
    width: '14.2857%',
    aspectRatio: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayCircle: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayText: {
    fontSize: 14,
    fontVariant: ['tabular-nums'],
  },
  calFooter: {
    flexDirection: 'row',
    gap: SPACE.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: SPACE.md,
  },
  footerBtn: {
    flex: 1,
    height: 42,
    borderRadius: RADIUS.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
