import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect } from 'expo-router';
import React, { useCallback, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { QuickAddModal } from '../../components/transactions/QuickAddModal';
import { Badge, Card, SectionHeader } from '../../components/ui/Primitives';
import {
  calculateAccountBalances,
  calculateMandatoryExpenses,
  calculateMonthlyCashflow,
  calculateNetWorth,
  calculatePlannedMonthlyIncome,
} from '../../engine/calculations';
import { formatMonthLabel, formatShortDate, isMonthInRange, shiftMonth } from '../../engine/date';
import { generateFinancialInsights } from '../../engine/intelligence';
import { formatPaise } from '../../engine/money';
import { calculatePoolBalances, summarizePoolTotals } from '../../engine/pools';
import { useTheme } from '../../hooks/useTheme';
import { useFinanceStore } from '../../store/useFinanceStore';
import { FONT_SIZE, RADIUS, SPACING } from '../../theme/tokens';
import { QuickAddPreset } from '../../types/finance';

export default function OverviewScreen() {
  const { colors } = useTheme();
  const [viewMode, setViewMode] = useState<'global' | 'monthly'>('global');
  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const [selectedPreset, setSelectedPreset] = useState<QuickAddPreset | null>(null);
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);

  useFocusEffect(
    useCallback(() => {
      scrollRef.current?.scrollTo({ y: 0, animated: false });
    }, [])
  );

  const selectedMonth = useFinanceStore((s) => s.selectedMonth);
  const setSelectedMonth = useFinanceStore((s) => s.setSelectedMonth);
  const accounts = useFinanceStore((s) => s.accounts);
  const transactions = useFinanceStore((s) => s.transactions);
  const categories = useFinanceStore((s) => s.categories);
  const assets = useFinanceStore((s) => s.assets);
  const debts = useFinanceStore((s) => s.debts);
  const goals = useFinanceStore((s) => s.goals);
  const pools = useFinanceStore((s) => s.pools);
  const poolMovements = useFinanceStore((s) => s.poolMovements);
  const recoveryPlans = useFinanceStore((s) => s.recoveryPlans);
  const incomeSources = useFinanceStore((s) => s.incomeSources);
  const recurringExpenses = useFinanceStore((s) => s.recurringExpenses);

  const data = useMemo(() => {
    const accountSummaries = calculateAccountBalances(accounts, transactions);
    const netWorth = calculateNetWorth(accountSummaries, { assets, debts });
    const cashflow = calculateMonthlyCashflow(transactions, selectedMonth);
    const plannedIncome = calculatePlannedMonthlyIncome(incomeSources, selectedMonth);
    const mandatory = calculateMandatoryExpenses(recurringExpenses);
    const poolViews = calculatePoolBalances(pools, poolMovements);
    const poolTotals = summarizePoolTotals(poolViews);
    const activePoolViews = poolViews.filter((v) => v.pool.isActive);
    const totalGoalsSavedPaise = goals.reduce((s, g) => s + Math.max(0, g.currentAmountPaise), 0);

    const incomeBasis = cashflow.actualIncomePaise > 0 ? cashflow.actualIncomePaise : plannedIncome;
    const savingsRate =
      incomeBasis > 0 ? Math.round((Math.max(0, incomeBasis - cashflow.netExpensePaise) / incomeBasis) * 100) : 0;

    const insights = generateFinancialInsights({
      liquidAssetsPaise: netWorth.liquidAssetsPaise,
      monthlyIncomePaise: incomeBasis,
      monthlyExpensePaise: cashflow.netExpensePaise,
      monthlyMandatoryPaise: mandatory,
      monthlyInvestedPaise: cashflow.investmentPaise,
      poolViews,
      debts,
      recurringExpenses,
      recoveryPlans,
      transactions,
      selectedMonth,
    });

    const isFreshSetup =
      netWorth.totalAssetsPaise === 0 &&
      netWorth.totalLiabilitiesPaise === 0 &&
      transactions.length === 0;

    return {
      netWorth,
      cashflow,
      plannedIncome,
      incomeBasis,
      mandatory,
      poolTotals,
      activePoolViews,
      totalGoalsSavedPaise,
      savingsRate,
      insights,
      isFreshSetup,
      unassignedPaise: netWorth.liquidAssetsPaise - poolTotals.totalAllocatedPaise - totalGoalsSavedPaise,
    };
  }, [
    accounts,
    transactions,
    assets,
    debts,
    goals,
    pools,
    poolMovements,
    recoveryPlans,
    incomeSources,
    recurringExpenses,
    selectedMonth,
  ]);

  const pendingItems = useMemo(() => {
    const logged = new Set(
      transactions
        .filter((tx) => tx.occurredAt.startsWith(selectedMonth))
        .map((tx) => `${tx.type}:${tx.description.trim().toLowerCase()}`)
    );
    const items: {
      id: string;
      label: string;
      amountPaise: number;
      type: 'income' | 'expense';
      categoryId: string;
      accountId: string | null;
      subtitle: string;
    }[] = [];

    for (const src of incomeSources) {
      if (!src.isActive || !isMonthInRange(selectedMonth, src.effectiveFromMonth, src.effectiveToMonth)) continue;
      if (logged.has(`income:${src.name.trim().toLowerCase()}`)) continue;
      items.push({
        id: `due_inc_${src.id}`,
        label: src.name,
        amountPaise: src.expectedTakeHomePaise,
        type: 'income',
        categoryId: src.kind === 'stipend' ? 'cat_stipend' : src.kind === 'bonus' ? 'cat_bonus' : 'cat_salary',
        accountId: src.accountId,
        subtitle: `Expected · Day ${src.creditDayOfMonth}`,
      });
    }
    for (const rec of recurringExpenses) {
      if (!rec.isActive || rec.frequency === 'one_time') continue;
      if (logged.has(`expense:${rec.name.trim().toLowerCase()}`)) continue;
      items.push({
        id: `due_rec_${rec.id}`,
        label: rec.name,
        amountPaise: rec.amountPaise,
        type: 'expense',
        categoryId: rec.categoryId,
        accountId: rec.accountId,
        subtitle: `${rec.frequency} · Day ${rec.dueDayOfMonth}`,
      });
    }
    return items.slice(0, 5);
  }, [transactions, incomeSources, recurringExpenses, selectedMonth]);

  const recentTx = transactions.slice(0, 4);

  return (
    <View style={[styles.root, { backgroundColor: colors.background }]}>
      <ScrollView ref={scrollRef} contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        {/* Calm Segmented Switch */}
        <View style={[styles.segment, { backgroundColor: colors.surfaceSubtle }]}>
          {(
            [
              { key: 'global', label: 'Global' },
              { key: 'monthly', label: 'Monthly' },
            ] as const
          ).map((t) => {
            const active = viewMode === t.key;
            return (
              <Pressable
                key={t.key}
                onPress={() => setViewMode(t.key)}
                style={[
                  styles.segBtn,
                  active && { backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1 },
                ]}
              >
                <Text
                  style={{
                    fontSize: FONT_SIZE.sm,
                    fontWeight: '700',
                    color: active ? colors.textPrimary : colors.textMuted,
                  }}
                >
                  {t.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {/* Onboarding prompt when truly empty */}
        {data.isFreshSetup ? (
          <Card style={{ marginBottom: SPACING.md, backgroundColor: colors.accentSoft, borderColor: colors.accent + '40' }}>
            <Text style={[styles.cardTitle, { color: colors.accent }]}>Set up Vault in 2 minutes</Text>
            <Text style={[styles.body, { color: colors.textSecondary, marginTop: 4 }]}>
              Enter the money you already have, configure your income, and let Vault organise everything into pools.
            </Text>
            <View style={styles.setupRow}>
              <Pressable
                onPress={() => router.push('/money')}
                style={[styles.setupChip, { backgroundColor: colors.surface }]}
              >
                <Ionicons name="wallet-outline" size={16} color={colors.accent} />
                <Text style={[styles.setupChipText, { color: colors.textPrimary }]}>1. Enter Balances</Text>
              </Pressable>
              <Pressable
                onPress={() => router.push('/income')}
                style={[styles.setupChip, { backgroundColor: colors.surface }]}
              >
                <Ionicons name="trending-up-outline" size={16} color={colors.accent} />
                <Text style={[styles.setupChipText, { color: colors.textPrimary }]}>2. Add Income</Text>
              </Pressable>
            </View>
          </Card>
        ) : null}

        {viewMode === 'global' ? (
          <>
            {/* Hero Net Worth Position */}
            <View style={styles.heroBlock}>
              <Text style={[styles.heroLabel, { color: colors.textMuted }]}>NET WORTH</Text>
              <Text style={[styles.heroAmount, { color: colors.textPrimary }]}>
                {formatPaise(data.netWorth.netWorthPaise)}
              </Text>
              <View style={styles.heroSubRow}>
                <Text style={[styles.heroSub, { color: colors.income }]}>
                  Assets {formatPaise(data.netWorth.totalAssetsPaise)}
                </Text>
                <Text style={[styles.heroDot, { color: colors.textMuted }]}>·</Text>
                <Text style={[styles.heroSub, { color: data.netWorth.totalLiabilitiesPaise > 0 ? colors.expense : colors.textMuted }]}>
                  Liabilities {formatPaise(data.netWorth.totalLiabilitiesPaise)}
                </Text>
              </View>
            </View>

            {/* Key Actual Position Metrics */}
            <View style={styles.grid}>
              <Card style={styles.tile} onPress={() => router.push('/money')}>
                <Text style={[styles.tileLabel, { color: colors.textMuted }]}>Liquid Cash</Text>
                <Text style={[styles.tileVal, { color: colors.textPrimary }]}>
                  {formatPaise(data.netWorth.liquidAssetsPaise)}
                </Text>
                <Text style={[styles.tileSub, { color: colors.textMuted }]}>
                  {data.unassignedPaise > 0
                    ? `${formatPaise(data.unassignedPaise)} unassigned`
                    : 'All assigned'}
                </Text>
              </Card>
              <Card style={styles.tile} onPress={() => router.push('/assets')}>
                <Text style={[styles.tileLabel, { color: colors.textMuted }]}>Investments</Text>
                <Text style={[styles.tileVal, { color: colors.investment }]}>
                  {formatPaise(data.netWorth.investmentAssetsPaise)}
                </Text>
                <Text style={[styles.tileSub, { color: colors.textMuted }]}>Actual assets</Text>
              </Card>
            </View>

            {/* Pool Allocation Summary (Layer B) — sums EXACTLY to Liquid Cash */}
            <SectionHeader title="Your Money Pools" actionLabel="Manage" onAction={() => router.push('/money')} />
            <Card style={{ padding: 0, overflow: 'hidden' }}>
              {data.activePoolViews.map(({ pool, balancePaise }, idx) => (
                <View
                  key={pool.id}
                  style={[styles.listRow, idx > 0 && { borderTopWidth: 1, borderTopColor: colors.border }]}
                >
                  <View style={styles.rowLeft}>
                    <Ionicons
                      name={pool.icon as keyof typeof Ionicons.glyphMap}
                      size={18}
                      color={pool.color}
                    />
                    <Text style={[styles.rowLabel, { color: colors.textPrimary }]}>{pool.name}</Text>
                  </View>
                  <Text
                    style={[
                      styles.rowVal,
                      { color: balancePaise < 0 ? colors.expense : colors.textPrimary },
                    ]}
                  >
                    {formatPaise(balancePaise)}
                  </Text>
                </View>
              ))}
              {data.totalGoalsSavedPaise > 0 ? (
                <Pressable onPress={() => router.push('/goals')} style={[styles.listRow, { borderTopWidth: 1, borderTopColor: colors.border }]}>
                  <View style={styles.rowLeft}>
                    <Ionicons name="flag" size={18} color={colors.accent} />
                    <Text style={[styles.rowLabel, { color: colors.textPrimary }]}>Goals Saved</Text>
                  </View>
                  <Text style={[styles.rowVal, { color: colors.accent }]}>
                    {formatPaise(data.totalGoalsSavedPaise)}
                  </Text>
                </Pressable>
              ) : null}
              <View style={[styles.listRow, { borderTopWidth: 1, borderTopColor: colors.border }]}>
                <View style={styles.rowLeft}>
                  <Ionicons name="help-circle-outline" size={18} color={colors.textMuted} />
                  <Text style={[styles.rowLabel, { color: colors.textSecondary }]}>Unassigned</Text>
                </View>
                <Text
                  style={[
                    styles.rowVal,
                    { color: data.unassignedPaise < 0 ? colors.expense : colors.textSecondary },
                  ]}
                >
                  {formatPaise(data.unassignedPaise)}
                </Text>
              </View>
              <View
                style={[
                  styles.listRow,
                  {
                    borderTopWidth: 1,
                    borderTopColor: colors.borderStrong,
                    backgroundColor: colors.surfaceSubtle,
                  },
                ]}
              >
                <Text style={[styles.rowLabel, { color: colors.textPrimary, fontWeight: '700' }]}>
                  Total Liquid Cash
                </Text>
                <Text style={[styles.rowVal, { color: colors.accent, fontWeight: '800' }]}>
                  {formatPaise(data.poolTotals.totalAllocatedPaise + data.totalGoalsSavedPaise + data.unassignedPaise)}
                </Text>
              </View>
            </Card>

            {/* Liabilities & Receivables Breakdown */}
            {data.netWorth.cardLiabilitiesPaise > 0 ||
            data.netWorth.debtLiabilitiesPaise > 0 ||
            data.netWorth.receivablesPaise > 0 ? (
              <>
                <SectionHeader title="Liabilities & Receivables" />
                <Card style={{ padding: 0, overflow: 'hidden' }}>
                  {data.netWorth.cardLiabilitiesPaise > 0 ? (
                    <Pressable onPress={() => router.push('/money')} style={styles.listRow}>
                      <View style={styles.rowLeft}>
                        <Ionicons name="card-outline" size={18} color={colors.expense} />
                        <Text style={[styles.rowLabel, { color: colors.textPrimary }]}>
                          Credit Cards Due
                        </Text>
                      </View>
                      <Text style={[styles.rowVal, { color: colors.expense }]}>
                        {formatPaise(data.netWorth.cardLiabilitiesPaise)}
                      </Text>
                    </Pressable>
                  ) : null}
                  {data.netWorth.debtLiabilitiesPaise > 0 ? (
                    <Pressable
                      onPress={() => router.push('/debts')}
                      style={[
                        styles.listRow,
                        data.netWorth.cardLiabilitiesPaise > 0 && {
                          borderTopWidth: 1,
                          borderTopColor: colors.border,
                        },
                      ]}
                    >
                      <View style={styles.rowLeft}>
                        <Ionicons name="people-outline" size={18} color={colors.expense} />
                        <Text style={[styles.rowLabel, { color: colors.textPrimary }]}>
                          Debts I Owe
                        </Text>
                      </View>
                      <Text style={[styles.rowVal, { color: colors.expense }]}>
                        {formatPaise(data.netWorth.debtLiabilitiesPaise)}
                      </Text>
                    </Pressable>
                  ) : null}
                  {data.netWorth.totalLiabilitiesPaise > 0 ? (
                    <View
                      style={[
                        styles.listRow,
                        {
                          borderTopWidth: 1,
                          borderTopColor: colors.borderStrong,
                          backgroundColor: colors.surfaceSubtle,
                        },
                      ]}
                    >
                      <Text style={[styles.rowLabel, { color: colors.textPrimary, fontWeight: '700' }]}>
                        Total Liabilities
                      </Text>
                      <Text style={[styles.rowVal, { color: colors.expense, fontWeight: '800' }]}>
                        {formatPaise(data.netWorth.totalLiabilitiesPaise)}
                      </Text>
                    </View>
                  ) : null}
                  {data.netWorth.receivablesPaise > 0 ? (
                    <Pressable
                      onPress={() => router.push('/debts')}
                      style={[
                        styles.listRow,
                        data.netWorth.totalLiabilitiesPaise > 0 && {
                          borderTopWidth: 1,
                          borderTopColor: colors.border,
                        },
                      ]}
                    >
                      <View style={styles.rowLeft}>
                        <Ionicons name="arrow-down-circle-outline" size={18} color={colors.income} />
                        <Text style={[styles.rowLabel, { color: colors.textPrimary }]}>
                          Owed to Me (Asset)
                        </Text>
                      </View>
                      <Text style={[styles.rowVal, { color: colors.income }]}>
                        +{formatPaise(data.netWorth.receivablesPaise)}
                      </Text>
                    </Pressable>
                  ) : null}
                </Card>
              </>
            ) : null}
          </>
        ) : (
          <>
            {/* Month Switcher */}
            <View style={styles.monthRow}>
              <Pressable
                onPress={() => setSelectedMonth(shiftMonth(selectedMonth, -1))}
                style={[styles.monthBtn, { backgroundColor: colors.surface, borderColor: colors.border }]}
              >
                <Ionicons name="chevron-back" size={18} color={colors.textPrimary} />
              </Pressable>
              <Text style={[styles.monthText, { color: colors.textPrimary }]}>
                {formatMonthLabel(selectedMonth)}
              </Text>
              <Pressable
                onPress={() => setSelectedMonth(shiftMonth(selectedMonth, 1))}
                style={[styles.monthBtn, { backgroundColor: colors.surface, borderColor: colors.border }]}
              >
                <Ionicons name="chevron-forward" size={18} color={colors.textPrimary} />
              </Pressable>
            </View>

            <View style={styles.grid}>
              <Card style={styles.tile}>
                <Text style={[styles.tileLabel, { color: colors.textMuted }]}>Income</Text>
                <Text style={[styles.tileVal, { color: colors.income }]}>
                  {formatPaise(data.cashflow.actualIncomePaise)}
                </Text>
                <Text style={[styles.tileSub, { color: colors.textMuted }]}>
                  Planned: {formatPaise(data.plannedIncome, { compact: true })}
                </Text>
              </Card>
              <Card style={styles.tile}>
                <Text style={[styles.tileLabel, { color: colors.textMuted }]}>Spent (Net)</Text>
                <Text style={[styles.tileVal, { color: colors.expense }]}>
                  {formatPaise(data.cashflow.netExpensePaise)}
                </Text>
                <Text style={[styles.tileSub, { color: colors.textMuted }]}>
                  Savings rate {data.savingsRate}%
                </Text>
              </Card>
            </View>

            <View style={styles.grid}>
              <Card style={styles.tile}>
                <Text style={[styles.tileLabel, { color: colors.textMuted }]}>Bills Reserved</Text>
                <Text style={[styles.tileVal, { color: colors.textPrimary }]}>
                  {formatPaise(data.mandatory)}
                </Text>
                <Text style={[styles.tileSub, { color: colors.textMuted }]}>Essential obligations</Text>
              </Card>
              <Card style={styles.tile}>
                <Text style={[styles.tileLabel, { color: colors.textMuted }]}>Invested</Text>
                <Text style={[styles.tileVal, { color: colors.investment }]}>
                  {formatPaise(data.cashflow.investmentPaise)}
                </Text>
                <Text style={[styles.tileSub, { color: colors.textMuted }]}>Actual contributions</Text>
              </Card>
            </View>

            {/* Due This Month */}
            {pendingItems.length > 0 ? (
              <>
                <SectionHeader title="Upcoming & Due" />
                <Card style={{ padding: 0, overflow: 'hidden' }}>
                  {pendingItems.map((item, idx) => (
                    <View
                      key={item.id}
                      style={[styles.listRow, idx > 0 && { borderTopWidth: 1, borderTopColor: colors.border }]}
                    >
                      <View style={{ flex: 1 }}>
                        <Text style={[styles.rowLabel, { color: colors.textPrimary }]}>{item.label}</Text>
                        <Text style={[styles.tileSub, { color: colors.textMuted }]}>
                          {item.subtitle} · {formatPaise(item.amountPaise)}
                        </Text>
                      </View>
                      <Pressable
                        onPress={() => {
                          setSelectedPreset({
                            id: item.id,
                            label: item.label,
                            amountPaise: item.amountPaise,
                            categoryId: item.categoryId,
                            accountId: item.accountId,
                            type: item.type,
                            icon: item.type === 'income' ? 'arrow-down-circle-outline' : 'repeat-outline',
                          });
                          setQuickAddOpen(true);
                        }}
                        style={[styles.logPill, { backgroundColor: colors.accentSoft }]}
                      >
                        <Text style={[styles.logPillText, { color: colors.accent }]}>Log</Text>
                      </Pressable>
                    </View>
                  ))}
                </Card>
              </>
            ) : null}
          </>
        )}

        {/* Layer C: Contextual Intelligence */}
        {data.insights.length > 0 ? (
          <>
            <SectionHeader title="Insights" />
            {data.insights.map((ins) => {
              const tone =
                ins.severity === 'positive'
                  ? { color: colors.income, bg: colors.incomeSoft }
                  : ins.severity === 'warning'
                    ? { color: colors.warning, bg: colors.warningSoft }
                    : { color: colors.info, bg: colors.infoSoft };
              return (
                <Card
                  key={ins.id}
                  onPress={ins.route ? () => router.push(ins.route as never) : undefined}
                  style={{ marginBottom: SPACING.sm, padding: SPACING.md }}
                >
                  <View style={styles.insightRow}>
                    <View style={[styles.insightIcon, { backgroundColor: tone.bg }]}>
                      <Ionicons name={ins.icon as keyof typeof Ionicons.glyphMap} size={18} color={tone.color} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.rowLabel, { color: colors.textPrimary }]}>{ins.title}</Text>
                      <Text style={[styles.insightDetail, { color: colors.textSecondary }]}>{ins.detail}</Text>
                    </View>
                    {ins.route ? (
                      <Ionicons name="chevron-forward" size={16} color={colors.textMuted} />
                    ) : null}
                  </View>
                </Card>
              );
            })}
          </>
        ) : null}

        {/* Recent Activity */}
        {recentTx.length > 0 ? (
          <>
            <SectionHeader
              title="Recent Activity"
              actionLabel="See all"
              onAction={() => router.push('/transactions')}
            />
            <Card style={{ padding: 0, overflow: 'hidden' }}>
              {recentTx.map((tx, idx) => {
                const cat = categories.find((c) => c.id === tx.categoryId);
                const isPos = tx.type === 'income' || tx.type === 'refund' || tx.type === 'borrow' || (tx.type === 'repayment' && tx.amountPaise > 0);
                const isNeutral = tx.type === 'transfer';
                return (
                  <View
                    key={tx.id}
                    style={[styles.listRow, idx > 0 && { borderTopWidth: 1, borderTopColor: colors.border }]}
                  >
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.rowLabel, { color: colors.textPrimary }]} numberOfLines={1}>
                        {tx.description}
                      </Text>
                      <Text style={[styles.tileSub, { color: colors.textMuted }]}>
                        {cat?.name ?? tx.type} · {formatShortDate(tx.occurredAt)}
                      </Text>
                    </View>
                    <Text
                      style={[
                        styles.rowVal,
                        { color: isNeutral ? colors.textSecondary : isPos ? colors.income : colors.textPrimary },
                      ]}
                    >
                      {isNeutral ? formatPaise(tx.amountPaise) : `${isPos ? '+' : '-'}${formatPaise(Math.abs(tx.amountPaise))}`}
                    </Text>
                  </View>
                );
              })}
            </Card>
          </>
        ) : null}

        <View style={{ height: 92 }} />
      </ScrollView>

      <Pressable
        onPress={() => {
          setSelectedPreset(null);
          setQuickAddOpen(true);
        }}
        style={[styles.fab, { backgroundColor: colors.accent }]}
      >
        <Ionicons name="add" size={28} color={colors.textInverse} />
      </Pressable>

      <QuickAddModal
        visible={quickAddOpen}
        initialPreset={selectedPreset}
        onClose={() => {
          setQuickAddOpen(false);
          setSelectedPreset(null);
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scroll: { paddingHorizontal: SPACING.lg, paddingTop: SPACING.sm },
  segment: { flexDirection: 'row', borderRadius: RADIUS.md, padding: 3, marginBottom: SPACING.lg },
  segBtn: { flex: 1, paddingVertical: 8, borderRadius: RADIUS.sm, alignItems: 'center' },
  heroBlock: { paddingVertical: SPACING.sm, marginBottom: SPACING.lg },
  heroLabel: { fontSize: FONT_SIZE.xs, fontWeight: '700', letterSpacing: 1 },
  heroAmount: { fontSize: 38, fontWeight: '800', letterSpacing: -1, marginTop: 4 },
  heroSubRow: { flexDirection: 'row', alignItems: 'center', gap: SPACING.sm, marginTop: 4 },
  heroSub: { fontSize: FONT_SIZE.sm, fontWeight: '600' },
  heroDot: { fontSize: FONT_SIZE.sm },
  grid: { flexDirection: 'row', gap: SPACING.md, marginBottom: SPACING.md },
  tile: { flex: 1, padding: SPACING.md },
  tileLabel: { fontSize: FONT_SIZE.xs, fontWeight: '600' },
  tileVal: { fontSize: FONT_SIZE.xl, fontWeight: '700', marginTop: 4, letterSpacing: -0.3 },
  tileSub: { fontSize: FONT_SIZE.xs, marginTop: 2 },
  listRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: SPACING.md, gap: SPACING.md },
  rowLeft: { flexDirection: 'row', alignItems: 'center', gap: SPACING.sm },
  rowLabel: { fontSize: FONT_SIZE.md, fontWeight: '600' },
  rowVal: { fontSize: FONT_SIZE.md, fontWeight: '700' },
  cardTitle: { fontSize: FONT_SIZE.md, fontWeight: '700' },
  body: { fontSize: FONT_SIZE.sm, lineHeight: 20 },
  setupRow: { flexDirection: 'row', gap: SPACING.sm, marginTop: SPACING.md },
  setupChip: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: SPACING.sm, borderRadius: RADIUS.md },
  setupChipText: { fontSize: FONT_SIZE.xs, fontWeight: '700' },
  monthRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: SPACING.md },
  monthBtn: { width: 36, height: 36, borderRadius: RADIUS.md, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  monthText: { fontSize: FONT_SIZE.md, fontWeight: '700' },
  logPill: { paddingHorizontal: SPACING.md, paddingVertical: 6, borderRadius: RADIUS.pill },
  logPillText: { fontSize: FONT_SIZE.xs, fontWeight: '700' },
  insightRow: { flexDirection: 'row', alignItems: 'center', gap: SPACING.md },
  insightIcon: { width: 36, height: 36, borderRadius: RADIUS.md, alignItems: 'center', justifyContent: 'center' },
  insightDetail: { fontSize: FONT_SIZE.xs, marginTop: 2, lineHeight: 17 },
  fab: { position: 'absolute', right: SPACING.xl, bottom: SPACING.xl, width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center', elevation: 4 },
});
