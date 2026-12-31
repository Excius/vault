import { Ionicons } from '@expo/vector-icons';
import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BalanceTrendChart } from '../../design/components/Charts';
import { HeroAreaWave, HeroBackdrop } from '../../design/components/HeroBackdrop';
import {
  FilterChip,
  ProgressBar,
  SectionLabel,
  SurfaceGroup,
} from '../../design/components/Primitives';
import { SplitAmount } from '../../design/components/SplitAmount';
import { useTheme } from '../../design/theme';
import { FONT, hexWithAlpha, RADIUS, SPACE, TYPE } from '../../design/tokens';
import { formatMonthLabel, formatMonthShort, getCurrentMonthKey, shiftMonth } from '../../domain/dates';
import {
  computeMonthlyComparisonSeries,
  computePoolBalanceHistory,
  computeSpendingByCategory,
  computeSpendingByPool,
  estimateMonthlyRecurringBillsPaise,
} from '../../domain/insights';
import { computeMonthlyCashflow } from '../../domain/ledger';
import { formatPaise } from '../../domain/money';
import { useVaultStore } from '../../state/useVaultStore';

export default function InsightsScreen() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const data = useVaultStore((s) => s.data);

  const [mode, setMode] = useState<'income' | 'expense'>('expense');
  const [selectedMonth, setSelectedMonth] = useState(getCurrentMonthKey());
  const activePools = useMemo(() => data.pools.filter((p) => !p.isArchived), [data.pools]);
  const [trendPoolId, setTrendPoolId] = useState<string | null>(activePools[0]?.id ?? null);
  const [activeBarIdx, setActiveBarIdx] = useState(5);

  const resolvedTrendPool = activePools.find((p) => p.id === trendPoolId) ?? activePools[0] ?? null;

  const series = useMemo(
    () => computeMonthlyComparisonSeries(data.transactions, data.transfers, selectedMonth, 6),
    [data.transactions, data.transfers, selectedMonth]
  );

  const cashflow = useMemo(
    () => computeMonthlyCashflow(data.transactions, data.transfers, selectedMonth),
    [data.transactions, data.transfers, selectedMonth]
  );

  const byCategory = useMemo(
    () => computeSpendingByCategory(data.transactions, data.categories, selectedMonth),
    [data.transactions, data.categories, selectedMonth]
  );

  const byPool = useMemo(
    () => computeSpendingByPool(data.transactions, data.pools, selectedMonth),
    [data.transactions, data.pools, selectedMonth]
  );

  const poolHistory = useMemo(
    () =>
      resolvedTrendPool
        ? computePoolBalanceHistory(resolvedTrendPool.id, data.transactions, data.transfers, selectedMonth, 6)
        : [],
    [resolvedTrendPool, data.transactions, data.transfers, selectedMonth]
  );

  const monthlyBillsEstimate = useMemo(
    () => estimateMonthlyRecurringBillsPaise(data.billDefinitions),
    [data.billDefinitions]
  );

  const waveValues = series.map((pt) => (mode === 'income' ? pt.incomePaise : pt.expensePaise));
  const clampedIdx = Math.max(0, Math.min(series.length - 1, activeBarIdx));
  const activePoint = series[clampedIdx];
  const heroAmount = mode === 'income' ? cashflow.incomePaise : cashflow.netExpensePaise;
  const activePointVal = activePoint
    ? mode === 'income'
      ? activePoint.incomePaise
      : activePoint.expensePaise
    : 0;

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScrollView
        contentContainerStyle={{ paddingBottom: Math.max(112, insets.bottom + 98) }}
        showsVerticalScrollIndicator={false}
      >
        {/* Editorial Chart Hero (inspired by modern banking insights UI) */}
        <HeroBackdrop borderRadius={32}>
          <View style={[styles.heroInner, { paddingTop: Math.max(18, insets.top + 10) }]}>
            {/* Top Segmented Toggle */}
            <View style={[styles.heroToggle, { backgroundColor: colors.heroGlass }]}>
              <Pressable
                onPress={() => setMode('income')}
                style={[
                  styles.heroToggleBtn,
                  mode === 'income' ? { backgroundColor: 'rgba(255,255,255,0.22)' } : null,
                ]}
              >
                <Ionicons name="arrow-down-outline" size={14} color="#FFFFFF" />
                <Text style={styles.heroToggleText}>Income</Text>
              </Pressable>
              <Pressable
                onPress={() => setMode('expense')}
                style={[
                  styles.heroToggleBtn,
                  mode === 'expense' ? { backgroundColor: 'rgba(255,255,255,0.22)' } : null,
                ]}
              >
                <Ionicons name="arrow-up-outline" size={14} color="#FFFFFF" />
                <Text style={styles.heroToggleText}>Expenses</Text>
              </Pressable>
            </View>

            {/* Metric + Month switcher */}
            <View style={styles.heroMetricRow}>
              <View style={{ flex: 1, gap: 4 }}>
                <View style={[styles.metaPill, { backgroundColor: colors.heroGlass }]}>
                  <Text style={styles.metaPillText}>
                    {mode === 'income' ? 'Received' : 'Spent'} · {formatMonthLabel(selectedMonth, 'short')}
                  </Text>
                </View>
                <SplitAmount
                  amountPaise={heroAmount}
                  size={38}
                  color="#FFFFFF"
                  mutedColor={colors.heroTextMuted}
                />
              </View>
              <View style={{ flexDirection: 'row', gap: 6 }}>
                <Pressable
                  onPress={() => {
                    setSelectedMonth((m) => shiftMonth(m, -1));
                    setActiveBarIdx(5);
                  }}
                  style={[styles.heroPagerBtn, { backgroundColor: colors.heroGlass }]}
                >
                  <Ionicons name="chevron-back" size={16} color="#FFFFFF" />
                </Pressable>
                <Pressable
                  onPress={() => {
                    setSelectedMonth((m) => shiftMonth(m, 1));
                    setActiveBarIdx(5);
                  }}
                  style={[styles.heroPagerBtn, { backgroundColor: colors.heroGlass }]}
                >
                  <Ionicons name="chevron-forward" size={16} color="#FFFFFF" />
                </Pressable>
              </View>
            </View>

            {/* Show inspection pill only when viewing a non-current month with data */}
            {activePoint && activePointVal > 0 && activePoint.month !== selectedMonth ? (
              <View style={styles.tooltipWrap}>
                <View style={styles.tooltip}>
                  <Text style={styles.tooltipVal}>{formatPaise(activePointVal)}</Text>
                  <Text style={styles.tooltipSub}>{formatMonthLabel(activePoint.month)}</Text>
                </View>
              </View>
            ) : null}

            {/* Smooth Area Wave */}
            <View style={{ marginHorizontal: -SPACE.xl, marginTop: SPACE.sm }}>
              <HeroAreaWave values={waveValues} height={74} selectedIndex={clampedIdx} />
            </View>

            {/* Clickable Month Labels */}
            <View style={styles.monthLabels}>
              {series.map((pt, idx) => {
                const selected = idx === clampedIdx;
                return (
                  <Pressable
                    key={pt.month}
                    onPress={() => setActiveBarIdx(idx)}
                    hitSlop={8}
                    style={[
                      styles.monthLabelBtn,
                      selected ? { backgroundColor: 'rgba(255,255,255,0.2)' } : null,
                    ]}
                  >
                    <Text style={[styles.monthLabelText, selected ? { color: '#FFFFFF', fontFamily: FONT.bold } : null]}>
                      {formatMonthShort(pt.month)}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        </HeroBackdrop>

        <View style={styles.body}>
          {/* Honest accounting summary row */}
          <View style={styles.kpiRow}>
            <View style={[styles.kpiTile, { backgroundColor: colors.surface, borderColor: colors.border }]}>
              <Text style={[TYPE.caption, { color: colors.textMuted }]}>Allocated (not spend)</Text>
              <SplitAmount
                amountPaise={cashflow.allocatedPaise}
                size={21}
                color={colors.transfer}
                mutedColor={colors.textMuted}
                showDecimals={false}
              />
            </View>
            <View style={[styles.kpiTile, { backgroundColor: colors.surface, borderColor: colors.border }]}>
              <Text style={[TYPE.caption, { color: colors.textMuted }]}>Recurring bills/mo</Text>
              <SplitAmount
                amountPaise={monthlyBillsEstimate}
                size={21}
                color={colors.textPrimary}
                mutedColor={colors.textMuted}
                showDecimals={false}
              />
            </View>
          </View>

          {/* 2-Column Bento Category Grid (matching first Dribbble shot) */}
          <View>
            <SectionLabel title="CATEGORIES" />
            {byCategory.length === 0 ? (
              <SurfaceGroup style={{ padding: SPACE.lg, borderRadius: RADIUS.lg }}>
                <Text style={[TYPE.body, { color: colors.textMuted }]}>
                  No categorized expenses recorded for {formatMonthLabel(selectedMonth)}.
                </Text>
              </SurfaceGroup>
            ) : (
              <View style={styles.bentoGrid}>
                {byCategory.map((item) => (
                  <View
                    key={item.id}
                    style={[styles.bentoTile, { backgroundColor: colors.surface, borderColor: colors.border }]}
                  >
                    <View style={styles.bentoTop}>
                      <Text style={[TYPE.caption, { color: colors.textSecondary, flex: 1, fontFamily: FONT.semibold }]} numberOfLines={1}>
                        {item.label}
                      </Text>
                      <View style={[styles.bentoIcon, { backgroundColor: hexWithAlpha(item.color, '1A') }]}>
                        <Ionicons
                          name={item.icon as keyof typeof Ionicons.glyphMap}
                          size={14}
                          color={item.color}
                        />
                      </View>
                    </View>
                    <SplitAmount
                      amountPaise={item.amountPaise}
                      size={22}
                      color={colors.textPrimary}
                      mutedColor={colors.textMuted}
                      showDecimals={false}
                    />
                    <Text style={[TYPE.caption, TYPE.tabular, { color: colors.textMuted, fontSize: 11 }]}>
                      {item.sharePercent}% of spending
                    </Text>
                  </View>
                ))}
              </View>
            )}
          </View>

          {/* Spending by Pool */}
          <View>
            <SectionLabel title="SPENDING BY POOL" />
            <SurfaceGroup style={{ padding: SPACE.lg, gap: SPACE.md, borderRadius: RADIUS.lg }}>
              {byPool.length === 0 ? (
                <Text style={[TYPE.body, { color: colors.textMuted }]}>
                  No expenses recorded for {formatMonthLabel(selectedMonth)}.
                </Text>
              ) : (
                byPool.map((item) => (
                  <View key={item.id} style={{ gap: 6 }}>
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                      <Text style={[TYPE.label, { color: colors.textPrimary }]}>{item.label}</Text>
                      <Text style={[TYPE.label, TYPE.tabular, { color: colors.textPrimary }]}>
                        {formatPaise(item.amountPaise)} · {item.sharePercent}%
                      </Text>
                    </View>
                    <ProgressBar progress={item.sharePercent / 100} color={item.color} height={5} />
                  </View>
                ))
              )}
            </SurfaceGroup>
          </View>

          {/* Pool Balance Trend */}
          {resolvedTrendPool ? (
            <View style={{ gap: SPACE.sm }}>
              <SectionLabel title="POOL ACCUMULATION" />
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
                {activePools.map((p) => (
                  <FilterChip
                    key={p.id}
                    label={p.name}
                    selected={resolvedTrendPool.id === p.id}
                    onPress={() => setTrendPoolId(p.id)}
                  />
                ))}
              </ScrollView>
              <SurfaceGroup style={{ padding: SPACE.lg, borderRadius: RADIUS.lg }}>
                <BalanceTrendChart data={poolHistory} color={resolvedTrendPool.color} />
              </SurfaceGroup>
            </View>
          ) : null}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  heroInner: {
    paddingHorizontal: SPACE.xl,
    paddingBottom: SPACE.lg,
  },
  heroToggle: {
    flexDirection: 'row',
    borderRadius: RADIUS.pill,
    padding: 4,
    gap: 4,
  },
  heroToggleBtn: {
    flex: 1,
    height: 38,
    borderRadius: RADIUS.pill,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  heroToggleText: {
    fontFamily: FONT.semibold,
    color: '#FFFFFF',
    fontSize: 13,
  },
  heroMetricRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    marginTop: SPACE.lg,
    gap: 12,
  },
  metaPill: {
    alignSelf: 'flex-start',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: RADIUS.pill,
  },
  metaPillText: {
    fontFamily: FONT.semibold,
    color: 'rgba(255,255,255,0.92)',
    fontSize: 11,
  },
  heroPagerBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tooltipWrap: {
    alignItems: 'center',
    marginTop: SPACE.md,
  },
  tooltip: {
    backgroundColor: '#111517',
    borderRadius: RADIUS.md,
    paddingHorizontal: 14,
    paddingVertical: 8,
    alignItems: 'center',
  },
  tooltipVal: {
    fontFamily: FONT.bold,
    color: '#FFFFFF',
    fontSize: 15,
    fontVariant: ['tabular-nums'],
  },
  tooltipSub: {
    fontFamily: FONT.medium,
    color: 'rgba(255,255,255,0.65)',
    fontSize: 11,
  },
  monthLabels: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 4,
  },
  monthLabelBtn: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: RADIUS.pill,
  },
  monthLabelText: {
    fontFamily: FONT.medium,
    color: 'rgba(255,255,255,0.68)',
    fontSize: 11,
  },
  body: {
    paddingHorizontal: SPACE.xl,
    paddingTop: SPACE.xl,
    gap: SPACE.xl,
  },
  kpiRow: {
    flexDirection: 'row',
    gap: 12,
  },
  kpiTile: {
    flex: 1,
    borderRadius: RADIUS.lg,
    borderWidth: StyleSheet.hairlineWidth,
    padding: SPACE.lg,
    gap: 4,
  },
  bentoGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  bentoTile: {
    width: '48%',
    flexGrow: 1,
    minWidth: '46%',
    borderRadius: RADIUS.lg,
    borderWidth: StyleSheet.hairlineWidth,
    padding: SPACE.lg,
    gap: 8,
  },
  bentoTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
  },
  bentoIcon: {
    width: 28,
    height: 28,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
