import React, { useMemo } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { BarComparisonChart, DonutChart, SparklineChart } from '../components/charts/SvgCharts';
import { Card, ProgressBar, SectionHeader } from '../components/ui/Primitives';
import { calculateAccountBalances, calculateMonthlyCashflow, calculateNetWorth } from '../engine/calculations';
import { formatMonthLabel, shiftMonth } from '../engine/date';
import { formatPaise } from '../engine/money';
import { useTheme } from '../hooks/useTheme';
import { useFinanceStore } from '../store/useFinanceStore';
import { FONT_SIZE, SPACING } from '../theme/tokens';

export default function AnalyticsScreen() {
  const { colors } = useTheme();
  const selectedMonth = useFinanceStore((s) => s.selectedMonth);
  const transactions = useFinanceStore((s) => s.transactions);
  const categories = useFinanceStore((s) => s.categories);
  const accounts = useFinanceStore((s) => s.accounts);
  const goals = useFinanceStore((s) => s.goals);

  const analytics = useMemo(() => {
    const months = [-5, -4, -3, -2, -1, 0].map((d) => shiftMonth(selectedMonth, d));
    const monthlySeries = months.map((m) => {
      const cf = calculateMonthlyCashflow(transactions, m);
      return {
        month: m,
        label: m.slice(5),
        income: cf.actualIncomePaise,
        expense: cf.netExpensePaise,
        savings: cf.savingsPaise + cf.investmentPaise,
      };
    });

    // Category spending for selected month
    const catTotals = new Map<string, number>();
    for (const tx of transactions) {
      if (!tx.occurredAt.startsWith(selectedMonth) || tx.type !== 'expense') continue;
      const key = tx.categoryId ?? 'cat_other_expense';
      catTotals.set(key, (catTotals.get(key) ?? 0) + tx.amountPaise);
    }

    const categorySlices = Array.from(catTotals.entries())
      .map(([catId, total]) => {
        const cat = categories.find((c) => c.id === catId);
        return {
          label: cat?.name ?? 'Other',
          value: total,
          color: cat?.color ?? '#6B7280',
        };
      })
      .sort((a, b) => b.value - a.value);

    const totalExpense = categorySlices.reduce((s, c) => s + c.value, 0);
    const netWorth = calculateNetWorth(calculateAccountBalances(accounts, transactions));

    return { monthlySeries, categorySlices, totalExpense, netWorth };
  }, [selectedMonth, transactions, categories, accounts]);

  return (
    <ScrollView style={[styles.root, { backgroundColor: colors.background }]} contentContainerStyle={styles.scroll}>
      <SectionHeader title="Net Worth Breakdown" />
      <Card>
        <Text style={[styles.big, { color: colors.textPrimary }]}>
          {formatPaise(analytics.netWorth.netWorthPaise)}
        </Text>
        <View style={styles.nwRow}>
          <Text style={[styles.meta, { color: colors.income }]}>
            Assets: {formatPaise(analytics.netWorth.totalAssetsPaise)}
          </Text>
          <Text style={[styles.meta, { color: colors.expense }]}>
            Liabilities: {formatPaise(analytics.netWorth.totalLiabilitiesPaise)}
          </Text>
        </View>
      </Card>

      <SectionHeader title="Income vs Expenses (6 Months)" />
      <Card>
        <BarComparisonChart
          data={analytics.monthlySeries.map((m) => ({
            label: m.label,
            primary: m.income,
            secondary: m.expense,
          }))}
          primaryColor={colors.income}
          secondaryColor={colors.expense}
        />
        <View style={styles.legendRow}>
          <View style={styles.legendItem}>
            <View style={[styles.dot, { backgroundColor: colors.income }]} />
            <Text style={[styles.meta, { color: colors.textSecondary }]}>Income</Text>
          </View>
          <View style={styles.legendItem}>
            <View style={[styles.dot, { backgroundColor: colors.expense }]} />
            <Text style={[styles.meta, { color: colors.textSecondary }]}>Expenses</Text>
          </View>
        </View>
      </Card>

      <SectionHeader title={`Spending by Category (${formatMonthLabel(selectedMonth, true)})`} />
      <Card>
        {analytics.totalExpense === 0 ? (
          <Text style={[styles.meta, { color: colors.textMuted, textAlign: 'center', paddingVertical: SPACING.xl }]}>
            No expense data recorded for this month.
          </Text>
        ) : (
          <View style={{ alignItems: 'center' }}>
            <DonutChart
              slices={analytics.categorySlices.slice(0, 6)}
              centerLabel="Total"
              centerValue={formatPaise(analytics.totalExpense, { compact: true })}
            />
            <View style={{ width: '100%', marginTop: SPACING.lg, gap: SPACING.sm }}>
              {analytics.categorySlices.slice(0, 6).map((c) => (
                <View key={c.label} style={styles.catRow}>
                  <View style={styles.legendItem}>
                    <View style={[styles.dot, { backgroundColor: c.color }]} />
                    <Text style={[styles.catLabel, { color: colors.textPrimary }]}>{c.label}</Text>
                  </View>
                  <Text style={[styles.catVal, { color: colors.textPrimary }]}>
                    {formatPaise(c.value)} ({Math.round((c.value / analytics.totalExpense) * 100)}%)
                  </Text>
                </View>
              ))}
            </View>
          </View>
        )}
      </Card>

      <SectionHeader title="Savings & Investment Trend" />
      <Card>
        <SparklineChart
          values={analytics.monthlySeries.map((m) => m.savings)}
          color={colors.investment}
        />
        <Text style={[styles.meta, { color: colors.textMuted, marginTop: SPACING.xs }]}>
          Monthly contributions over last 6 months (uses recorded ledger only).
        </Text>
      </Card>

      {goals.length > 0 ? (
        <>
          <SectionHeader title="Goal Progress" />
          <Card>
            {goals.map((g, idx) => {
              const pct = Math.min(100, Math.round((g.currentAmountPaise / g.targetAmountPaise) * 100));
              return (
                <View key={g.id} style={idx > 0 ? { marginTop: SPACING.md } : undefined}>
                  <View style={styles.catRow}>
                    <Text style={[styles.catLabel, { color: colors.textPrimary }]}>{g.name}</Text>
                    <Text style={[styles.meta, { color: colors.textMuted }]}>{pct}%</Text>
                  </View>
                  <View style={{ marginTop: 4 }}>
                    <ProgressBar progress={pct} color={g.color} height={6} />
                  </View>
                </View>
              );
            })}
          </Card>
        </>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scroll: { padding: SPACING.lg, paddingBottom: 40 },
  big: { fontSize: FONT_SIZE.display, fontWeight: '800' },
  nwRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: SPACING.sm },
  meta: { fontSize: FONT_SIZE.xs, fontWeight: '600' },
  legendRow: { flexDirection: 'row', justifyContent: 'center', gap: SPACING.xl, marginTop: SPACING.sm },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  dot: { width: 10, height: 10, borderRadius: 5 },
  catRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  catLabel: { fontSize: FONT_SIZE.sm, fontWeight: '600' },
  catVal: { fontSize: FONT_SIZE.sm, fontWeight: '700' },
});
