import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { selectBillsViewModel } from '../../application/selectors';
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
import { FONT, RADIUS, SHADOW, SPACE, TYPE } from '../../design/tokens';
import { formatShortDate } from '../../domain/dates';
import { formatPaise } from '../../domain/money';
import { BillInstanceView } from '../../domain/types';
import { useVaultStore } from '../../state/useVaultStore';

type BillTab = 'upcoming' | 'overdue' | 'paid';

export default function BillsScreen() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const data = useVaultStore((s) => s.data);
  const [tab, setTab] = useState<BillTab>('upcoming');

  const vm = useMemo(() => selectBillsViewModel(data), [data]);
  const totalNeeded = vm.summary.upcomingTotalPaise + vm.summary.overdueTotalPaise;
  const shortfall = Math.max(0, totalNeeded - vm.billsPoolBalancePaise);
  const fundedRatio = totalNeeded > 0 ? Math.min(1, vm.billsPoolBalancePaise / totalNeeded) : 1;

  const items: BillInstanceView[] =
    tab === 'upcoming' ? vm.upcoming : tab === 'overdue' ? vm.overdue : vm.paid;

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScrollView
        contentContainerStyle={{ paddingBottom: Math.max(112, insets.bottom + 98) }}
        showsVerticalScrollIndicator={false}
      >
        <HeroBackdrop borderRadius={32}>
          <View style={[styles.heroInner, { paddingTop: Math.max(18, insets.top + 10) }]}>
            <View style={styles.heroHeader}>
              <Text style={styles.heroTitle}>Bills</Text>
              <Pressable
                onPress={() => router.push('/bill/edit')}
                style={[styles.newPill, { backgroundColor: '#FFFFFF' }]}
              >
                <Ionicons name="add" size={16} color={colors.heroTop} />
                <Text style={[TYPE.label, { color: colors.heroTop }]}>Add bill</Text>
              </Pressable>
            </View>

            <View style={{ marginTop: SPACE.lg, gap: 4 }}>
              <Text style={styles.heroLabel}>Upcoming & overdue</Text>
              <SplitAmount
                amountPaise={totalNeeded}
                size={38}
                color="#FFFFFF"
                mutedColor={colors.heroTextMuted}
              />
            </View>

            <View style={{ marginTop: SPACE.md, gap: 8 }}>
              <ProgressBar
                progress={fundedRatio}
                color={shortfall > 0 ? '#FBBF42' : '#8DF2C4'}
                height={6}
              />
              <View style={styles.heroFooterRow}>
                <Text style={styles.heroSubMeta}>
                  Bills pool: {formatPaise(vm.billsPoolBalancePaise)}
                </Text>
                <Text style={[styles.heroSubMeta, { fontFamily: FONT.bold, color: shortfall > 0 ? '#FDE68A' : '#8DF2C4' }]}>
                  {shortfall > 0 ? `Short ${formatPaise(shortfall)}` : 'Fully funded'}
                </Text>
              </View>
            </View>
          </View>
        </HeroBackdrop>

        <View style={styles.body}>
          {shortfall > 0 ? (
            <View style={[styles.calloutCard, { backgroundColor: colors.calloutBg }]}>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={[TYPE.caption, { color: colors.calloutText, fontFamily: FONT.bold, opacity: 0.75 }]}>
                  ✦ Funding gap
                </Text>
                <Text style={[TYPE.headline, TYPE.tabular, { color: colors.calloutText, fontSize: 16 }]}>
                  Add {formatPaise(shortfall)} to Bills pool
                </Text>
              </View>
              <Pressable
                onPress={() => router.push('/flow/allocate')}
                style={[styles.calloutBtn, SHADOW.soft, { backgroundColor: colors.calloutBtnBg }]}
              >
                <Text style={[TYPE.label, { color: colors.calloutBtnText }]}>Allocate</Text>
              </Pressable>
            </View>
          ) : null}

          {/* Segmented control */}
          <View style={[styles.segment, { backgroundColor: colors.surfaceTonal }]}>
            {(
              [
                ['upcoming', `Upcoming (${vm.summary.upcomingCount})`],
                ['overdue', `Overdue (${vm.summary.overdueCount})`],
                ['paid', `Paid (${vm.summary.paidCount})`],
              ] as [BillTab, string][]
            ).map(([k, label]) => {
              const active = tab === k;
              return (
                <Pressable
                  key={k}
                  onPress={() => setTab(k)}
                  style={[
                    styles.segBtn,
                    active ? [styles.segActive, SHADOW.soft, { backgroundColor: colors.surface }] : null,
                  ]}
                >
                  <Text
                    style={[
                      TYPE.label,
                      {
                        fontSize: 12,
                        color: active
                          ? k === 'overdue' && vm.summary.overdueCount > 0
                            ? colors.warning
                            : colors.textPrimary
                          : colors.textMuted,
                      },
                    ]}
                    numberOfLines={1}
                  >
                    {label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {items.length === 0 ? (
            <EmptyState
              icon={tab === 'paid' ? 'checkmark-done-outline' : 'calendar-outline'}
              title={
                tab === 'upcoming'
                  ? 'No upcoming bills'
                  : tab === 'overdue'
                    ? 'Nothing overdue'
                    : 'No paid bills yet'
              }
              message={
                tab === 'upcoming'
                  ? 'Add rent, internet, phone, or subscriptions. Vault never marks them paid automatically.'
                  : tab === 'overdue'
                    ? 'You are all caught up on past-due bills.'
                    : 'Bills appear here once you link or record a real expense.'
              }
              actionLabel={tab === 'upcoming' ? 'Add bill' : undefined}
              onAction={tab === 'upcoming' ? () => router.push('/bill/edit') : undefined}
            />
          ) : (
            <SurfaceGroup style={{ borderRadius: RADIUS.lg }}>
              {items.map((v, idx) => (
                <React.Fragment key={v.instance.id}>
                  {idx > 0 ? <Divider inset={66} /> : null}
                  <Pressable
                    onPress={() => router.push(`/bill/${v.instance.id}`)}
                    style={({ pressed }) => [
                      styles.row,
                      { backgroundColor: pressed ? colors.surfacePressed : 'transparent' },
                    ]}
                  >
                    <PoolBadge
                      icon={
                        v.displayStatus === 'overdue'
                          ? 'alert-circle-outline'
                          : v.displayStatus === 'paid'
                            ? 'checkmark-circle-outline'
                            : 'receipt-outline'
                      }
                      color={
                        v.displayStatus === 'overdue'
                          ? colors.warning
                          : v.displayStatus === 'paid'
                            ? colors.income
                            : colors.accent
                      }
                      size={42}
                    />
                    <View style={{ flex: 1, gap: 4 }}>
                      <Text style={[TYPE.headline, { color: colors.textPrimary, fontSize: 15 }]}>
                        {v.definition.name}
                      </Text>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                        <StatusPill
                          label={
                            v.displayStatus === 'overdue'
                              ? `Overdue · ${formatShortDate(v.instance.dueDate)}`
                              : v.displayStatus === 'paid'
                                ? 'Paid'
                                : `Due ${formatShortDate(v.instance.dueDate)}`
                          }
                          tone={
                            v.displayStatus === 'overdue'
                              ? 'warning'
                              : v.displayStatus === 'paid'
                                ? 'income'
                                : 'neutral'
                          }
                        />
                        <Text style={[TYPE.caption, { color: colors.textMuted, textTransform: 'capitalize' }]}>
                          {v.definition.recurrence.replace('_', ' ')}
                        </Text>
                      </View>
                    </View>
                    <View style={{ alignItems: 'flex-end', gap: 2 }}>
                      <Text style={[TYPE.headline, TYPE.tabular, { color: colors.textPrimary, fontSize: 15 }]}>
                        {formatPaise(
                          v.displayStatus === 'paid'
                            ? v.linkedTransaction?.amountPaise ?? v.instance.expectedAmountPaise
                            : v.instance.expectedAmountPaise
                        )}
                      </Text>
                      {v.displayStatus !== 'paid' ? (
                        <Text style={[TYPE.caption, { color: colors.accent, fontFamily: FONT.semibold }]}>
                          Pay
                        </Text>
                      ) : null}
                    </View>
                  </Pressable>
                </React.Fragment>
              ))}
            </SurfaceGroup>
          )}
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
    color: 'rgba(255,255,255,0.72)',
    fontSize: 13,
  },
  heroFooterRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  heroSubMeta: {
    fontFamily: FONT.medium,
    color: 'rgba(255,255,255,0.82)',
    fontSize: 12,
    fontVariant: ['tabular-nums'],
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
  segment: {
    flexDirection: 'row',
    borderRadius: RADIUS.pill,
    padding: 4,
    gap: 4,
  },
  segBtn: {
    flex: 1,
    minHeight: 38,
    borderRadius: RADIUS.pill,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
  },
  segActive: {},
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: SPACE.lg,
    paddingVertical: 14,
    gap: 12,
  },
});
