import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { router, useLocalSearchParams } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  confirmMonthReviewCommand,
  RolloverDecisionInput,
  skipMonthReviewCommand,
} from '../../application/commands';
import {
  FilterChip,
  PoolBadge,
  PrimaryButton,
  SectionLabel,
  StatusPill,
} from '../../design/components/Primitives';
import { useTheme } from '../../design/theme';
import { FONT, RADIUS, SPACE, TYPE } from '../../design/tokens';
import { formatMonthLabel, getCurrentMonthKey, shiftMonth } from '../../domain/dates';
import { formatPaise } from '../../domain/money';
import { computeMonthReviewSummaries } from '../../domain/rollover';
import { useVaultStore } from '../../state/useVaultStore';

type ChoiceMap = Record<
  string,
  { action: 'keep' | 'move_to_unallocated' | 'transfer_to_pool'; targetPoolId: string | null }
>;

export default function MonthReviewScreen() {
  const { colors } = useTheme();
  const params = useLocalSearchParams<{ month?: string }>();
  const db = useVaultStore((s) => s.db);
  const data = useVaultStore((s) => s.data);
  const refresh = useVaultStore((s) => s.refresh);

  const [monthKey, setMonthKey] = useState(
    params.month ?? shiftMonth(getCurrentMonthKey(), -1)
  );
  const [saving, setSaving] = useState(false);

  const summaries = useMemo(
    () =>
      computeMonthReviewSummaries({
        monthKey,
        pools: data.pools,
        transactions: data.transactions,
        transfers: data.transfers,
      }),
    [monthKey, data.pools, data.transactions, data.transfers]
  );

  const activePools = useMemo(() => data.pools.filter((p) => !p.isArchived), [data.pools]);
  const [choices, setChoices] = useState<ChoiceMap>({});

  function getChoice(poolId: string, proposed: (typeof summaries)[number]['proposedAction']) {
    if (choices[poolId]) return choices[poolId];
    if (proposed === 'move_excess_to_unallocated' || proposed === 'return_all_to_unallocated') {
      return { action: 'move_to_unallocated' as const, targetPoolId: null };
    }
    return { action: 'keep' as const, targetPoolId: null };
  }

  const proposedList = summaries.filter((s) => !s.isCompleted);
  const completedList = summaries.filter((s) => s.isCompleted);

  async function handleConfirm() {
    if (!db) return;
    setSaving(true);
    try {
      const decisions: RolloverDecisionInput[] = proposedList.map((s) => {
        const c = getChoice(s.pool.id, s.proposedAction);
        const amount =
          s.proposedAction === 'move_excess_to_unallocated' && c.action === 'move_to_unallocated'
            ? s.proposedAmountPaise
            : Math.max(0, s.closingBalancePaise);
        return {
          poolId: s.pool.id,
          action: c.action,
          amountPaise: amount,
          targetPoolId: c.targetPoolId,
        };
      });
      await confirmMonthReviewCommand(db, monthKey, decisions);
      await refresh();
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      router.back();
    } finally {
      setSaving(false);
    }
  }

  async function handleSkip() {
    if (!db) return;
    await skipMonthReviewCommand(db, monthKey);
    await refresh();
    router.back();
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['bottom']}>
      <ScrollView contentContainerStyle={styles.content}>
        {/* Month switcher */}
        <View style={styles.monthBar}>
          <Pressable
            onPress={() => setMonthKey((m) => shiftMonth(m, -1))}
            style={[styles.pagerBtn, { backgroundColor: colors.surfaceTonal }]}
          >
            <Ionicons name="chevron-back" size={18} color={colors.textPrimary} />
          </Pressable>
          <Text style={[TYPE.titleMedium, { color: colors.textPrimary }]}>
            {formatMonthLabel(monthKey)}
          </Text>
          <Pressable
            onPress={() => setMonthKey((m) => shiftMonth(m, 1))}
            style={[styles.pagerBtn, { backgroundColor: colors.surfaceTonal }]}
          >
            <Ionicons name="chevron-forward" size={18} color={colors.textPrimary} />
          </Pressable>
        </View>

        <View style={[styles.banner, { backgroundColor: colors.surfaceTonal }]}>
          <Ionicons name="shield-checkmark-outline" size={16} color={colors.accent} />
          <Text style={[TYPE.caption, { color: colors.textSecondary, flex: 1 }]}>
            Balances persist automatically across months. Nothing moves unless you confirm below.
          </Text>
        </View>

        {/* Proposed actions */}
        <View style={{ gap: SPACE.md }}>
          <SectionLabel title={`PROPOSED ACTIONS (${proposedList.length})`} />
          {proposedList.length === 0 ? (
            <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
              <Text style={[TYPE.body, { color: colors.textSecondary }]}>
                All pool rollover actions for {formatMonthLabel(monthKey)} are already completed.
              </Text>
            </View>
          ) : (
            proposedList.map((s) => {
              const choice = getChoice(s.pool.id, s.proposedAction);
              const otherPools = activePools.filter((p) => p.id !== s.pool.id);
              const hasMoveAmount =
                s.proposedAction === 'move_excess_to_unallocated'
                  ? s.proposedAmountPaise
                  : Math.max(0, s.closingBalancePaise);

              return (
                <View
                  key={s.pool.id}
                  style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}
                >
                  <View style={styles.poolHeader}>
                    <PoolBadge icon={s.pool.icon} color={s.pool.color} size={38} />
                    <View style={{ flex: 1 }}>
                      <Text style={[TYPE.headline, { color: colors.textPrimary, fontSize: 16 }]}>
                        {s.pool.name}
                      </Text>
                      <Text style={[TYPE.caption, { color: colors.textMuted }]}>{s.proposedNote}</Text>
                    </View>
                    <Text style={[TYPE.headline, TYPE.tabular, { color: colors.textPrimary, fontSize: 16 }]}>
                      {formatPaise(s.closingBalancePaise)}
                    </Text>
                  </View>

                  {/* Transparent math line */}
                  <View style={[styles.mathGrid, { borderTopColor: colors.border, borderBottomColor: colors.border }]}>
                    <MathCell label="Open" value={formatPaise(s.openingBalancePaise)} />
                    <MathCell label="+Alloc" value={formatPaise(s.allocatedInPaise)} />
                    <MathCell label="−Spent" value={formatPaise(s.expensesPaise)} />
                    <MathCell
                      label="±Xfer"
                      value={formatPaise(s.transfersInPaise - s.transfersOutPaise)}
                    />
                  </View>

                  {s.closingBalancePaise > 0 ? (
                    <View style={{ gap: 8 }}>
                      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                        <FilterChip
                          label="Keep balance"
                          selected={choice.action === 'keep'}
                          onPress={() =>
                            setChoices((p) => ({
                              ...p,
                              [s.pool.id]: { action: 'keep', targetPoolId: null },
                            }))
                          }
                        />
                        <FilterChip
                          label={`Return ${formatPaise(hasMoveAmount)}`}
                          selected={choice.action === 'move_to_unallocated'}
                          onPress={() =>
                            setChoices((p) => ({
                              ...p,
                              [s.pool.id]: { action: 'move_to_unallocated', targetPoolId: null },
                            }))
                          }
                        />
                        {otherPools.length > 0 ? (
                          <FilterChip
                            label="Move to pool"
                            selected={choice.action === 'transfer_to_pool'}
                            onPress={() =>
                              setChoices((p) => ({
                                ...p,
                                [s.pool.id]: {
                                  action: 'transfer_to_pool',
                                  targetPoolId: p[s.pool.id]?.targetPoolId ?? otherPools[0].id,
                                },
                              }))
                            }
                          />
                        ) : null}
                      </View>
                      {choice.action === 'transfer_to_pool' ? (
                        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
                          {otherPools.map((op) => (
                            <FilterChip
                              key={op.id}
                              label={`→ ${op.name}`}
                              selected={choice.targetPoolId === op.id}
                              onPress={() =>
                                setChoices((p) => ({
                                  ...p,
                                  [s.pool.id]: { action: 'transfer_to_pool', targetPoolId: op.id },
                                }))
                              }
                            />
                          ))}
                        </ScrollView>
                      ) : null}
                    </View>
                  ) : null}
                </View>
              );
            })
          )}
        </View>

        {/* Completed actions */}
        {completedList.length > 0 ? (
          <View style={{ gap: SPACE.sm }}>
            <SectionLabel title={`COMPLETED (${completedList.length})`} />
            {completedList.map((s) => (
              <View
                key={s.pool.id}
                style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}
              >
                <View style={styles.poolHeader}>
                  <PoolBadge icon={s.pool.icon} color={s.pool.color} size={34} />
                  <Text style={[TYPE.headline, { color: colors.textPrimary, flex: 1 }]}>
                    {s.pool.name}
                  </Text>
                  <StatusPill label="Completed" icon="checkmark-circle-outline" tone="income" />
                </View>
              </View>
            ))}
          </View>
        ) : null}
      </ScrollView>

      {proposedList.length > 0 ? (
        <View style={[styles.footer, { backgroundColor: colors.bg, borderTopColor: colors.border }]}>
          <PrimaryButton
            label="Skip with no changes"
            variant="secondary"
            onPress={() => void handleSkip()}
            style={{ flex: 1 }}
          />
          <PrimaryButton
            label="Confirm"
            onPress={() => void handleConfirm()}
            loading={saving}
            style={{ flex: 1 }}
          />
        </View>
      ) : null}
    </SafeAreaView>
  );
}

function MathCell({ label, value }: { label: string; value: string }) {
  const { colors } = useTheme();
  return (
    <View style={{ flex: 1 }}>
      <Text style={[TYPE.caption, { color: colors.textMuted }]}>{label}</Text>
      <Text style={[TYPE.caption, TYPE.tabular, { color: colors.textPrimary, fontFamily: FONT.semibold }]} numberOfLines={1}>
        {value}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingHorizontal: SPACE.xl,
    paddingTop: SPACE.md,
    paddingBottom: SPACE.xxxl,
    gap: SPACE.xl,
  },
  monthBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  pagerBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: RADIUS.md,
    padding: SPACE.md,
  },
  card: {
    borderRadius: RADIUS.lg,
    borderWidth: StyleSheet.hairlineWidth,
    padding: SPACE.lg,
    gap: SPACE.md,
  },
  poolHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  mathGrid: {
    flexDirection: 'row',
    borderTopWidth: StyleSheet.hairlineWidth,
    borderBottomWidth: StyleSheet.hairlineWidth,
    paddingVertical: 10,
    gap: 8,
  },
  footer: {
    flexDirection: 'row',
    gap: SPACE.sm,
    paddingHorizontal: SPACE.xl,
    paddingTop: SPACE.md,
    paddingBottom: SPACE.md,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
});
