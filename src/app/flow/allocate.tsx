import { Ionicons } from '@expo/vector-icons';
import { safePush } from '../../utils/nav';
import * as Haptics from 'expo-haptics';
import { router, useLocalSearchParams } from 'expo-router';
import React, { useMemo, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { commitAllocationCommand } from '../../application/commands';
import { selectBillsRecommendation } from '../../application/selectors';
import {
  Divider,
  FilterChip,
  PoolBadge,
  PrimaryButton,
  ProgressBar,
  SectionLabel,
  SurfaceGroup,
} from '../../design/components/Primitives';
import { useTheme } from '../../design/theme';
import { FONT, RADIUS, SPACE, TYPE } from '../../design/tokens';
import { evaluateAllocation } from '../../domain/allocation';
import { getCurrentMonthKey } from '../../domain/dates';
import { computeLedgerSnapshot, getPoolBalancePaise } from '../../domain/ledger';
import { basisPointsToInputString, formatBasisPoints, formatPaise, paiseToInputString, parseInrToPaise, parsePercentToBasisPoints } from '../../domain/money';
import { useVaultStore } from '../../state/useVaultStore';

interface EditableLine {
  mode: 'fixed' | 'percentage';
  raw: string;
}

export default function AllocateScreen() {
  const { colors } = useTheme();
  const params = useLocalSearchParams<{ baseAmountPaise?: string }>();
  const db = useVaultStore((s) => s.db);
  const data = useVaultStore((s) => s.data);
  const refresh = useVaultStore((s) => s.refresh);

  const activePools = useMemo(() => data.pools.filter((p) => !p.isArchived), [data.pools]);
  const snapshot = useMemo(
    () => computeLedgerSnapshot(data.pools, data.transactions, data.transfers),
    [data.pools, data.transactions, data.transfers]
  );

  const paramBase = params.baseAmountPaise
    ? Math.max(0, Number.parseInt(params.baseAmountPaise, 10) || 0)
    : 0;
  const maxBase = Math.max(0, snapshot.unallocatedBalancePaise);
  const [baseAmountPaise, setBaseAmountPaise] = useState(
    paramBase > 0 && paramBase <= maxBase ? paramBase : maxBase
  );
  const [windowMode, setWindowMode] = useState<'this_week' | 'this_month' | 'next_30_days'>('this_month');
  const [showBillDetails, setShowBillDetails] = useState(false);
  const [dismissedBillsTip, setDismissedBillsTip] = useState(false);
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [lines, setLines] = useState<Record<string, EditableLine>>(() => {
    const init: Record<string, EditableLine> = {};
    for (const p of activePools) {
      init[p.id] = { mode: 'fixed', raw: '' };
    }
    return init;
  });

  const billsRec = useMemo(
    () => selectBillsRecommendation(data, windowMode),
    [data, windowMode]
  );

  const structuredInputs = useMemo(() => {
    return activePools
      .map((p) => {
        const entry = lines[p.id];
        if (!entry || !entry.raw.trim()) return null;
        if (entry.mode === 'fixed') {
          const paise = parseInrToPaise(entry.raw);
          if (paise === null || paise <= 0) return null;
          return { poolId: p.id, mode: 'fixed' as const, value: paise };
        } else {
          const bps = parsePercentToBasisPoints(entry.raw);
          if (bps === null || bps <= 0) return null;
          return { poolId: p.id, mode: 'percentage' as const, value: bps };
        }
      })
      .filter((x): x is { poolId: string; mode: 'fixed' | 'percentage'; value: number } => x !== null);
  }, [activePools, lines]);

  const preview = useMemo(
    () => evaluateAllocation(baseAmountPaise, maxBase, structuredInputs),
    [baseAmountPaise, maxBase, structuredInputs]
  );

  const computedMap = useMemo(
    () => new Map(preview.lines.map((l) => [l.poolId, l])),
    [preview.lines]
  );

  function setPoolLine(poolId: string, next: Partial<EditableLine>) {
    setLines((prev) => ({
      ...prev,
      [poolId]: { ...(prev[poolId] ?? { mode: 'fixed', raw: '' }), ...next },
    }));
    setError(null);
  }

  function applyPoolSuggestions() {
    const next: Record<string, EditableLine> = {};
    for (const p of activePools) {
      if (p.suggestedAllocationMode === 'percentage' && p.suggestedAllocationValue > 0) {
        next[p.id] = { mode: 'percentage', raw: basisPointsToInputString(p.suggestedAllocationValue) };
      } else if (p.suggestedAllocationMode === 'fixed' && p.suggestedAllocationValue > 0) {
        next[p.id] = { mode: 'fixed', raw: paiseToInputString(p.suggestedAllocationValue) };
      } else {
        next[p.id] = { mode: 'fixed', raw: '' };
      }
    }
    setLines(next);
    setError(null);
    void Haptics.selectionAsync();
  }

  function applyBillsSuggestion() {
    if (!billsRec.billsPoolId || billsRec.recommendedTopUpPaise <= 0) return;
    setPoolLine(billsRec.billsPoolId, {
      mode: 'fixed',
      raw: paiseToInputString(billsRec.recommendedTopUpPaise),
    });
    void Haptics.selectionAsync();
  }

  function clearAll() {
    const next: Record<string, EditableLine> = {};
    for (const p of activePools) next[p.id] = { mode: 'fixed', raw: '' };
    setLines(next);
    setError(null);
    void Haptics.selectionAsync();
  }

  function fillRemainderInto(poolId: string) {
    const current = computedMap.get(poolId)?.computedPaise ?? 0;
    const room = Math.max(0, preview.remainingFromBasePaise);
    if (room <= 0) return;
    setPoolLine(poolId, {
      mode: 'fixed',
      raw: paiseToInputString(current + room),
    });
    void Haptics.selectionAsync();
  }

  async function handleConfirm() {
    if (!db) return;
    if (structuredInputs.length === 0) {
      setError('Enter an amount or percentage for at least one pool.');
      return;
    }
    if (!preview.isValid) {
      setError(preview.errors[0] ?? 'Check your allocation amounts.');
      return;
    }

    setSaving(true);
    try {
      await commitAllocationCommand(db, {
        baseAmountPaise,
        lines: structuredInputs,
        note: note.trim() || null,
        monthKey: getCurrentMonthKey(),
      });
      await refresh();
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      router.back();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save allocation.');
    } finally {
      setSaving(false);
    }
  }

  if (maxBase <= 0) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg, justifyContent: 'center', padding: SPACE.xxl, gap: SPACE.md }}>
        <View style={{ alignItems: 'center', gap: SPACE.sm }}>
          <Ionicons name="checkmark-circle-outline" size={44} color={colors.accent} />
          <Text style={[TYPE.titleMedium, { color: colors.textPrimary }]}>Everything is allocated</Text>
          <Text style={[TYPE.body, { color: colors.textSecondary, textAlign: 'center' }]}>
            You have ₹0 unallocated right now. Record income or return funds from a pool to allocate more.
          </Text>
        </View>
        <PrimaryButton
          label="Add income"
          onPress={() => router.replace({ pathname: '/flow/entry', params: { type: 'income' } })}
        />
        <PrimaryButton label="Close" variant="secondary" onPress={() => router.back()} />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['bottom']}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        {/* Base Summary */}
        <View style={[styles.baseCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <Text style={[TYPE.eyebrow, { color: colors.textMuted }]}>ALLOCATION BASE</Text>
          <Text style={[TYPE.display, TYPE.tabular, { color: colors.textPrimary, fontSize: 32, marginTop: 2 }]}>
            {formatPaise(baseAmountPaise)}
          </Text>
          <Text style={[TYPE.caption, TYPE.tabular, { color: colors.textSecondary, marginTop: 2 }]}>
            {formatPaise(maxBase)} unallocated available · Percentages apply to this base. Fractional paise stay unallocated.
          </Text>
          {paramBase > 0 && paramBase < maxBase ? (
            <View style={{ flexDirection: 'row', gap: 8, marginTop: SPACE.sm }}>
              <FilterChip
                label={`Just added (${formatPaise(paramBase)})`}
                selected={baseAmountPaise === paramBase}
                onPress={() => setBaseAmountPaise(paramBase)}
              />
              <FilterChip
                label={`All (${formatPaise(maxBase)})`}
                selected={baseAmountPaise === maxBase}
                onPress={() => setBaseAmountPaise(maxBase)}
              />
            </View>
          ) : null}
        </View>

        {/* Transparent Bills Recommendation */}
        {!dismissedBillsTip && billsRec.billsPoolId && billsRec.includedBills.length > 0 ? (
          <View style={[styles.billsCard, { backgroundColor: colors.warningSoft }]}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Ionicons name="receipt-outline" size={18} color={colors.warning} />
              <Text style={[TYPE.headline, { color: colors.warning, fontSize: 15, flex: 1 }]}>
                Upcoming bills suggestion
              </Text>
              <Pressable onPress={() => setDismissedBillsTip(true)} hitSlop={8}>
                <Ionicons name="close" size={18} color={colors.textMuted} />
              </Pressable>
            </View>

            <Text style={[TYPE.body, { color: colors.textPrimary, fontSize: 14 }]}>
              {billsRec.recommendedTopUpPaise > 0
                ? `Recommend adding ${formatPaise(billsRec.recommendedTopUpPaise)} to Bills pool (${formatPaise(billsRec.totalDueInWindowPaise)} due − ${formatPaise(billsRec.alreadyFundedPaise)} already in pool).`
                : `Bills pool already covers ${formatPaise(billsRec.totalDueInWindowPaise)} of upcoming bills.`}
            </Text>

            <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
              <FilterChip
                label="This week"
                selected={windowMode === 'this_week'}
                onPress={() => setWindowMode('this_week')}
              />
              <FilterChip
                label="This month"
                selected={windowMode === 'this_month'}
                onPress={() => setWindowMode('this_month')}
              />
              <FilterChip
                label="Next 30 days"
                selected={windowMode === 'next_30_days'}
                onPress={() => setWindowMode('next_30_days')}
              />
            </View>

            <Pressable onPress={() => setShowBillDetails((v) => !v)}>
              <Text style={[TYPE.caption, { color: colors.warning, fontFamily: FONT.semibold }]}>
                {showBillDetails ? 'Hide breakdown' : `Show calculation (${billsRec.includedBills.length} bills)`}
              </Text>
            </Pressable>

            {showBillDetails ? (
              <View style={[styles.breakdownList, { borderTopColor: colors.border }]}>
                {billsRec.includedBills.map((b) => (
                  <View key={b.instanceId} style={styles.billLine}>
                    <Text style={[TYPE.caption, { color: colors.textPrimary, flex: 1 }]}>
                      {b.billName} ({b.dueDate})
                    </Text>
                    <Text style={[TYPE.caption, TYPE.tabular, { color: colors.textPrimary, fontFamily: FONT.semibold }]}>
                      {formatPaise(b.expectedAmountPaise)}
                    </Text>
                  </View>
                ))}
                {billsRec.excludedBills.map((b) => (
                  <View key={b.instanceId} style={styles.billLine}>
                    <Text style={[TYPE.caption, { color: colors.textMuted, flex: 1 }]}>
                      {b.billName} — {b.reason}
                    </Text>
                    <Text style={[TYPE.caption, TYPE.tabular, { color: colors.textMuted }]}>
                      {formatPaise(b.expectedAmountPaise)}
                    </Text>
                  </View>
                ))}
              </View>
            ) : null}

            {billsRec.recommendedTopUpPaise > 0 ? (
              <PrimaryButton
                label={`Apply ${formatPaise(billsRec.recommendedTopUpPaise)} to Bills`}
                variant="secondary"
                onPress={applyBillsSuggestion}
                style={{ minHeight: 42 }}
              />
            ) : null}
          </View>
        ) : null}

        {/* Single-source Pool Rules shortcut */}
        <View style={{ gap: SPACE.sm }}>
          <SectionLabel
            title="POOL RULES"
            actionLabel="Edit in Pools"
            onAction={() => safePush('/(tabs)/pools')}
          />
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <FilterChip
              label="Apply all pool rules"
              icon="sparkles-outline"
              selected={false}
              onPress={applyPoolSuggestions}
            />
            <Text style={[TYPE.caption, { color: colors.textMuted, flex: 1 }]} numberOfLines={2}>
              Configured inside each pool&apos;s edit screen
            </Text>
          </View>
        </View>

        {/* Per-pool Allocation Controls */}
        <View>
          <SectionLabel
            title="ASSIGN TO POOLS"
            actionLabel={preview.totalAssignedPaise > 0 ? 'Clear all' : undefined}
            onAction={preview.totalAssignedPaise > 0 ? clearAll : undefined}
          />
          <SurfaceGroup>
            {activePools.map((pool, idx) => {
              const entry = lines[pool.id] ?? { mode: 'fixed', raw: '' };
              const computed = computedMap.get(pool.id);
              const currentPoolBal = getPoolBalancePaise(snapshot, pool.id);
              const toTargetPaise =
                pool.targetBalancePaise !== null
                  ? Math.max(0, pool.targetBalancePaise - currentPoolBal)
                  : 0;
              const isBillsPool = billsRec.billsPoolId === pool.id;
              const billsTopUpPaise = isBillsPool ? billsRec.recommendedTopUpPaise : 0;

              const hasFixedRule =
                pool.suggestedAllocationMode === 'fixed' && pool.suggestedAllocationValue > 0;
              const hasPctRule =
                pool.suggestedAllocationMode === 'percentage' && pool.suggestedAllocationValue > 0;

              const subtitleParts = [`Now ${formatPaise(currentPoolBal)}`];
              if (pool.targetBalancePaise !== null) {
                subtitleParts.push(`Target ${formatPaise(pool.targetBalancePaise)}`);
              }

              return (
                <React.Fragment key={pool.id}>
                  {idx > 0 ? <Divider inset={16} /> : null}
                  <View style={styles.poolRow}>
                    <View style={styles.poolTop}>
                      <PoolBadge icon={pool.icon} color={pool.color} size={36} />
                      <View style={{ flex: 1 }}>
                        <Text style={[TYPE.headline, { color: colors.textPrimary, fontSize: 15 }]}>
                          {pool.name}
                        </Text>
                        <Text style={[TYPE.caption, TYPE.tabular, { color: colors.textMuted }]}>
                          {subtitleParts.join(' · ')}
                        </Text>
                      </View>
                      <Text
                        style={[
                          TYPE.label,
                          TYPE.tabular,
                          { color: computed && computed.computedPaise > 0 ? colors.accent : colors.textMuted },
                        ]}
                      >
                        {computed ? `+${formatPaise(computed.computedPaise)}` : '₹0'}
                      </Text>
                    </View>

                    <View style={styles.inputRow}>
                      <View style={[styles.modeToggle, { backgroundColor: colors.surfaceTonal }]}>
                        <Pressable
                          onPress={() => setPoolLine(pool.id, { mode: 'fixed', raw: '' })}
                          style={[
                            styles.modeBtn,
                            entry.mode === 'fixed' ? { backgroundColor: colors.surface } : null,
                          ]}
                        >
                          <Text style={[TYPE.label, { color: entry.mode === 'fixed' ? colors.textPrimary : colors.textMuted }]}>
                            ₹
                          </Text>
                        </Pressable>
                        <Pressable
                          onPress={() => setPoolLine(pool.id, { mode: 'percentage', raw: '' })}
                          style={[
                            styles.modeBtn,
                            entry.mode === 'percentage' ? { backgroundColor: colors.surface } : null,
                          ]}
                        >
                          <Text style={[TYPE.label, { color: entry.mode === 'percentage' ? colors.textPrimary : colors.textMuted }]}>
                            %
                          </Text>
                        </Pressable>
                      </View>
                      <TextInput
                        value={entry.raw}
                        onChangeText={(txt) =>
                          setPoolLine(pool.id, { raw: txt.replace(/[^0-9.]/g, '') })
                        }
                        keyboardType="decimal-pad"
                        placeholder={entry.mode === 'fixed' ? '0' : '0%'}
                        placeholderTextColor={colors.textMuted}
                        style={[
                          styles.valInput,
                          TYPE.tabular,
                          { backgroundColor: colors.surfaceTonal, color: colors.textPrimary },
                        ]}
                      />
                    </View>
                    {computed?.fractionalRemainderNote ? (
                      <Text style={[TYPE.caption, { color: colors.textMuted }]}>
                        Rounded down to whole paisa; remainder stays unallocated.
                      </Text>
                    ) : null}

                    {/* Contextual smart quick-fill pills */}
                    <ScrollView
                      horizontal
                      showsHorizontalScrollIndicator={false}
                      contentContainerStyle={{ gap: 6, paddingTop: 2 }}
                    >
                      {billsTopUpPaise > 0 ? (
                        <Pressable
                          onPress={() => {
                            setPoolLine(pool.id, {
                              mode: 'fixed',
                              raw: paiseToInputString(billsTopUpPaise),
                            });
                            void Haptics.selectionAsync();
                          }}
                          style={[styles.fillPill, { backgroundColor: colors.warningSoft }]}
                          hitSlop={6}
                        >
                          <Ionicons name="receipt-outline" size={13} color={colors.warning} />
                          <Text style={[TYPE.caption, TYPE.tabular, { color: colors.warning, fontFamily: FONT.semibold }]}>
                            Bills due ({formatPaise(billsTopUpPaise)})
                          </Text>
                        </Pressable>
                      ) : null}

                      {hasFixedRule ? (
                        <Pressable
                          onPress={() => {
                            setPoolLine(pool.id, {
                              mode: 'fixed',
                              raw: paiseToInputString(pool.suggestedAllocationValue),
                            });
                            void Haptics.selectionAsync();
                          }}
                          style={[styles.fillPill, { backgroundColor: colors.accentSoft }]}
                          hitSlop={6}
                        >
                          <Ionicons name="bookmark-outline" size={13} color={colors.accent} />
                          <Text style={[TYPE.caption, TYPE.tabular, { color: colors.accent, fontFamily: FONT.semibold }]}>
                            Fixed ({formatPaise(pool.suggestedAllocationValue)})
                          </Text>
                        </Pressable>
                      ) : null}

                      {hasPctRule ? (
                        <Pressable
                          onPress={() => {
                            setPoolLine(pool.id, {
                              mode: 'percentage',
                              raw: basisPointsToInputString(pool.suggestedAllocationValue),
                            });
                            void Haptics.selectionAsync();
                          }}
                          style={[styles.fillPill, { backgroundColor: colors.accentSoft }]}
                          hitSlop={6}
                        >
                          <Ionicons name="sparkles-outline" size={13} color={colors.accent} />
                          <Text style={[TYPE.caption, TYPE.tabular, { color: colors.accent, fontFamily: FONT.semibold }]}>
                            Rule ({formatBasisPoints(pool.suggestedAllocationValue)})
                          </Text>
                        </Pressable>
                      ) : null}

                      {toTargetPaise > 0 ? (
                        <Pressable
                          onPress={() => {
                            setPoolLine(pool.id, {
                              mode: 'fixed',
                              raw: paiseToInputString(toTargetPaise),
                            });
                            void Haptics.selectionAsync();
                          }}
                          style={[styles.fillPill, { backgroundColor: colors.accentSoft }]}
                          hitSlop={6}
                        >
                          <Ionicons name="locate-outline" size={13} color={colors.accent} />
                          <Text style={[TYPE.caption, TYPE.tabular, { color: colors.accent, fontFamily: FONT.semibold }]}>
                            To target ({formatPaise(toTargetPaise)})
                          </Text>
                        </Pressable>
                      ) : null}

                      {preview.remainingFromBasePaise > 0 ? (
                        <Pressable
                          onPress={() => fillRemainderInto(pool.id)}
                          style={[styles.fillPill, { backgroundColor: colors.surfaceTonal }]}
                          hitSlop={6}
                        >
                          <Ionicons name="add-circle-outline" size={13} color={colors.textSecondary} />
                          <Text style={[TYPE.caption, TYPE.tabular, { color: colors.textSecondary, fontFamily: FONT.semibold }]}>
                            Fill left ({formatPaise(preview.remainingFromBasePaise)})
                          </Text>
                        </Pressable>
                      ) : null}
                    </ScrollView>
                  </View>
                </React.Fragment>
              );
            })}
          </SurfaceGroup>
        </View>

        <TextInput
          value={note}
          onChangeText={setNote}
          placeholder="Optional note (e.g. December salary split)"
          placeholderTextColor={colors.textMuted}
          style={[
            styles.noteInput,
            { backgroundColor: colors.surfaceTonal, color: colors.textPrimary },
          ]}
        />

        {error ? (
          <Text style={[TYPE.label, { color: colors.expense, textAlign: 'center' }]}>{error}</Text>
        ) : null}
      </ScrollView>

      {/* Sticky Live Preview Footer */}
      <View style={[styles.footer, { backgroundColor: colors.surface, borderTopColor: colors.border }]}>
        <ProgressBar
          progress={baseAmountPaise > 0 ? preview.totalAssignedPaise / baseAmountPaise : 0}
          color={preview.exceedsBase || preview.exceedsUnallocated ? colors.expense : colors.accent}
          height={5}
        />
        <View style={styles.footerStats}>
          <View>
            <Text style={[TYPE.caption, { color: colors.textMuted }]}>Assigning</Text>
            <Text style={[TYPE.headline, TYPE.tabular, { color: colors.textPrimary }]}>
              {formatPaise(preview.totalAssignedPaise)}
            </Text>
          </View>
          <View style={{ alignItems: 'flex-end' }}>
            <Text style={[TYPE.caption, { color: colors.textMuted }]}>Remaining unallocated</Text>
            <Text
              style={[
                TYPE.headline,
                TYPE.tabular,
                {
                  color:
                    preview.remainingUnallocatedPaise < 0
                      ? colors.expense
                      : colors.accent,
                },
              ]}
            >
              {formatPaise(preview.remainingUnallocatedPaise)}
            </Text>
          </View>
        </View>
        <PrimaryButton
          label={
            preview.totalAssignedPaise > 0
              ? `Confirm allocation`
              : 'Enter amounts above'
          }
          onPress={() => void handleConfirm()}
          disabled={!preview.isValid || preview.totalAssignedPaise <= 0}
          loading={saving}
        />
      </View>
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
  baseCard: {
    borderRadius: RADIUS.lg,
    borderWidth: StyleSheet.hairlineWidth,
    padding: SPACE.lg,
  },
  billsCard: {
    borderRadius: RADIUS.lg,
    padding: SPACE.lg,
    gap: SPACE.sm,
  },
  breakdownList: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: SPACE.sm,
    gap: 6,
  },
  billLine: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 12,
  },
  poolRow: {
    padding: SPACE.lg,
    gap: SPACE.sm,
  },
  poolTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  modeToggle: {
    flexDirection: 'row',
    borderRadius: RADIUS.sm,
    padding: 3,
    gap: 2,
  },
  modeBtn: {
    width: 36,
    height: 36,
    borderRadius: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  valInput: {
    fontFamily: FONT.semibold,
    flex: 1,
    height: 42,
    borderRadius: RADIUS.sm,
    paddingHorizontal: 14,
    fontSize: 16,
  },
  noteInput: {
    height: 46,
    borderRadius: RADIUS.md,
    paddingHorizontal: 14,
    fontSize: 15,
  },
  footer: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: SPACE.xl,
    paddingTop: SPACE.md,
    paddingBottom: SPACE.md,
    gap: SPACE.md,
  },
  footerStats: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  fillPill: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADIUS.pill,
  },
});
