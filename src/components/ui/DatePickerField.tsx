import { Ionicons } from '@expo/vector-icons';
import React, { useMemo, useState } from 'react';
import { Keyboard, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { getDaysInMonth, toISODate, toMonthKey } from '../../engine/date';
import { useTheme } from '../../hooks/useTheme';
import { FONT_SIZE, RADIUS, SPACING } from '../../theme/tokens';

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/**
 * Lightweight, zero-dependency in-app calendar/month picker.
 * - mode="date": returns YYYY-MM-DD
 * - mode="month": returns YYYY-MM
 */
export function DatePickerField({
  label,
  value,
  onChange,
  mode = 'date',
  placeholder,
  allowClear = true,
}: {
  label: string;
  value: string;
  onChange: (next: string) => void;
  mode?: 'date' | 'month';
  placeholder?: string;
  allowClear?: boolean;
}) {
  const { colors } = useTheme();
  const [open, setOpen] = useState(false);

  const initialDate = useMemo(() => {
    if (mode === 'date' && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
      const [y, m] = value.split('-').map((n) => Number.parseInt(n, 10));
      return { year: y, monthIndex: m - 1 };
    }
    if (mode === 'month' && /^\d{4}-\d{2}$/.test(value)) {
      const [y, m] = value.split('-').map((n) => Number.parseInt(n, 10));
      return { year: y, monthIndex: m - 1 };
    }
    const now = new Date();
    return { year: now.getFullYear(), monthIndex: now.getMonth() };
  }, [value, mode]);

  const [viewYear, setViewYear] = useState(initialDate.year);
  const [viewMonth, setViewMonth] = useState(initialDate.monthIndex);

  const openPicker = () => {
    Keyboard.dismiss();
    setViewYear(initialDate.year);
    setViewMonth(initialDate.monthIndex);
    setOpen(true);
  };

  const monthKey = `${viewYear}-${String(viewMonth + 1).padStart(2, '0')}`;
  const daysCount = getDaysInMonth(monthKey);
  const firstWeekday = new Date(viewYear, viewMonth, 1).getDay();
  const todayIso = toISODate(new Date());
  const todayMonth = toMonthKey(new Date());

  const prevMonth = () => {
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const nextMonth = () => {
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const cells: (number | null)[] = [
    ...Array.from({ length: firstWeekday }, () => null),
    ...Array.from({ length: daysCount }, (_, i) => i + 1),
  ];

  const displayText =
    value || placeholder || (mode === 'month' ? 'Select month' : 'Select date');

  return (
    <View style={styles.group}>
      <Text style={[styles.label, { color: colors.textSecondary }]}>{label}</Text>
      <Pressable
        onPress={openPicker}
        style={[
          styles.trigger,
          { backgroundColor: colors.surfaceSubtle, borderColor: colors.border },
        ]}
      >
        <View style={styles.triggerLeft}>
          <Ionicons name="calendar-outline" size={18} color={colors.accent} />
          <Text
            style={[
              styles.triggerText,
              { color: value ? colors.textPrimary : colors.textMuted },
            ]}
          >
            {displayText}
          </Text>
        </View>
        {allowClear && value ? (
          <Pressable onPress={() => onChange('')} hitSlop={10}>
            <Ionicons name="close-circle" size={18} color={colors.textMuted} />
          </Pressable>
        ) : (
          <Ionicons name="chevron-down" size={16} color={colors.textMuted} />
        )}
      </Pressable>

      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <Pressable
          style={[styles.overlay, { backgroundColor: colors.overlay }]}
          onPress={() => setOpen(false)}
        >
          <Pressable
            onPress={(e) => e.stopPropagation()}
            style={[
              styles.sheet,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            {mode === 'date' ? (
              <>
                <View style={styles.header}>
                  <Pressable onPress={prevMonth} hitSlop={10} style={[styles.navBtn, { backgroundColor: colors.surfaceSubtle }]}>
                    <Ionicons name="chevron-back" size={18} color={colors.textPrimary} />
                  </Pressable>
                  <Text style={[styles.headerTitle, { color: colors.textPrimary }]}>
                    {MONTHS[viewMonth]} {viewYear}
                  </Text>
                  <Pressable onPress={nextMonth} hitSlop={10} style={[styles.navBtn, { backgroundColor: colors.surfaceSubtle }]}>
                    <Ionicons name="chevron-forward" size={18} color={colors.textPrimary} />
                  </Pressable>
                </View>

                <View style={styles.weekRow}>
                  {WEEKDAYS.map((w) => (
                    <Text key={w} style={[styles.weekText, { color: colors.textMuted }]}>
                      {w}
                    </Text>
                  ))}
                </View>

                <View style={styles.grid}>
                  {cells.map((day, idx) => {
                    if (day === null) {
                      return <View key={`empty-${idx}`} style={styles.dayCell} />;
                    }
                    const iso = `${monthKey}-${String(day).padStart(2, '0')}`;
                    const isSelected = iso === value;
                    const isToday = iso === todayIso;
                    return (
                      <Pressable
                        key={iso}
                        onPress={() => {
                          onChange(iso);
                          setOpen(false);
                        }}
                        style={[
                          styles.dayCell,
                          isSelected && { backgroundColor: colors.accent, borderRadius: RADIUS.pill },
                          !isSelected && isToday && { borderWidth: 1, borderColor: colors.accent, borderRadius: RADIUS.pill },
                        ]}
                      >
                        <Text
                          style={[
                            styles.dayText,
                            {
                              color: isSelected
                                ? colors.textInverse
                                : isToday
                                  ? colors.accent
                                  : colors.textPrimary,
                              fontWeight: isSelected || isToday ? '700' : '500',
                            },
                          ]}
                        >
                          {day}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </>
            ) : (
              <>
                <View style={styles.header}>
                  <Pressable onPress={() => setViewYear((y) => y - 1)} hitSlop={10} style={[styles.navBtn, { backgroundColor: colors.surfaceSubtle }]}>
                    <Ionicons name="chevron-back" size={18} color={colors.textPrimary} />
                  </Pressable>
                  <Text style={[styles.headerTitle, { color: colors.textPrimary }]}>
                    {viewYear}
                  </Text>
                  <Pressable onPress={() => setViewYear((y) => y + 1)} hitSlop={10} style={[styles.navBtn, { backgroundColor: colors.surfaceSubtle }]}>
                    <Ionicons name="chevron-forward" size={18} color={colors.textPrimary} />
                  </Pressable>
                </View>

                <View style={styles.monthGrid}>
                  {MONTHS.map((labelText, idx) => {
                    const mk = `${viewYear}-${String(idx + 1).padStart(2, '0')}`;
                    const isSelected = mk === value;
                    const isCurrent = mk === todayMonth;
                    return (
                      <Pressable
                        key={mk}
                        onPress={() => {
                          onChange(mk);
                          setOpen(false);
                        }}
                        style={[
                          styles.monthCell,
                          {
                            backgroundColor: isSelected ? colors.accent : colors.surfaceSubtle,
                            borderColor: isSelected || isCurrent ? colors.accent : colors.border,
                          },
                        ]}
                      >
                        <Text
                          style={{
                            color: isSelected
                              ? colors.textInverse
                              : isCurrent
                                ? colors.accent
                                : colors.textPrimary,
                            fontWeight: isSelected || isCurrent ? '700' : '600',
                            fontSize: FONT_SIZE.sm,
                          }}
                        >
                          {labelText}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </>
            )}

            <View style={[styles.footer, { borderTopColor: colors.border }]}>
              <Pressable
                onPress={() => {
                  onChange(mode === 'month' ? todayMonth : todayIso);
                  setOpen(false);
                }}
              >
                <Text style={[styles.footerBtn, { color: colors.accent }]}>
                  {mode === 'month' ? 'This Month' : 'Today'}
                </Text>
              </Pressable>
              {allowClear ? (
                <Pressable
                  onPress={() => {
                    onChange('');
                    setOpen(false);
                  }}
                >
                  <Text style={[styles.footerBtn, { color: colors.textMuted }]}>Clear</Text>
                </Pressable>
              ) : null}
              <Pressable onPress={() => setOpen(false)}>
                <Text style={[styles.footerBtn, { color: colors.textSecondary }]}>Close</Text>
              </Pressable>
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  group: { marginBottom: SPACING.md },
  label: { fontSize: FONT_SIZE.sm, fontWeight: '600', marginBottom: 6 },
  trigger: {
    borderWidth: 1,
    borderRadius: RADIUS.md,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  triggerLeft: { flexDirection: 'row', alignItems: 'center', gap: SPACING.sm },
  triggerText: { fontSize: FONT_SIZE.md },
  overlay: {
    flex: 1,
    justifyContent: 'center',
    padding: SPACING.xl,
  },
  sheet: {
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    padding: SPACING.lg,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: SPACING.md,
  },
  navBtn: {
    width: 34,
    height: 34,
    borderRadius: RADIUS.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: { fontSize: FONT_SIZE.lg, fontWeight: '700' },
  weekRow: { flexDirection: 'row', marginBottom: SPACING.xs },
  weekText: { flex: 1, textAlign: 'center', fontSize: FONT_SIZE.xs, fontWeight: '600' },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  dayCell: {
    width: '14.2857%',
    aspectRatio: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayText: { fontSize: FONT_SIZE.sm },
  monthGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.sm,
    justifyContent: 'space-between',
  },
  monthCell: {
    width: '30%',
    paddingVertical: SPACING.md,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    alignItems: 'center',
  },
  footer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    marginTop: SPACING.md,
    paddingTop: SPACING.md,
  },
  footerBtn: { fontSize: FONT_SIZE.sm, fontWeight: '700' },
});
