import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AllocationBar } from '../../design/components/AllocationBar';
import { HeroBackdrop } from '../../design/components/HeroBackdrop';
import {
  Divider,
  EmptyState,
  PoolBadge,
  ProgressBar,
  StatusPill,
  SurfaceGroup,
} from '../../design/components/Primitives';
import { SplitAmount } from '../../design/components/SplitAmount';
import { useTheme } from '../../design/theme';
import { FONT, hexWithAlpha, RADIUS, SHADOW, SPACE, TYPE } from '../../design/tokens';
import { ROLLOVER_POLICY_META } from '../../domain/constants';
import { getCurrentMonthKey } from '../../domain/dates';
import { computeLedgerSnapshot } from '../../domain/ledger';
import { formatBasisPoints, formatPaise } from '../../domain/money';
import { useVaultStore } from '../../state/useVaultStore';

export default function PoolsScreen() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const data = useVaultStore((s) => s.data);
  const [showArchived, setShowArchived] = useState(false);
  const currentMonth = getCurrentMonthKey();

  const snapshot = useMemo(
    () => computeLedgerSnapshot(data.pools, data.transactions, data.transfers),
    [data.pools, data.transactions, data.transfers]
  );

  const activePools = useMemo(
    () => snapshot.poolBalances.filter((pb) => !pb.pool.isArchived),
    [snapshot.poolBalances]
  );
  const archivedPools = useMemo(
    () => snapshot.poolBalances.filter((pb) => pb.pool.isArchived),
    [snapshot.poolBalances]
  );

  const monthSpendByPool = useMemo(() => {
    const m = new Map<string, number>();
    for (const tx of data.transactions) {
      if (tx.isDeleted || tx.type !== 'expense' || !tx.occurredDate.startsWith(currentMonth) || !tx.poolId) continue;
      m.set(tx.poolId, (m.get(tx.poolId) ?? 0) + tx.amountPaise);
    }
    return m;
  }, [data.transactions, currentMonth]);

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScrollView
        contentContainerStyle={{ paddingBottom: Math.max(112, insets.bottom + 98) }}
        showsVerticalScrollIndicator={false}
      >
        <HeroBackdrop borderRadius={32}>
          <View style={[styles.heroInner, { paddingTop: Math.max(18, insets.top + 10) }]}>
            <View style={styles.heroHeader}>
              <Text style={styles.heroTitle}>Pools</Text>
              <Pressable
                onPress={() => router.push('/pool/edit')}
                style={[styles.newPill, { backgroundColor: '#FFFFFF' }]}
                accessibilityLabel="Create new pool"
              >
                <Ionicons name="add" size={16} color={colors.heroTop} />
                <Text style={[TYPE.label, { color: colors.heroTop }]}>New pool</Text>
              </Pressable>
            </View>

            <View style={{ marginTop: SPACE.lg, gap: 4 }}>
              <Text style={styles.heroLabel}>Allocated across {activePools.length} pools</Text>
              <SplitAmount
                amountPaise={snapshot.totalAllocatedPaise}
                size={38}
                color="#FFFFFF"
                mutedColor={colors.heroTextMuted}
              />
            </View>

            <View style={{ marginTop: SPACE.md, gap: 10 }}>
              <AllocationBar
                totalBalancePaise={snapshot.totalBalancePaise}
                unallocatedBalancePaise={snapshot.unallocatedBalancePaise}
                poolBalances={activePools}
                height={7}
              />
              <View style={styles.heroFooterRow}>
                <Text style={styles.heroSubMeta}>
                  {formatPaise(snapshot.unallocatedBalancePaise)} unallocated
                </Text>
                <Pressable onPress={() => router.push('/flow/allocate')}>
                  <Text style={styles.heroActionLink}>Allocate →</Text>
                </Pressable>
              </View>
            </View>
          </View>
        </HeroBackdrop>

        <View style={styles.body}>
          {/* CashPilot-style Month-End Review Card */}
          <View style={[styles.calloutCard, { backgroundColor: colors.calloutBg }]}>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={[TYPE.caption, { color: colors.calloutText, fontFamily: FONT.bold, opacity: 0.75 }]}>
                ✦ Rollover control
              </Text>
              <Text style={[TYPE.headline, { color: colors.calloutText, fontSize: 16 }]}>
                Month-End Review
              </Text>
            </View>
            <Pressable
              onPress={() => router.push('/flow/month-review')}
              style={[styles.calloutBtn, SHADOW.soft, { backgroundColor: colors.calloutBtnBg }]}
            >
              <Text style={[TYPE.label, { color: colors.calloutBtnText }]}>Review</Text>
            </Pressable>
          </View>

          {/* 2-Column Bento Pool Grid */}
          {activePools.length === 0 ? (
            <EmptyState
              icon="layers-outline"
              title="No active pools"
              message="Create purpose pools like Savings, Bills, or Lifestyle to organize your rupees."
              actionLabel="Create pool"
              onAction={() => router.push('/pool/edit')}
            />
          ) : (
            <View style={styles.bentoGrid}>
              {activePools.map((pb) => {
                const spent = monthSpendByPool.get(pb.pool.id) ?? 0;
                const policy = ROLLOVER_POLICY_META[pb.pool.rolloverPolicy];
                const suggestion =
                  pb.pool.suggestedAllocationMode === 'percentage' && pb.pool.suggestedAllocationValue > 0
                    ? formatBasisPoints(pb.pool.suggestedAllocationValue)
                    : pb.pool.suggestedAllocationMode === 'fixed' && pb.pool.suggestedAllocationValue > 0
                      ? formatPaise(pb.pool.suggestedAllocationValue)
                      : null;

                return (
                  <Pressable
                    key={pb.pool.id}
                    onPress={() => router.push(`/pool/${pb.pool.id}`)}
                    style={({ pressed }) => [
                      styles.bentoTile,
                      {
                        backgroundColor: colors.surface,
                        borderColor: colors.border,
                        opacity: pressed ? 0.86 : 1,
                        transform: [{ scale: pressed ? 0.98 : 1 }],
                      },
                    ]}
                  >
                    <View style={styles.bentoTop}>
                      <View
                        style={[
                          styles.bentoIconWrap,
                          { backgroundColor: hexWithAlpha(pb.pool.color, '1A') },
                        ]}
                      >
                        <Ionicons
                          name={pb.pool.icon as keyof typeof Ionicons.glyphMap}
                          size={18}
                          color={pb.pool.color}
                        />
                      </View>
                      {suggestion ? (
                        <View style={[styles.rulePill, { backgroundColor: colors.surfaceTonal }]}>
                          <Text style={[TYPE.caption, TYPE.tabular, { color: colors.textSecondary, fontSize: 10, fontFamily: FONT.bold }]}>
                            {suggestion}
                          </Text>
                        </View>
                      ) : null}
                    </View>

                    <View style={{ gap: 2 }}>
                      <Text style={[TYPE.label, { color: colors.textSecondary }]} numberOfLines={1}>
                        {pb.pool.name}
                      </Text>
                      <SplitAmount
                        amountPaise={pb.availableBalancePaise}
                        size={24}
                        color={pb.availableBalancePaise < 0 ? colors.expense : colors.textPrimary}
                        mutedColor={colors.textMuted}
                        showDecimals={false}
                      />
                    </View>

                    {pb.pool.targetBalancePaise ? (
                      <View style={{ gap: 4 }}>
                        <ProgressBar
                          progress={pb.availableBalancePaise / pb.pool.targetBalancePaise}
                          color={pb.pool.color}
                          height={4}
                        />
                        <Text style={[TYPE.caption, TYPE.tabular, { color: colors.textMuted, fontSize: 11 }]}>
                          Target {formatPaise(pb.pool.targetBalancePaise)}
                        </Text>
                      </View>
                    ) : (
                      <Text style={[TYPE.caption, { color: colors.textMuted, fontSize: 11 }]} numberOfLines={1}>
                        {spent > 0 ? `−${formatPaise(spent)} spent` : policy.shortLabel}
                      </Text>
                    )}

                    <StatusPill label={policy.shortLabel} tone="neutral" />
                  </Pressable>
                );
              })}
            </View>
          )}

          {/* Archived pools */}
          {archivedPools.length > 0 ? (
            <View>
              <Pressable
                onPress={() => setShowArchived((v) => !v)}
                style={styles.archiveToggle}
              >
                <Text style={[TYPE.eyebrow, { color: colors.textMuted }]}>
                  ARCHIVED ({archivedPools.length})
                </Text>
                <Ionicons
                  name={showArchived ? 'chevron-up' : 'chevron-down'}
                  size={16}
                  color={colors.textMuted}
                />
              </Pressable>
              {showArchived ? (
                <SurfaceGroup style={{ borderRadius: RADIUS.lg }}>
                  {archivedPools.map((pb, idx) => (
                    <React.Fragment key={pb.pool.id}>
                      {idx > 0 ? <Divider inset={68} /> : null}
                      <Pressable
                        onPress={() => router.push(`/pool/${pb.pool.id}`)}
                        style={styles.archivedRow}
                      >
                        <PoolBadge icon={pb.pool.icon} color={pb.pool.color} size={38} />
                        <View style={{ flex: 1 }}>
                          <Text style={[TYPE.headline, { color: colors.textSecondary, fontSize: 15 }]}>
                            {pb.pool.name}
                          </Text>
                          <Text style={[TYPE.caption, { color: colors.textMuted }]}>
                            History preserved
                          </Text>
                        </View>
                        <Text style={[TYPE.headline, TYPE.tabular, { color: colors.textSecondary, fontSize: 15 }]}>
                          {formatPaise(pb.availableBalancePaise)}
                        </Text>
                      </Pressable>
                    </React.Fragment>
                  ))}
                </SurfaceGroup>
              ) : null}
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
    paddingBottom: SPACE.xl,
  },
  heroHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  heroTitle: {
    fontFamily: FONT.bold,
    color: '#FFFFFF',
    fontSize: 28,
    letterSpacing: -0.7,
  },
  newPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 14,
    height: 36,
    borderRadius: RADIUS.pill,
  },
  heroLabel: {
    fontFamily: FONT.medium,
    color: 'rgba(255,255,255,0.7)',
    fontSize: 13,
  },
  heroFooterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  heroSubMeta: {
    fontFamily: FONT.medium,
    color: 'rgba(255,255,255,0.8)',
    fontSize: 12,
    fontVariant: ['tabular-nums'],
  },
  heroActionLink: {
    fontFamily: FONT.bold,
    color: '#FFFFFF',
    fontSize: 12,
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
  },
  bentoIconWrap: {
    width: 36,
    height: 36,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rulePill: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: RADIUS.pill,
  },
  archiveToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 6,
  },
  archivedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: SPACE.lg,
    paddingVertical: 14,
    gap: 12,
  },
});
