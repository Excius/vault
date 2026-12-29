import { Ionicons } from '@expo/vector-icons';
import { safePush } from '../../utils/nav';
import { Stack, useLocalSearchParams } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { setPoolArchivedCommand } from '../../application/commands';
import { ActivityRow } from '../../design/components/ActivityRow';
import { showDialog } from '../../design/components/ConfirmDialog';
import {
  Divider,
  FilterChip,
  PoolBadge,
  PrimaryButton,
  ProgressBar,
  SectionLabel,
  StatusPill,
  SurfaceGroup,
} from '../../design/components/Primitives';
import { SplitAmount } from '../../design/components/SplitAmount';
import { useTheme } from '../../design/theme';
import { RADIUS, SPACE, TYPE } from '../../design/tokens';
import { ROLLOVER_POLICY_META } from '../../domain/constants';
import { getCurrentMonthKey } from '../../domain/dates';
import { buildActivityFeed, computeLedgerSnapshot, getPoolBalancePaise } from '../../domain/ledger';
import { formatBasisPoints, formatPaise } from '../../domain/money';
import { useVaultStore } from '../../state/useVaultStore';

type PoolHistTab = 'all' | 'expenses' | 'allocations' | 'transfers';

export default function PoolDetailScreen() {
  const { colors } = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const db = useVaultStore((s) => s.db);
  const data = useVaultStore((s) => s.data);
  const refresh = useVaultStore((s) => s.refresh);
  const [tab, setTab] = useState<PoolHistTab>('all');

  const pool = useMemo(() => data.pools.find((p) => p.id === id) ?? null, [data.pools, id]);
  const poolMap = useMemo(() => new Map(data.pools.map((p) => [p.id, p])), [data.pools]);
  const categoryMap = useMemo(() => new Map(data.categories.map((c) => [c.id, c])), [data.categories]);

  const snapshot = useMemo(
    () => computeLedgerSnapshot(data.pools, data.transactions, data.transfers),
    [data.pools, data.transactions, data.transfers]
  );

  const feed = useMemo(
    () => (pool ? buildActivityFeed(data.transactions, data.transfers, { poolId: pool.id }) : []),
    [pool, data.transactions, data.transfers]
  );

  const filtered = useMemo(() => {
    return feed.filter((item) => {
      if (tab === 'all') return true;
      if (tab === 'expenses') return item.kind === 'transaction';
      if (tab === 'allocations') return item.kind === 'transfer' && item.transfer.kind === 'allocation';
      return item.kind === 'transfer' && item.transfer.kind !== 'allocation';
    });
  }, [feed, tab]);

  if (!pool) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center' }}>
        <Text style={[TYPE.body, { color: colors.textMuted }]}>Pool not found.</Text>
      </SafeAreaView>
    );
  }

  const balance = getPoolBalancePaise(snapshot, pool.id);
  const policy = ROLLOVER_POLICY_META[pool.rolloverPolicy];
  const currentMonth = getCurrentMonthKey();
  const allocatedThisMonth = data.transfers
    .filter((tr) => tr.toPoolId === pool.id && tr.kind === 'allocation' && tr.monthKey === currentMonth)
    .reduce((s, tr) => s + tr.amountPaise, 0);
  const spentThisMonth = data.transactions
    .filter((tx) => !tx.isDeleted && tx.poolId === pool.id && tx.type === 'expense' && tx.occurredDate.startsWith(currentMonth))
    .reduce((s, tx) => s + tx.amountPaise, 0);

  function toggleArchive() {
    if (!db || !pool) return;
    if (pool.isArchived) {
      void setPoolArchivedCommand(db, pool.id, false).then(refresh);
      return;
    }
    showDialog({
      title: `Archive "${pool.name}"?`,
      message:
        balance !== 0
          ? `Its ${formatPaise(balance)} balance and complete transaction history will remain intact and reconciled. You can restore it or transfer funds out anytime.`
          : 'All historical transactions and transfers remain preserved. You can unarchive this pool anytime.',
      tone: 'warning',
      icon: 'archive-outline',
      confirmLabel: 'Archive',
      onConfirm: async () => {
        await setPoolArchivedCommand(db, pool.id, true);
        await refresh();
      },
    });
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['bottom']}>
      <Stack.Screen
        options={{
          title: pool.name,
          headerRight: () => (
            <Pressable
              onPress={() => safePush({ pathname: '/pool/edit', params: { id: pool.id } })}
              hitSlop={10}
              style={{ paddingHorizontal: 8 }}
            >
              <Ionicons name="create-outline" size={20} color={colors.textPrimary} />
            </Pressable>
          ),
        }}
      />
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {/* Hero */}
        <View style={[styles.heroCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <PoolBadge icon={pool.icon} color={pool.color} size={52} />
          <SplitAmount
            amountPaise={balance}
            size={38}
            color={balance < 0 ? colors.expense : colors.textPrimary}
            mutedColor={colors.textMuted}
            showDecimals
            style={{ marginTop: 4 }}
          />
          {pool.description ? (
            <Text style={[TYPE.body, { color: colors.textSecondary, textAlign: 'center', maxWidth: 280 }]}>
              {pool.description}
            </Text>
          ) : null}

          <View style={styles.badges}>
            <StatusPill
              label={policy.shortLabel}
              icon={policy.icon as keyof typeof Ionicons.glyphMap}
              tone="neutral"
            />
            {pool.isArchived ? (
              <StatusPill label="Archived" icon="archive-outline" tone="warning" />
            ) : null}
            {pool.suggestedAllocationMode !== 'none' && pool.suggestedAllocationValue > 0 ? (
              <StatusPill
                label={
                  pool.suggestedAllocationMode === 'percentage'
                    ? `${formatBasisPoints(pool.suggestedAllocationValue)} rule`
                    : `${formatPaise(pool.suggestedAllocationValue)} rule`
                }
                tone="accent"
              />
            ) : null}
          </View>

          {pool.targetBalancePaise ? (
            <View style={{ width: '100%', gap: 6, marginTop: SPACE.sm }}>
              <ProgressBar
                progress={balance / pool.targetBalancePaise}
                color={pool.color}
                height={6}
              />
              <Text style={[TYPE.caption, TYPE.tabular, { color: colors.textMuted, textAlign: 'center' }]}>
                Target {formatPaise(pool.targetBalancePaise)}
              </Text>
            </View>
          ) : null}

          <View style={[styles.statsRow, { borderTopColor: colors.border }]}>
            <View style={styles.statCol}>
              <Text style={[TYPE.caption, { color: colors.textMuted }]}>Allocated this mo</Text>
              <Text style={[TYPE.headline, TYPE.tabular, { color: colors.transfer, fontSize: 15 }]}>
                +{formatPaise(allocatedThisMonth)}
              </Text>
            </View>
            <View style={[styles.statSep, { backgroundColor: colors.border }]} />
            <View style={styles.statCol}>
              <Text style={[TYPE.caption, { color: colors.textMuted }]}>Spent this mo</Text>
              <Text style={[TYPE.headline, TYPE.tabular, { color: colors.expense, fontSize: 15 }]}>
                −{formatPaise(spentThisMonth)}
              </Text>
            </View>
          </View>
        </View>

        {/* Actions */}
        {!pool.isArchived ? (
          <View style={styles.actions}>
            <PrimaryButton
              label="Spend"
              icon="arrow-up-outline"
              variant="secondary"
              onPress={() =>
                safePush({ pathname: '/flow/entry', params: { type: 'expense', poolId: pool.id } })
              }
              style={{ flex: 1 }}
            />
            <PrimaryButton
              label="Transfer"
              icon="swap-horizontal-outline"
              variant="secondary"
              onPress={() =>
                safePush({ pathname: '/flow/transfer', params: { fromPoolId: pool.id } })
              }
              style={{ flex: 1 }}
            />
            <PrimaryButton
              label="Add"
              icon="add"
              onPress={() =>
                safePush({ pathname: '/flow/transfer', params: { toPoolId: pool.id } })
              }
              style={{ flex: 1 }}
            />
          </View>
        ) : null}

        {/* History tabs */}
        <View style={{ gap: SPACE.sm }}>
          <SectionLabel title="HISTORY" />
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
            {(
              [
                ['all', 'All'],
                ['expenses', 'Transactions'],
                ['allocations', 'Allocations'],
                ['transfers', 'Transfers'],
              ] as [PoolHistTab, string][]
            ).map(([k, label]) => (
              <FilterChip key={k} label={label} selected={tab === k} onPress={() => setTab(k)} />
            ))}
          </ScrollView>

          <SurfaceGroup>
            {filtered.length === 0 ? (
              <View style={{ padding: SPACE.xl, alignItems: 'center' }}>
                <Text style={[TYPE.body, { color: colors.textMuted }]}>
                  No history in this view yet.
                </Text>
              </View>
            ) : (
              filtered.map((item, idx) => (
                <React.Fragment key={item.id}>
                  {idx > 0 ? <Divider inset={68} /> : null}
                  <ActivityRow
                    item={item}
                    poolMap={poolMap}
                    categoryMap={categoryMap}
                    contextPoolId={pool.id}
                  />
                </React.Fragment>
              ))
            )}
          </SurfaceGroup>
        </View>

        <Pressable
          onPress={toggleArchive}
          style={[styles.archiveBtn, { borderColor: colors.border }]}
        >
          <Ionicons
            name={pool.isArchived ? 'arrow-undo-outline' : 'archive-outline'}
            size={18}
            color={pool.isArchived ? colors.accent : colors.textSecondary}
          />
          <Text
            style={[
              TYPE.label,
              { color: pool.isArchived ? colors.accent : colors.textSecondary },
            ]}
          >
            {pool.isArchived ? 'Restore pool' : 'Archive pool'}
          </Text>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingHorizontal: SPACE.xl,
    paddingTop: SPACE.md,
    paddingBottom: SPACE.xxxl,
    gap: SPACE.xl,
  },
  heroCard: {
    alignItems: 'center',
    gap: 8,
    padding: SPACE.xl,
    borderRadius: RADIUS.xl,
    borderWidth: StyleSheet.hairlineWidth,
  },
  statsRow: {
    flexDirection: 'row',
    width: '100%',
    borderTopWidth: StyleSheet.hairlineWidth,
    marginTop: SPACE.sm,
    paddingTop: SPACE.md,
  },
  statCol: {
    flex: 1,
    alignItems: 'center',
    gap: 2,
  },
  statSep: {
    width: StyleSheet.hairlineWidth,
    height: 32,
  },
  badges: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 6,
    marginTop: 4,
  },
  actions: {
    flexDirection: 'row',
    gap: SPACE.sm,
  },
  archiveBtn: {
    minHeight: 46,
    borderRadius: RADIUS.md,
    borderWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
});
