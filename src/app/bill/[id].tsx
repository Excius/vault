import { Ionicons } from '@expo/vector-icons';
import { safePush } from '../../utils/nav';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  deleteBillDefinitionCommand,
  linkExistingExpenseToBillCommand,
  setBillSkippedCommand,
} from '../../application/commands';
import { selectBillsViewModel } from '../../application/selectors';
import { showDialog } from '../../design/components/ConfirmDialog';
import {
  Divider,
  PrimaryButton,
  SectionLabel,
  StatusPill,
  SurfaceGroup,
} from '../../design/components/Primitives';
import { useTheme } from '../../design/theme';
import { RADIUS, SPACE, TYPE } from '../../design/tokens';
import { formatShortDate } from '../../domain/dates';
import { formatPaise } from '../../domain/money';
import { useVaultStore } from '../../state/useVaultStore';

export default function BillDetailScreen() {
  const { colors } = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const db = useVaultStore((s) => s.db);
  const data = useVaultStore((s) => s.data);
  const refresh = useVaultStore((s) => s.refresh);
  const [showLinkPicker, setShowLinkPicker] = useState(false);

  const vm = useMemo(() => selectBillsViewModel(data), [data]);
  const view = vm.all.find((v) => v.instance.id === id) ?? null;
  const poolMap = useMemo(() => new Map(data.pools.map((p) => [p.id, p])), [data.pools]);

  const unlinkedExpenses = useMemo(
    () =>
      data.transactions
        .filter((t) => !t.isDeleted && t.type === 'expense' && !t.billInstanceId)
        .slice(0, 15),
    [data.transactions]
  );

  if (!view) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center' }}>
        <Text style={[TYPE.body, { color: colors.textMuted }]}>Bill not found.</Text>
      </SafeAreaView>
    );
  }

  const { instance, definition, displayStatus, linkedTransaction } = view;
  const defaultPool = definition.defaultPoolId ? poolMap.get(definition.defaultPoolId) : undefined;
  const paidPool = instance.paidFromPoolId ? poolMap.get(instance.paidFromPoolId) : undefined;

  async function handleLinkExpense(txId: string) {
    if (!db) return;
    try {
      await linkExistingExpenseToBillCommand(db, instance.id, txId);
      await refresh();
      setShowLinkPicker(false);
    } catch (err) {
      showDialog({
        title: 'Could not link expense',
        message: err instanceof Error ? err.message : 'Unable to link this expense.',
        tone: 'danger',
        icon: 'alert-circle-outline',
        cancelLabel: null,
      });
    }
  }

  function handleDeleteRule() {
    if (!db) return;
    showDialog({
      title: `Delete "${definition.name}"?`,
      message:
        'Removes this bill rule and unpaid instances. Existing paid expense transactions stay safely in your ledger.',
      tone: 'danger',
      icon: 'trash-outline',
      confirmLabel: 'Delete',
      onConfirm: async () => {
        await deleteBillDefinitionCommand(db, definition.id);
        await refresh();
        router.back();
      },
    });
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['bottom']}>
      <Stack.Screen
        options={{
          title: definition.name,
          headerRight: () => (
            <Pressable
              onPress={() => safePush({ pathname: '/bill/edit', params: { id: definition.id } })}
              hitSlop={10}
              style={{ paddingHorizontal: 8 }}
            >
              <Ionicons name="create-outline" size={20} color={colors.textPrimary} />
            </Pressable>
          ),
        }}
      />

      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.hero}>
          <StatusPill
            label={
              displayStatus === 'overdue'
                ? 'Overdue'
                : displayStatus === 'paid'
                  ? 'Paid'
                  : displayStatus === 'skipped'
                    ? 'Skipped'
                    : 'Upcoming'
            }
            icon={
              displayStatus === 'overdue'
                ? 'alert-circle-outline'
                : displayStatus === 'paid'
                  ? 'checkmark-circle-outline'
                  : 'calendar-outline'
            }
            tone={
              displayStatus === 'overdue'
                ? 'warning'
                : displayStatus === 'paid'
                  ? 'income'
                  : 'neutral'
            }
          />
          <Text style={[TYPE.display, TYPE.tabular, { color: colors.textPrimary, marginTop: 4 }]}>
            {formatPaise(
              linkedTransaction ? linkedTransaction.amountPaise : instance.expectedAmountPaise
            )}
          </Text>
          <Text style={[TYPE.body, { color: colors.textSecondary }]}>
            Due {formatShortDate(instance.dueDate)} ({instance.dueDate})
          </Text>
        </View>

        <SurfaceGroup style={{ padding: SPACE.lg, gap: 12 }}>
          <InfoRow label="Recurrence" value={definition.recurrence.replace('_', ' ')} />
          <InfoRow label="Expected" value={formatPaise(instance.expectedAmountPaise)} />
          <InfoRow label="Default pool" value={defaultPool?.name ?? 'Bills'} />
          {definition.payee ? <InfoRow label="Payee" value={definition.payee} /> : null}
          {definition.note ? <InfoRow label="Note" value={definition.note} /> : null}
          {paidPool ? <InfoRow label="Paid from" value={paidPool.name} /> : null}
          {linkedTransaction ? (
            <InfoRow
              label="Linked expense"
              value={`${formatPaise(linkedTransaction.amountPaise)} on ${linkedTransaction.occurredDate}`}
            />
          ) : null}
        </SurfaceGroup>

        {displayStatus !== 'paid' ? (
          <View style={{ gap: SPACE.sm }}>
            <PrimaryButton
              label="Record expense & mark paid"
              icon="checkmark-circle-outline"
              onPress={() =>
                safePush({
                  pathname: '/flow/entry',
                  params: {
                    type: 'expense',
                    billInstanceId: instance.id,
                    poolId: definition.defaultPoolId ?? vm.billsPoolId ?? undefined,
                    amountPaise: String(instance.expectedAmountPaise),
                    payee: definition.payee ?? definition.name,
                    categoryId: definition.categoryId ?? undefined,
                  },
                })
              }
            />
            <PrimaryButton
              label="Link an existing expense"
              variant="secondary"
              icon="link-outline"
              onPress={() => setShowLinkPicker((v) => !v)}
            />
            <PrimaryButton
              label={displayStatus === 'skipped' ? 'Restore to upcoming' : 'Skip this due date'}
              variant="ghost"
              onPress={async () => {
                if (!db) return;
                await setBillSkippedCommand(db, instance.id, displayStatus !== 'skipped');
                await refresh();
              }}
            />
          </View>
        ) : null}

        {showLinkPicker ? (
          <View>
            <SectionLabel title="SELECT AN UNLINKED EXPENSE" />
            <SurfaceGroup>
              {unlinkedExpenses.length === 0 ? (
                <View style={{ padding: SPACE.lg }}>
                  <Text style={[TYPE.body, { color: colors.textMuted }]}>
                    No unlinked expense transactions available.
                  </Text>
                </View>
              ) : (
                unlinkedExpenses.map((tx, idx) => (
                  <React.Fragment key={tx.id}>
                    {idx > 0 ? <Divider inset={16} /> : null}
                    <Pressable
                      onPress={() => void handleLinkExpense(tx.id)}
                      style={styles.linkRow}
                    >
                      <View style={{ flex: 1 }}>
                        <Text style={[TYPE.headline, { color: colors.textPrimary, fontSize: 15 }]}>
                          {tx.payee ?? 'Expense'}
                        </Text>
                        <Text style={[TYPE.caption, { color: colors.textMuted }]}>
                          {tx.occurredDate} · {poolMap.get(tx.poolId ?? '')?.name ?? '—'}
                        </Text>
                      </View>
                      <Text style={[TYPE.label, TYPE.tabular, { color: colors.expense }]}>
                        {formatPaise(tx.amountPaise)}
                      </Text>
                    </Pressable>
                  </React.Fragment>
                ))
              )}
            </SurfaceGroup>
          </View>
        ) : null}

        <Pressable
          onPress={handleDeleteRule}
          style={[styles.deleteBtn, { borderColor: colors.border }]}
        >
          <Ionicons name="trash-outline" size={18} color={colors.expense} />
          <Text style={[TYPE.label, { color: colors.expense }]}>Delete bill rule</Text>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}

function InfoRow({ label, value }: { label: string; value: string }) {
  const { colors } = useTheme();
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 16 }}>
      <Text style={[TYPE.caption, { color: colors.textMuted }]}>{label}</Text>
      <Text
        style={[
          TYPE.label,
          { color: colors.textPrimary, flexShrink: 1, textAlign: 'right', textTransform: 'capitalize' },
        ]}
      >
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
  hero: {
    alignItems: 'center',
    gap: 6,
    paddingVertical: SPACE.sm,
  },
  linkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: SPACE.lg,
    paddingVertical: 13,
    gap: 12,
  },
  deleteBtn: {
    minHeight: 46,
    borderRadius: RADIUS.md,
    borderWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
});
