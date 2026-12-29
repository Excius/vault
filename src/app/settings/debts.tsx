import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import React, { useMemo, useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  deleteDebtCommand,
  recordDebtPaymentCommand,
  saveDebtCommand,
} from '../../application/commands';
import { showDialog } from '../../design/components/ConfirmDialog';
import { DateStepperField } from '../../design/components/DateStepperField';
import {
  Divider,
  EmptyState,
  Field,
  FilterChip,
  PoolBadge,
  PrimaryButton,
  ProgressBar,
  StatusPill,
  SurfaceGroup,
} from '../../design/components/Primitives';
import { SplitAmount } from '../../design/components/SplitAmount';
import { useTheme } from '../../design/theme';
import { FONT, RADIUS, SHADOW, SPACE, TYPE } from '../../design/tokens';
import { formatShortDate, getTodayDate } from '../../domain/dates';
import { formatPaise, paiseToInputString, parseInrToPaise } from '../../domain/money';
import { Debt, DebtDirection } from '../../domain/types';
import { useVaultStore } from '../../state/useVaultStore';

type DebtTab = 'owed_to_me' | 'i_owe' | 'settled';

export default function DebtsScreen() {
  const { colors } = useTheme();
  const db = useVaultStore((s) => s.db);
  const data = useVaultStore((s) => s.data);
  const refresh = useVaultStore((s) => s.refresh);
  const today = getTodayDate();

  const [tab, setTab] = useState<DebtTab>('owed_to_me');
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Debt | null>(null);
  const [direction, setDirection] = useState<DebtDirection>('owed_to_me');
  const [personName, setPersonName] = useState('');
  const [amountText, setAmountText] = useState('');
  const [hasDueDate, setHasDueDate] = useState(false);
  const [dueDate, setDueDate] = useState(today);
  const [note, setNote] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  const [payDebt, setPayDebt] = useState<Debt | null>(null);
  const [payAmountText, setPayAmountText] = useState('');
  const [payDate, setPayDate] = useState(today);
  const [payNote, setPayNote] = useState('');
  const [payError, setPayError] = useState<string | null>(null);

  const summary = useMemo(() => {
    let toTakePaise = 0;
    let toGivePaise = 0;
    for (const d of data.debts) {
      if (d.isSettled) continue;
      const rem = Math.max(0, d.totalAmountPaise - d.paidAmountPaise);
      if (d.direction === 'owed_to_me') toTakePaise += rem;
      else toGivePaise += rem;
    }
    return { toTakePaise, toGivePaise, netPaise: toTakePaise - toGivePaise };
  }, [data.debts]);

  const items = useMemo(() => {
    if (tab === 'settled') return data.debts.filter((d) => d.isSettled);
    return data.debts.filter((d) => !d.isSettled && d.direction === tab);
  }, [data.debts, tab]);

  const paymentsByDebt = useMemo(() => {
    const map = new Map<string, typeof data.debtPayments>();
    for (const p of data.debtPayments) {
      const arr = map.get(p.debtId) ?? [];
      arr.push(p);
      map.set(p.debtId, arr);
    }
    return map;
  }, [data.debtPayments]);

  function openNewForm(dir: DebtDirection = tab === 'i_owe' ? 'i_owe' : 'owed_to_me') {
    setEditing(null);
    setDirection(dir);
    setPersonName('');
    setAmountText('');
    setHasDueDate(false);
    setDueDate(today);
    setNote('');
    setFormError(null);
    setFormOpen(true);
  }

  function openEditForm(d: Debt) {
    setEditing(d);
    setDirection(d.direction);
    setPersonName(d.personName);
    setAmountText(paiseToInputString(d.totalAmountPaise));
    setHasDueDate(Boolean(d.dueDate));
    setDueDate(d.dueDate ?? today);
    setNote(d.note ?? '');
    setFormError(null);
    setFormOpen(true);
  }

  async function handleSaveDebt() {
    if (!db) return;
    setFormError(null);
    const totalPaise = parseInrToPaise(amountText);
    if (!totalPaise || totalPaise <= 0) {
      setFormError('Enter an amount greater than ₹0.');
      return;
    }
    try {
      await saveDebtCommand(db, {
        id: editing?.id,
        personName,
        direction,
        totalAmountPaise: totalPaise,
        dueDate: hasDueDate ? dueDate : null,
        note: note.trim() || null,
      });
      await refresh();
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setFormOpen(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to save.');
    }
  }

  function openPaymentModal(d: Debt) {
    const rem = Math.max(0, d.totalAmountPaise - d.paidAmountPaise);
    setPayDebt(d);
    setPayAmountText(paiseToInputString(rem));
    setPayDate(today);
    setPayNote('');
    setPayError(null);
  }

  async function handleSavePayment() {
    if (!db || !payDebt) return;
    setPayError(null);
    const paise = parseInrToPaise(payAmountText);
    if (!paise || paise <= 0) {
      setPayError('Enter a payment amount greater than ₹0.');
      return;
    }
    try {
      await recordDebtPaymentCommand(db, {
        debtId: payDebt.id,
        amountPaise: paise,
        paidDate: payDate,
        note: payNote.trim() || null,
      });
      await refresh();
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setPayDebt(null);
    } catch (err) {
      setPayError(err instanceof Error ? err.message : 'Unable to record payment.');
    }
  }

  function confirmDelete(d: Debt) {
    if (!db) return;
    showDialog({
      title: `Delete "${d.personName}"?`,
      message: 'Removes this IOU and its repayment history. Your wallet and pool balances are unaffected.',
      tone: 'danger',
      icon: 'trash-outline',
      confirmLabel: 'Delete',
      onConfirm: async () => {
        await deleteDebtCommand(db, d.id);
        await refresh();
      },
    });
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['bottom']}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {/* Compact editorial summary */}
        <View style={styles.kpiRow}>
          <View style={[styles.kpiTile, { backgroundColor: colors.incomeSoft }]}>
            <Text style={[TYPE.eyebrow, { color: colors.income }]}>TO TAKE</Text>
            <SplitAmount
              amountPaise={summary.toTakePaise}
              size={24}
              color={colors.income}
              mutedColor={colors.income}
              showDecimals={false}
            />
          </View>
          <View style={[styles.kpiTile, { backgroundColor: colors.warningSoft }]}>
            <Text style={[TYPE.eyebrow, { color: colors.warning }]}>TO GIVE</Text>
            <SplitAmount
              amountPaise={summary.toGivePaise}
              size={24}
              color={colors.warning}
              mutedColor={colors.warning}
              showDecimals={false}
            />
          </View>
        </View>

        <View style={[styles.noteBanner, { backgroundColor: colors.surfaceTonal }]}>
          <Ionicons name="information-circle-outline" size={16} color={colors.textSecondary} />
          <Text style={[TYPE.caption, { color: colors.textSecondary, flex: 1 }]}>
            Tracks IOUs separately without changing your wallet balance or pool totals.
          </Text>
        </View>

        <PrimaryButton
          label="Add person / IOU"
          icon="add"
          onPress={() => openNewForm()}
        />

        {/* Segmented Tabs */}
        <View style={[styles.segment, { backgroundColor: colors.surfaceTonal }]}>
          {(
            [
              ['owed_to_me', 'Owed to me'],
              ['i_owe', 'I owe'],
              ['settled', 'Settled'],
            ] as [DebtTab, string][]
          ).map(([k, label]) => {
            const active = tab === k;
            return (
              <Pressable
                key={k}
                onPress={() => setTab(k)}
                style={[
                  styles.segBtn,
                  active ? [SHADOW.soft, { backgroundColor: colors.surface }] : null,
                ]}
              >
                <Text
                  style={[
                    TYPE.label,
                    { fontSize: 12, color: active ? colors.textPrimary : colors.textMuted },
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
            icon={tab === 'settled' ? 'checkmark-done-outline' : 'people-outline'}
            title={
              tab === 'owed_to_me'
                ? 'Nobody owes you right now'
                : tab === 'i_owe'
                  ? 'You owe nobody right now'
                  : 'No settled IOUs yet'
            }
            message={
              tab === 'settled'
                ? 'Completed repayments move here automatically.'
                : 'Keep track of money lent to or borrowed from friends, family, or roommates.'
            }
          />
        ) : (
          <View style={{ gap: SPACE.md }}>
            {items.map((d) => {
              const remaining = Math.max(0, d.totalAmountPaise - d.paidAmountPaise);
              const progress = d.totalAmountPaise > 0 ? d.paidAmountPaise / d.totalAmountPaise : 0;
              const isOverdue = !d.isSettled && d.dueDate !== null && d.dueDate < today;
              const toneColor = d.direction === 'owed_to_me' ? colors.income : colors.warning;
              const payments = paymentsByDebt.get(d.id) ?? [];

              return (
                <SurfaceGroup key={d.id} style={{ padding: SPACE.lg, gap: SPACE.md }}>
                  <View style={styles.rowTop}>
                    <PoolBadge
                      icon={d.direction === 'owed_to_me' ? 'arrow-down-outline' : 'arrow-up-outline'}
                      color={toneColor}
                      size={40}
                    />
                    <View style={{ flex: 1, gap: 2 }}>
                      <Text style={[TYPE.headline, { color: colors.textPrimary, fontSize: 16 }]}>
                        {d.personName}
                      </Text>
                      <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
                        <StatusPill
                          label={d.direction === 'owed_to_me' ? 'To take' : 'To give'}
                          tone={d.direction === 'owed_to_me' ? 'income' : 'warning'}
                        />
                        {d.dueDate ? (
                          <StatusPill
                            label={isOverdue ? `Overdue · ${formatShortDate(d.dueDate)}` : `Due ${formatShortDate(d.dueDate)}`}
                            tone={isOverdue ? 'expense' : 'neutral'}
                          />
                        ) : null}
                      </View>
                    </View>
                    <View style={{ alignItems: 'flex-end' }}>
                      <Text style={[TYPE.headline, TYPE.tabular, { color: toneColor, fontSize: 16 }]}>
                        {formatPaise(d.isSettled ? d.totalAmountPaise : remaining)}
                      </Text>
                      {!d.isSettled && d.paidAmountPaise > 0 ? (
                        <Text style={[TYPE.caption, TYPE.tabular, { color: colors.textMuted }]}>
                          of {formatPaise(d.totalAmountPaise)}
                        </Text>
                      ) : null}
                    </View>
                  </View>

                  {d.paidAmountPaise > 0 && !d.isSettled ? (
                    <ProgressBar progress={progress} color={toneColor} height={5} />
                  ) : null}

                  {d.note ? (
                    <Text style={[TYPE.caption, { color: colors.textSecondary }]}>{d.note}</Text>
                  ) : null}

                  {payments.length > 0 ? (
                    <View style={{ borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border, paddingTop: 8, gap: 4 }}>
                      {payments.slice(0, 3).map((p) => (
                        <View key={p.id} style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                          <Text style={[TYPE.caption, { color: colors.textMuted }]}>
                            Paid {formatShortDate(p.paidDate)}{p.note ? ` · ${p.note}` : ''}
                          </Text>
                          <Text style={[TYPE.caption, TYPE.tabular, { color: colors.textSecondary, fontFamily: FONT.semibold }]}>
                            {formatPaise(p.amountPaise)}
                          </Text>
                        </View>
                      ))}
                    </View>
                  ) : null}

                  <View style={styles.cardActions}>
                    {!d.isSettled ? (
                      <PrimaryButton
                        label="Record payment"
                        variant="secondary"
                        onPress={() => openPaymentModal(d)}
                        style={{ flex: 1, minHeight: 40 }}
                      />
                    ) : null}
                    <Pressable
                      onPress={() => openEditForm(d)}
                      style={[styles.iconAction, { backgroundColor: colors.surfaceTonal }]}
                      accessibilityLabel={`Edit ${d.personName}`}
                    >
                      <Ionicons name="create-outline" size={18} color={colors.textPrimary} />
                    </Pressable>
                    <Pressable
                      onPress={() => confirmDelete(d)}
                      style={[styles.iconAction, { backgroundColor: colors.expenseSoft }]}
                      accessibilityLabel={`Delete ${d.personName}`}
                    >
                      <Ionicons name="trash-outline" size={18} color={colors.expense} />
                    </Pressable>
                  </View>
                </SurfaceGroup>
              );
            })}
          </View>
        )}
      </ScrollView>

      {/* Add / Edit Debt Modal */}
      <Modal
        visible={formOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setFormOpen(false)}
      >
        <Pressable style={[styles.backdrop, { backgroundColor: colors.overlay }]} onPress={() => setFormOpen(false)}>
          <Pressable
            style={[styles.sheet, SHADOW.floating, { backgroundColor: colors.surface }]}
            onPress={() => {}}
          >
            <ScrollView contentContainerStyle={{ gap: SPACE.md }} keyboardShouldPersistTaps="handled">
              <Text style={[TYPE.titleMedium, { color: colors.textPrimary }]}>
                {editing ? 'Edit IOU' : 'New IOU'}
              </Text>

              <View style={{ flexDirection: 'row', gap: 8 }}>
                <FilterChip
                  label="Owed to me"
                  icon="arrow-down-outline"
                  selected={direction === 'owed_to_me'}
                  onPress={() => setDirection('owed_to_me')}
                />
                <FilterChip
                  label="I owe"
                  icon="arrow-up-outline"
                  selected={direction === 'i_owe'}
                  onPress={() => setDirection('i_owe')}
                />
              </View>

              <Field
                label="Person"
                placeholder="e.g. Rahul, Priya, Roommate"
                value={personName}
                onChangeText={setPersonName}
              />
              <Field
                label="Amount (₹)"
                placeholder="e.g. 2000"
                value={amountText}
                onChangeText={(t) => setAmountText(t.replace(/[^0-9.]/g, ''))}
                keyboardType="decimal-pad"
              />

              <View style={{ gap: 8 }}>
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <FilterChip
                    label="No due date"
                    selected={!hasDueDate}
                    onPress={() => setHasDueDate(false)}
                  />
                  <FilterChip
                    label="Set due date"
                    selected={hasDueDate}
                    onPress={() => setHasDueDate(true)}
                  />
                </View>
                {hasDueDate ? (
                  <DateStepperField label="Due date" value={dueDate} onChange={setDueDate} />
                ) : null}
              </View>

              <Field
                label="Note (optional)"
                placeholder="e.g. Goa split, dinner bill"
                value={note}
                onChangeText={setNote}
              />

              {formError ? (
                <Text style={[TYPE.caption, { color: colors.expense }]}>{formError}</Text>
              ) : null}

              <View style={{ flexDirection: 'row', gap: SPACE.sm, paddingTop: 4 }}>
                <PrimaryButton label="Cancel" variant="secondary" onPress={() => setFormOpen(false)} style={{ flex: 1 }} />
                <PrimaryButton label={editing ? 'Save' : 'Add'} onPress={() => void handleSaveDebt()} style={{ flex: 1 }} />
              </View>
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>

      {/* Record Payment Modal */}
      <Modal
        visible={payDebt !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setPayDebt(null)}
      >
        <Pressable style={[styles.backdrop, { backgroundColor: colors.overlay }]} onPress={() => setPayDebt(null)}>
          <Pressable
            style={[styles.sheet, SHADOW.floating, { backgroundColor: colors.surface }]}
            onPress={() => {}}
          >
            {payDebt ? (
              <ScrollView contentContainerStyle={{ gap: SPACE.md }} keyboardShouldPersistTaps="handled">
                <Text style={[TYPE.titleMedium, { color: colors.textPrimary }]}>
                  Payment · {payDebt.personName}
                </Text>
                <Text style={[TYPE.caption, TYPE.tabular, { color: colors.textSecondary }]}>
                  Remaining: {formatPaise(Math.max(0, payDebt.totalAmountPaise - payDebt.paidAmountPaise))}
                </Text>

                <TextInput
                  value={payAmountText}
                  onChangeText={(t) => setPayAmountText(t.replace(/[^0-9.]/g, ''))}
                  keyboardType="decimal-pad"
                  placeholder="0"
                  placeholderTextColor={colors.textMuted}
                  style={[
                    styles.payInput,
                    TYPE.tabular,
                    { backgroundColor: colors.surfaceTonal, color: colors.textPrimary },
                  ]}
                />

                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <FilterChip
                    label="Half"
                    selected={false}
                    onPress={() => {
                      const rem = Math.max(0, payDebt.totalAmountPaise - payDebt.paidAmountPaise);
                      setPayAmountText(paiseToInputString(Math.floor(rem / 2)));
                    }}
                  />
                  <FilterChip
                    label="Full remaining"
                    selected={false}
                    onPress={() => {
                      const rem = Math.max(0, payDebt.totalAmountPaise - payDebt.paidAmountPaise);
                      setPayAmountText(paiseToInputString(rem));
                    }}
                  />
                </View>

                <DateStepperField label="Payment date" value={payDate} onChange={setPayDate} />
                <Field label="Note (optional)" placeholder="e.g. UPI" value={payNote} onChangeText={setPayNote} />

                {payError ? (
                  <Text style={[TYPE.caption, { color: colors.expense }]}>{payError}</Text>
                ) : null}

                <Divider />
                <View style={{ flexDirection: 'row', gap: SPACE.sm }}>
                  <PrimaryButton label="Cancel" variant="secondary" onPress={() => setPayDebt(null)} style={{ flex: 1 }} />
                  <PrimaryButton label="Save payment" onPress={() => void handleSavePayment()} style={{ flex: 1 }} />
                </View>
              </ScrollView>
            ) : null}
          </Pressable>
        </Pressable>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingHorizontal: SPACE.xl,
    paddingTop: SPACE.md,
    paddingBottom: SPACE.xxxl,
    gap: SPACE.lg,
  },
  kpiRow: {
    flexDirection: 'row',
    gap: 12,
  },
  kpiTile: {
    flex: 1,
    borderRadius: RADIUS.lg,
    padding: SPACE.lg,
    gap: 4,
  },
  noteBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: SPACE.md,
    paddingVertical: 10,
    borderRadius: RADIUS.md,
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
  rowTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  cardActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  iconAction: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  backdrop: {
    flex: 1,
    justifyContent: 'center',
    paddingHorizontal: SPACE.xl,
  },
  sheet: {
    borderRadius: 26,
    padding: SPACE.xl,
    maxHeight: '88%',
  },
  payInput: {
    fontFamily: FONT.bold,
    fontSize: 28,
    height: 58,
    borderRadius: RADIUS.md,
    paddingHorizontal: SPACE.lg,
    textAlign: 'center',
  },
});
