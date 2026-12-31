import { Ionicons } from '@expo/vector-icons';
import { safePush } from '../../utils/nav';
import React, { useMemo } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { selectHomeViewModel } from '../../application/selectors';
import { ActivityRow } from '../../design/components/ActivityRow';
import { AllocationBar } from '../../design/components/AllocationBar';
import { HeroAreaWave, HeroBackdrop } from '../../design/components/HeroBackdrop';
import {
  Divider,
  EmptyState,
  PoolBadge,
  ProgressBar,
  StatusPill,
  SurfaceGroup,
} from '../../design/components/Primitives';
import { SplitAmount } from '../../design/components/SplitAmount';
import { VaultLogo } from '../../design/components/VaultLogo';
import { useTheme } from '../../design/theme';
import { FONT, hexWithAlpha, RADIUS, SHADOW, SPACE, TYPE } from '../../design/tokens';
import { SETTING_KEYS } from '../../domain/constants';
import { formatMonthLabel, formatShortDate, getCurrentMonthKey } from '../../domain/dates';
import { computeMonthlyComparisonSeries } from '../../domain/insights';
import { formatPaise } from '../../domain/money';
import { useVaultStore } from '../../state/useVaultStore';

export default function HomeScreen() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const data = useVaultStore((s) => s.data);
  const setSetting = useVaultStore((s) => s.setSetting);
  const lockNow = useVaultStore((s) => s.lockNow);
  const pinEnabled = data.settings[SETTING_KEYS.PIN_LOCK_ENABLED] === 'true';
  const hidden = data.settings[SETTING_KEYS.PRIVACY_HIDDEN] === 'true';
  const currentMonth = getCurrentMonthKey();

  const money = (paise: number, opts?: Parameters<typeof formatPaise>[1]) =>
    hidden ? '₹•••••' : formatPaise(paise, opts);

  const vm = useMemo(() => selectHomeViewModel(data, undefined, currentMonth), [data, currentMonth]);
  const poolMap = useMemo(() => new Map(data.pools.map((p) => [p.id, p])), [data.pools]);
  const categoryMap = useMemo(() => new Map(data.categories.map((c) => [c.id, c])), [data.categories]);

  // Cumulative 6-month cash trend wave inside hero (always subtle & smooth)
  const waveValues = useMemo(() => {
    const series = computeMonthlyComparisonSeries(data.transactions, data.transfers, currentMonth, 6);
    let running = Math.max(0, vm.snapshot.totalBalancePaise - series.reduce((s, d) => s + d.incomePaise - d.expensePaise, 0));
    return series.map((pt) => {
      running = Math.max(0, running + pt.incomePaise - pt.expensePaise);
      return running;
    });
  }, [data.transactions, data.transfers, currentMonth, vm.snapshot.totalBalancePaise]);

  const monthSpendByPool = useMemo(() => {
    const m = new Map<string, number>();
    for (const tx of data.transactions) {
      if (tx.isDeleted || tx.type !== 'expense' || !tx.occurredDate.startsWith(currentMonth) || !tx.poolId) continue;
      m.set(tx.poolId, (m.get(tx.poolId) ?? 0) + tx.amountPaise);
    }
    return m;
  }, [data.transactions, currentMonth]);

  const debtSummary = useMemo(() => {
    let toTake = 0;
    let toGive = 0;
    let openCount = 0;
    for (const d of data.debts) {
      if (d.isSettled) continue;
      openCount += 1;
      const rem = Math.max(0, d.totalAmountPaise - d.paidAmountPaise);
      if (d.direction === 'owed_to_me') toTake += rem;
      else toGive += rem;
    }
    return { toTake, toGive, openCount };
  }, [data.debts]);

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScrollView
        contentContainerStyle={{ paddingBottom: Math.max(112, insets.bottom + 98) }}
        showsVerticalScrollIndicator={false}
      >
        {/* Editorial Emerald Hero Card */}
        <HeroBackdrop borderRadius={32}>
          <View style={[styles.heroInner, { paddingTop: Math.max(18, insets.top + 10) }]}>
            {/* Top Bar */}
            <View style={styles.heroTopBar}>
              <View style={styles.brandRow}>
                <View style={[styles.brandPill, { backgroundColor: colors.heroGlass, borderColor: colors.heroGlassBorder }]}>
                  <VaultLogo size={16} variant="mark" />
                  <Text style={styles.brandPillText}>Vault · {formatMonthLabel(currentMonth, 'short')}</Text>
                </View>
              </View>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <Pressable
                  onPress={() => void setSetting(SETTING_KEYS.PRIVACY_HIDDEN, String(!hidden))}
                  style={[styles.heroCircleBtn, { backgroundColor: colors.heroGlass, borderColor: colors.heroGlassBorder }]}
                  accessibilityLabel={hidden ? 'Show balances' : 'Hide balances'}
                >
                  <Ionicons name={hidden ? 'eye-off-outline' : 'eye-outline'} size={17} color="#FFFFFF" />
                </Pressable>
                {pinEnabled ? (
                  <Pressable
                    onPress={lockNow}
                    style={[styles.heroCircleBtn, { backgroundColor: colors.heroGlass, borderColor: colors.heroGlassBorder }]}
                    accessibilityLabel="Lock Vault"
                  >
                    <Ionicons name="lock-closed-outline" size={17} color="#FFFFFF" />
                  </Pressable>
                ) : null}
                <Pressable
                  onPress={() => safePush('/settings')}
                  style={[styles.heroCircleBtn, { backgroundColor: colors.heroGlass, borderColor: colors.heroGlassBorder }]}
                  accessibilityLabel="Settings"
                >
                  <Ionicons name="settings-outline" size={17} color="#FFFFFF" />
                </Pressable>
              </View>
            </View>

            {/* Hero Balance */}
            <View style={styles.heroBalanceBlock}>
              <Text style={styles.heroLabel}>Total balance</Text>
              {hidden ? (
                <Text style={[TYPE.display, { color: colors.heroText, fontSize: 42, lineHeight: 48 }]}>
                  ₹••••••
                </Text>
              ) : (
                <SplitAmount
                  amountPaise={vm.snapshot.totalBalancePaise}
                  size={42}
                  color={colors.heroText}
                  mutedColor={colors.heroTextMuted}
                  showDecimals
                />
              )}

              {/* Compact month flow pill */}
              <View style={styles.heroPillRow}>
                <View style={[styles.flowPill, { backgroundColor: colors.heroGlass }]}>
                  <Ionicons name="trending-up" size={12} color="#8DF2C4" />
                  <Text style={styles.flowPillText}>
                    {money(vm.monthCashflow.incomePaise)} in
                  </Text>
                </View>
                <View style={[styles.flowPill, { backgroundColor: colors.heroGlass }]}>
                  <Ionicons name="trending-down" size={12} color="#FFB4B4" />
                  <Text style={styles.flowPillText}>
                    {money(vm.monthCashflow.netExpensePaise)} spent
                  </Text>
                </View>
              </View>
            </View>

            {/* Subtle Organic Area Sparkline */}
            <View style={styles.waveWrap}>
              <HeroAreaWave values={waveValues} height={58} />
            </View>

            {/* Allocation Split Bar */}
            <View style={styles.heroSplitWrap}>
              <AllocationBar
                totalBalancePaise={vm.snapshot.totalBalancePaise}
                unallocatedBalancePaise={vm.snapshot.unallocatedBalancePaise}
                poolBalances={vm.activePoolBalances}
                height={6}
              />
              <View style={styles.heroSplitNums}>
                <Pressable onPress={() => safePush('/flow/allocate')}>
                  <Text style={styles.heroMiniLabel}>Unallocated</Text>
                  <Text style={styles.heroMiniVal}>{money(vm.snapshot.unallocatedBalancePaise)}</Text>
                </Pressable>
                <Pressable onPress={() => safePush('/(tabs)/pools')} style={{ alignItems: 'flex-end' }}>
                  <Text style={styles.heroMiniLabel}>In Pools</Text>
                  <Text style={styles.heroMiniVal}>{money(vm.snapshot.totalAllocatedPaise)}</Text>
                </Pressable>
              </View>
            </View>

            {/* Frosted Pill Action Bar */}
            <View style={styles.heroActions}>
              <Pressable
                onPress={() => safePush({ pathname: '/flow/entry', params: { type: 'income' } })}
                style={({ pressed }) => [
                  styles.heroPrimaryBtn,
                  { backgroundColor: colors.heroGlass, borderColor: colors.heroGlassBorder, opacity: pressed ? 0.78 : 1 },
                ]}
              >
                <Ionicons name="arrow-down-outline" size={16} color="#FFFFFF" />
                <Text style={styles.heroBtnText}>Income</Text>
              </Pressable>
              <Pressable
                onPress={() => safePush({ pathname: '/flow/entry', params: { type: 'expense' } })}
                style={({ pressed }) => [
                  styles.heroPrimaryBtn,
                  { backgroundColor: '#FFFFFF', borderColor: '#FFFFFF', opacity: pressed ? 0.85 : 1 },
                ]}
              >
                <Ionicons name="arrow-up-outline" size={16} color={colors.heroTop} />
                <Text style={[styles.heroBtnText, { color: colors.heroTop }]}>Expense</Text>
              </Pressable>
              <Pressable
                onPress={() => safePush('/flow/transfer')}
                style={({ pressed }) => [
                  styles.heroIconAction,
                  { backgroundColor: colors.heroGlass, borderColor: colors.heroGlassBorder, opacity: pressed ? 0.78 : 1 },
                ]}
                accessibilityLabel="Transfer between pools"
              >
                <Ionicons name="swap-horizontal-outline" size={18} color="#FFFFFF" />
              </Pressable>
            </View>
          </View>
        </HeroBackdrop>

        {/* Crisp Light Editorial Content Below */}
        <View style={styles.body}>
          {/* Fresh Install Prompt */}
          {vm.isFreshStart ? (
            <View style={[styles.calloutCard, { backgroundColor: colors.calloutBg }]}>
              <View style={{ flex: 1, gap: 4 }}>
                <Text style={[TYPE.caption, { color: colors.calloutText, fontFamily: FONT.bold, opacity: 0.75 }]}>
                  ✦ Welcome to Vault
                </Text>
                <Text style={[TYPE.headline, { color: colors.calloutText, fontSize: 17 }]}>
                  Record your first rupee to begin
                </Text>
              </View>
              <Pressable
                onPress={() => safePush({ pathname: '/flow/entry', params: { type: 'opening_balance' } })}
                style={[styles.calloutBtn, { backgroundColor: colors.calloutBtnBg }]}
              >
                <Text style={[TYPE.label, { color: colors.calloutBtnText }]}>Start</Text>
              </Pressable>
            </View>
          ) : null}

          {/* CashPilot-style Unallocated Highlight Card */}
          {!vm.isFreshStart && vm.snapshot.unallocatedBalancePaise > 0 ? (
            <View style={[styles.calloutCard, { backgroundColor: colors.calloutBg }]}>
              <View style={{ flex: 1, gap: 3 }}>
                <Text style={[TYPE.caption, { color: colors.calloutText, fontFamily: FONT.bold, opacity: 0.75 }]}>
                  ✦ Ready to assign
                </Text>
                <Text style={[TYPE.headline, TYPE.tabular, { color: colors.calloutText, fontSize: 17 }]}>
                  {money(vm.snapshot.unallocatedBalancePaise)} unallocated
                </Text>
              </View>
              <Pressable
                onPress={() => safePush('/flow/allocate')}
                style={[styles.calloutBtn, SHADOW.soft, { backgroundColor: colors.calloutBtnBg }]}
              >
                <Text style={[TYPE.label, { color: colors.calloutBtnText }]}>Allocate</Text>
              </Pressable>
            </View>
          ) : null}

          {/* Month-End Review Prompt */}
          {vm.previousUnreviewedMonth ? (
            <Pressable
              onPress={() =>
                safePush({ pathname: '/flow/month-review', params: { month: vm.previousUnreviewedMonth! } })
              }
              style={[styles.reviewBanner, { backgroundColor: colors.warningSoft }]}
            >
              <Ionicons name="calendar-outline" size={18} color={colors.warning} />
              <Text style={[TYPE.label, { color: colors.warning, flex: 1 }]}>
                Review {formatMonthLabel(vm.previousUnreviewedMonth)} rollover
              </Text>
              <Ionicons name="chevron-forward" size={16} color={colors.warning} />
            </Pressable>
          ) : null}

          {/* 2-Column Bento Pool Grid */}
          <View>
            <View style={styles.sectionHeader}>
              <Text style={[TYPE.titleMedium, { color: colors.textPrimary }]}>Pools</Text>
              <Pressable onPress={() => safePush('/(tabs)/pools')} hitSlop={8}>
                <Text style={[TYPE.label, { color: colors.textMuted }]}>View All</Text>
              </Pressable>
            </View>

            {vm.activePoolBalances.length === 0 ? (
              <EmptyState
                icon="layers-outline"
                title="No active pools"
                message="Create a pool to start setting money aside by purpose."
                actionLabel="Create pool"
                onAction={() => safePush('/pool/edit')}
              />
            ) : (
              <View style={styles.bentoGrid}>
                {vm.activePoolBalances.slice(0, 4).map((pb) => {
                  const spent = monthSpendByPool.get(pb.pool.id) ?? 0;
                  const progress = pb.pool.targetBalancePaise
                    ? pb.availableBalancePaise / pb.pool.targetBalancePaise
                    : null;

                  return (
                    <Pressable
                      key={pb.pool.id}
                      onPress={() => safePush(`/pool/${pb.pool.id}`)}
                      style={({ pressed }) => [
                        styles.bentoTile,
                        {
                          backgroundColor: colors.surface,
                          borderColor: colors.border,
                          opacity: pressed ? 0.85 : 1,
                          transform: [{ scale: pressed ? 0.98 : 1 }],
                        },
                      ]}
                    >
                      <View style={styles.bentoTop}>
                        <Text style={[TYPE.label, { color: colors.textSecondary, flex: 1 }]} numberOfLines={1}>
                          {pb.pool.name}
                        </Text>
                        <View
                          style={[
                            styles.bentoIconDot,
                            { backgroundColor: hexWithAlpha(pb.pool.color, '1A') },
                          ]}
                        >
                          <Ionicons
                            name={pb.pool.icon as keyof typeof Ionicons.glyphMap}
                            size={15}
                            color={pb.pool.color}
                          />
                        </View>
                      </View>

                      {hidden ? (
                        <Text style={[TYPE.titleMedium, { color: colors.textPrimary, fontSize: 22 }]}>
                          ₹••••
                        </Text>
                      ) : (
                        <SplitAmount
                          amountPaise={pb.availableBalancePaise}
                          size={23}
                          color={pb.availableBalancePaise < 0 ? colors.expense : colors.textPrimary}
                          mutedColor={colors.textMuted}
                          showDecimals={false}
                        />
                      )}

                      {progress !== null ? (
                        <View style={{ gap: 5, marginTop: 2 }}>
                          <ProgressBar progress={progress} color={pb.pool.color} height={4} />
                          <Text style={[TYPE.caption, TYPE.tabular, { color: colors.textMuted, fontSize: 11 }]}>
                            Goal {money(pb.pool.targetBalancePaise!)}
                          </Text>
                        </View>
                      ) : (
                        <Text style={[TYPE.caption, TYPE.tabular, { color: spent > 0 ? colors.expense : colors.textMuted, fontSize: 11 }]}>
                          {spent > 0 ? `↘ ${money(spent)} this mo` : 'No spend yet'}
                        </Text>
                      )}
                    </Pressable>
                  );
                })}
              </View>
            )}
          </View>

          {/* Upcoming Bills */}
          {vm.upcomingBills.length > 0 ? (
            <View>
              <View style={styles.sectionHeader}>
                <Text style={[TYPE.titleMedium, { color: colors.textPrimary }]}>
                  Upcoming Bills
                </Text>
                <Pressable onPress={() => safePush('/(tabs)/bills')} hitSlop={8}>
                  <Text style={[TYPE.label, { color: colors.textMuted }]}>View All</Text>
                </Pressable>
              </View>
              <SurfaceGroup style={{ borderRadius: RADIUS.lg }}>
                {vm.upcomingBills.map((v, idx) => {
                  const overdue = v.displayStatus === 'overdue';
                  return (
                    <React.Fragment key={v.instance.id}>
                      {idx > 0 ? <Divider inset={62} /> : null}
                      <Pressable
                        onPress={() => safePush(`/bill/${v.instance.id}`)}
                        style={({ pressed }) => [
                          styles.billRow,
                          { backgroundColor: pressed ? colors.surfacePressed : 'transparent' },
                        ]}
                      >
                        <PoolBadge
                          icon={overdue ? 'alert-circle-outline' : 'receipt-outline'}
                          color={overdue ? colors.warning : colors.accent}
                          size={40}
                        />
                        <View style={{ flex: 1, gap: 3 }}>
                          <Text style={[TYPE.headline, { color: colors.textPrimary, fontSize: 15 }]}>
                            {v.definition.name}
                          </Text>
                          <StatusPill
                            label={overdue ? 'Overdue' : `Due ${formatShortDate(v.instance.dueDate)}`}
                            tone={overdue ? 'warning' : 'neutral'}
                          />
                        </View>
                        <Text style={[TYPE.headline, TYPE.tabular, { color: colors.textPrimary, fontSize: 15 }]}>
                          {formatPaise(v.instance.expectedAmountPaise)}
                        </Text>
                      </Pressable>
                    </React.Fragment>
                  );
                })}
              </SurfaceGroup>
            </View>
          ) : null}

          {/* Open Debts Summary (only shown when active) */}
          {debtSummary.openCount > 0 ? (
            <Pressable
              onPress={() => safePush('/settings/debts')}
              style={[styles.reviewBanner, { backgroundColor: colors.surface, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border }]}
            >
              <PoolBadge icon="people-outline" color={colors.accent} size={36} />
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={[TYPE.label, { color: colors.textPrimary }]}>
                  Debts & IOUs ({debtSummary.openCount})
                </Text>
                <Text style={[TYPE.caption, TYPE.tabular, { color: colors.textSecondary }]}>
                  {debtSummary.toTake > 0 ? `Take ${money(debtSummary.toTake)}` : ''}
                  {debtSummary.toTake > 0 && debtSummary.toGive > 0 ? ' · ' : ''}
                  {debtSummary.toGive > 0 ? `Give ${money(debtSummary.toGive)}` : ''}
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={16} color={colors.textMuted} />
            </Pressable>
          ) : null}

          {/* Recent Transactions */}
          <View>
            <View style={styles.sectionHeader}>
              <Text style={[TYPE.titleMedium, { color: colors.textPrimary }]}>Recent Activity</Text>
              <Pressable onPress={() => safePush('/(tabs)/transactions')} hitSlop={8}>
                <Text style={[TYPE.label, { color: colors.textMuted }]}>View All</Text>
              </Pressable>
            </View>
            <SurfaceGroup style={{ borderRadius: RADIUS.lg }}>
              {vm.recentActivity.length === 0 ? (
                <View style={{ padding: SPACE.xl, alignItems: 'center' }}>
                  <Text style={[TYPE.body, { color: colors.textMuted }]}>
                    No entries recorded yet.
                  </Text>
                </View>
              ) : (
                vm.recentActivity.map((item, idx) => (
                  <React.Fragment key={item.id}>
                    {idx > 0 ? <Divider inset={68} /> : null}
                    <ActivityRow
                      item={item}
                      poolMap={poolMap}
                      categoryMap={categoryMap}
                      onPress={() => safePush('/(tabs)/transactions')}
                    />
                  </React.Fragment>
                ))
              )}
            </SurfaceGroup>
          </View>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  heroInner: {
    paddingHorizontal: SPACE.xl,
    paddingBottom: SPACE.xl,
  },
  heroTopBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  brandPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    height: 32,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
  },
  brandPillText: {
    fontFamily: FONT.semibold,
    color: '#FFFFFF',
    fontSize: 12,
    letterSpacing: 0.2,
  },
  heroCircleBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroBalanceBlock: {
    marginTop: SPACE.xl,
    gap: 4,
  },
  heroLabel: {
    fontFamily: FONT.medium,
    color: 'rgba(255,255,255,0.74)',
    fontSize: 13,
  },
  heroPillRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 8,
  },
  flowPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADIUS.pill,
  },
  flowPillText: {
    fontFamily: FONT.semibold,
    color: '#FFFFFF',
    fontSize: 12,
    fontVariant: ['tabular-nums'],
  },
  waveWrap: {
    marginTop: SPACE.sm,
    marginHorizontal: -SPACE.xl,
  },
  heroSplitWrap: {
    marginTop: SPACE.sm,
    gap: 8,
  },
  heroSplitNums: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  heroMiniLabel: {
    fontFamily: FONT.medium,
    color: 'rgba(255,255,255,0.65)',
    fontSize: 11,
  },
  heroMiniVal: {
    fontFamily: FONT.bold,
    color: '#FFFFFF',
    fontSize: 14,
    fontVariant: ['tabular-nums'],
    marginTop: 1,
  },
  heroActions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: SPACE.lg,
  },
  heroPrimaryBtn: {
    flex: 1,
    height: 46,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  heroIconAction: {
    width: 46,
    height: 46,
    borderRadius: 23,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroBtnText: {
    fontFamily: FONT.semibold,
    color: '#FFFFFF',
    fontSize: 14,
  },
  body: {
    paddingHorizontal: SPACE.xl,
    paddingTop: SPACE.xl,
    gap: SPACE.xl,
  },
  calloutCard: {
    borderRadius: RADIUS.lg,
    padding: SPACE.lg,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  calloutBtn: {
    paddingHorizontal: 16,
    height: 38,
    borderRadius: RADIUS.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  reviewBanner: {
    borderRadius: RADIUS.md,
    paddingHorizontal: SPACE.lg,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: SPACE.md,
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
    gap: 10,
  },
  bentoTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
  },
  bentoIconDot: {
    width: 30,
    height: 30,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  billRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: SPACE.lg,
    paddingVertical: 13,
    gap: 12,
  },
});
