import React, { useMemo, useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import { DatePickerField } from '../components/ui/DatePickerField';
import { EditableItemCard } from '../components/ui/EditableItemCard';
import { Badge, Button, Card, EmptyState, InputField, ProgressBar, SectionHeader } from '../components/ui/Primitives';
import { toISODate } from '../engine/date';
import { formatPaise, paiseToInputString, parseInrToPaise } from '../engine/money';
import { useTheme } from '../hooks/useTheme';
import { useFinanceStore } from '../store/useFinanceStore';
import { FONT_SIZE, RADIUS, SPACING } from '../theme/tokens';
import { Debt, DebtDirection } from '../types/finance';

export default function DebtsScreen() {
  const { colors } = useTheme();
  const debts = useFinanceStore((s) => s.debts);
  const accounts = useFinanceStore((s) => s.accounts).filter((a) => a.isActive);
  const addDebt = useFinanceStore((s) => s.addDebt);
  const editDebt = useFinanceStore((s) => s.editDebt);
  const payDebt = useFinanceStore((s) => s.payDebt);
  const removeDebt = useFinanceStore((s) => s.removeDebt);

  const [addModalOpen, setAddModalOpen] = useState(false);
  const [editing, setEditing] = useState<Debt | null>(null);
  const [personName, setPersonName] = useState('');
  const [direction, setDirection] = useState<DebtDirection>('i_owe');
  const [amountInput, setAmountInput] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [notes, setNotes] = useState('');

  const [payModalDebt, setPayModalDebt] = useState<Debt | null>(null);
  const [payAmountInput, setPayAmountInput] = useState('');
  const [linkAccount, setLinkAccount] = useState(false);
  const [selectedAccountId, setSelectedAccountId] = useState('');

  const today = toISODate(new Date());

  const stats = useMemo(() => {
    let iOwePaise = 0;
    let owedToMePaise = 0;
    for (const d of debts) {
      if (d.isSettled) continue;
      const rem = Math.max(0, d.totalAmountPaise - d.paidAmountPaise);
      if (d.direction === 'i_owe') iOwePaise += rem;
      else owedToMePaise += rem;
    }
    return { iOwePaise, owedToMePaise };
  }, [debts]);

  const activeDebts = debts.filter((d) => !d.isSettled);
  const settledDebts = debts.filter((d) => d.isSettled);

  const openCreateModal = () => {
    setEditing(null);
    setPersonName('');
    setDirection('i_owe');
    setAmountInput('');
    setDueDate('');
    setNotes('');
    setAddModalOpen(true);
  };

  const openEditModal = (debt: Debt) => {
    setEditing(debt);
    setPersonName(debt.personName);
    setDirection(debt.direction);
    setAmountInput(paiseToInputString(debt.totalAmountPaise));
    setDueDate(debt.dueDate ?? '');
    setNotes(debt.notes ?? '');
    setAddModalOpen(true);
  };

  const handleSave = async () => {
    const total = parseInrToPaise(amountInput);
    if (!personName.trim() || total === null || total <= 0) {
      Alert.alert('Invalid input', 'Enter a person name and a positive amount.');
      return;
    }
    if (dueDate.trim() && !/^\d{4}-\d{2}-\d{2}$/.test(dueDate.trim())) {
      Alert.alert('Invalid due date', 'Leave blank or select a valid due date.');
      return;
    }

    if (editing) {
      await editDebt({
        ...editing,
        personName: personName.trim(),
        direction,
        totalAmountPaise: total,
        dueDate: dueDate.trim() || null,
        notes: notes.trim() || null,
      });
    } else {
      await addDebt({
        personName: personName.trim(),
        direction,
        totalAmountPaise: total,
        paidAmountPaise: 0,
        dueDate: dueDate.trim() || null,
        notes: notes.trim() || null,
      });
    }

    setAddModalOpen(false);
  };

  const openPayModal = (debt: Debt) => {
    const rem = Math.max(0, debt.totalAmountPaise - debt.paidAmountPaise);
    setPayModalDebt(debt);
    setPayAmountInput(paiseToInputString(rem));
    setLinkAccount(false);
    setSelectedAccountId(accounts[0]?.id ?? '');
  };

  const handleRecordPayment = async () => {
    if (!payModalDebt) return;
    const payPaise = parseInrToPaise(payAmountInput);
    if (payPaise === null || payPaise <= 0) {
      Alert.alert('Invalid amount', 'Enter a positive payment amount.');
      return;
    }
    const accountId = linkAccount ? selectedAccountId || accounts[0]?.id || null : null;
    await payDebt(payModalDebt.id, payPaise, accountId);
    setPayModalDebt(null);
  };

  const confirmDelete = (debt: Debt) => {
    Alert.alert('Delete debt entry?', `Remove "${debt.personName}" from your debt list?`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => void removeDebt(debt.id) },
    ]);
  };

  const renderDebtCard = (d: Debt) => {
    const remaining = Math.max(0, d.totalAmountPaise - d.paidAmountPaise);
    const pct = Math.min(100, Math.round((d.paidAmountPaise / d.totalAmountPaise) * 100));
    const isOverdue = !d.isSettled && d.dueDate !== null && d.dueDate < today;
    const isIOwe = d.direction === 'i_owe';

    return (
      <EditableItemCard
        key={d.id}
        onEdit={() => openEditModal(d)}
        style={{ marginBottom: SPACING.sm, opacity: d.isSettled ? 0.65 : 1 }}
        actions={[
          ...(!d.isSettled
            ? [
                {
                  label: isIOwe ? 'Record Payment' : 'Mark Received',
                  icon: 'checkmark-circle-outline' as const,
                  color: colors.accent,
                  onPress: () => openPayModal(d),
                },
              ]
            : []),
          {
            label: 'Delete',
            icon: 'trash-outline',
            color: colors.expense,
            onPress: () => confirmDelete(d),
          },
        ]}
      >
        <View style={styles.rowBetween}>
          <View style={{ flex: 1, paddingRight: SPACING.sm }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACING.xs, flexWrap: 'wrap' }}>
              <Text style={[styles.title, { color: colors.textPrimary }]}>{d.personName}</Text>
              <Badge
                label={d.isSettled ? 'Settled' : isIOwe ? 'I owe' : 'Owed to me'}
                color={d.isSettled ? colors.income : isIOwe ? colors.expense : colors.income}
                backgroundColor={
                  d.isSettled ? colors.incomeSoft : isIOwe ? colors.expenseSoft : colors.incomeSoft
                }
              />
              {isOverdue ? (
                <Badge label="Overdue" color={colors.warning} backgroundColor={colors.warningSoft} />
              ) : null}
            </View>
            {d.notes ? (
              <Text style={[styles.sub, { color: colors.textSecondary, marginTop: 2 }]}>{d.notes}</Text>
            ) : null}
            {d.dueDate ? (
              <Text style={[styles.sub, { color: isOverdue ? colors.warning : colors.textMuted, marginTop: 2 }]}>
                Due: {d.dueDate}
              </Text>
            ) : null}
          </View>
          <View style={{ alignItems: 'flex-end' }}>
            <Text style={[styles.amount, { color: isIOwe && !d.isSettled ? colors.expense : colors.textPrimary }]}>
              {formatPaise(d.isSettled ? d.totalAmountPaise : remaining)}
            </Text>
            <Text style={[styles.sub, { color: colors.textMuted }]}>
              {d.isSettled ? 'Paid in full' : `of ${formatPaise(d.totalAmountPaise)}`}
            </Text>
          </View>
        </View>

        <View style={{ marginTop: SPACING.sm }}>
          <ProgressBar progress={pct} color={d.isSettled ? colors.income : isIOwe ? colors.expense : colors.accent} height={6} />
        </View>
      </EditableItemCard>
    );
  };

  return (
    <ScrollView
      keyboardShouldPersistTaps="always"
      style={[styles.root, { backgroundColor: colors.background }]}
      contentContainerStyle={styles.scroll}
    >
      <Card>
        <View style={styles.summaryRow}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.label, { color: colors.textMuted }]}>I Need to Pay</Text>
            <Text style={[styles.big, { color: colors.expense }]}>{formatPaise(stats.iOwePaise)}</Text>
          </View>
          <View style={[styles.divider, { backgroundColor: colors.border }]} />
          <View style={{ flex: 1, paddingLeft: SPACING.md }}>
            <Text style={[styles.label, { color: colors.textMuted }]}>Owed to Me</Text>
            <Text style={[styles.big, { color: colors.income }]}>{formatPaise(stats.owedToMePaise)}</Text>
          </View>
        </View>
        <Text style={[styles.sub, { color: colors.textMuted, marginTop: SPACING.sm }]}>
          Keep track of money borrowed from friends or family. When you record a payment, you can optionally deduct it from a bank/cash account.
        </Text>
      </Card>

      <SectionHeader title="Active Debts" actionLabel="+ Add Debt" onAction={openCreateModal} />
      {activeDebts.length === 0 ? (
        <EmptyState
          icon="people-outline"
          title="No pending debts"
          description="You are all clear! Add someone here whenever you need to remember to pay them back."
          actionLabel="Add Debt"
          onAction={openCreateModal}
        />
      ) : (
        activeDebts.map(renderDebtCard)
      )}

      {settledDebts.length > 0 ? (
        <>
          <SectionHeader title="Settled History" />
          {settledDebts.map(renderDebtCard)}
        </>
      ) : null}

      {/* Add / Edit Debt Modal */}
      <Modal
        visible={addModalOpen}
        transparent
        animationType="slide"
        statusBarTranslucent
        onRequestClose={() => setAddModalOpen(false)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={[styles.modalBg, { backgroundColor: colors.overlay }]}
        >
          <View style={[styles.modalCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Text style={[styles.modalTitle, { color: colors.textPrimary }]}>
              {editing ? 'Edit Debt / IOU' : 'Add Debt / IOU'}
            </Text>

            <ScrollView
              keyboardShouldPersistTaps="always"
              showsVerticalScrollIndicator={false}
              style={{ flexShrink: 1 }}
            >
              <View style={styles.dirRow}>
                {(
                  [
                    { key: 'i_owe', label: 'I need to pay' },
                    { key: 'owed_to_me', label: 'They owe me' },
                  ] as const
                ).map((opt) => {
                  const active = direction === opt.key;
                  return (
                    <Pressable
                      key={opt.key}
                      onPress={() => setDirection(opt.key)}
                      style={[
                        styles.dirBtn,
                        {
                          backgroundColor: active ? colors.accentSoft : colors.surfaceSubtle,
                          borderColor: active ? colors.accent : colors.border,
                        },
                      ]}
                    >
                      <Text
                        style={{
                          fontSize: FONT_SIZE.sm,
                          fontWeight: '600',
                          color: active ? colors.accent : colors.textSecondary,
                        }}
                      >
                        {opt.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              <InputField label="Person Name" placeholder="e.g. Rahul, Mom" value={personName} onChangeText={setPersonName} />
              <InputField label="Amount (₹)" placeholder="1500" keyboardType="decimal-pad" value={amountInput} onChangeText={setAmountInput} />
              <DatePickerField
                label="Due Date (optional)"
                mode="date"
                value={dueDate}
                onChange={setDueDate}
                placeholder="Select due date"
              />
              <InputField label="Note (optional)" placeholder="e.g. Split dinner, borrowed for cab" value={notes} onChangeText={setNotes} />
            </ScrollView>

            <View style={styles.btnRow}>
              <Button label="Cancel" variant="secondary" onPress={() => setAddModalOpen(false)} style={{ flex: 1 }} />
              <Button label={editing ? 'Save Changes' : 'Save Debt'} onPress={() => void handleSave()} style={{ flex: 1 }} />
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Record Payment Modal */}
      <Modal
        visible={payModalDebt !== null}
        transparent
        animationType="slide"
        statusBarTranslucent
        onRequestClose={() => setPayModalDebt(null)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={[styles.modalBg, { backgroundColor: colors.overlay }]}
        >
          <View style={[styles.modalCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Text style={[styles.modalTitle, { color: colors.textPrimary }]}>
              {payModalDebt?.direction === 'i_owe' ? 'Record Payment' : 'Mark Received'}
            </Text>
            <Text style={[styles.sub, { color: colors.textSecondary, marginBottom: SPACING.md }]}>
              {payModalDebt?.personName} · Remaining{' '}
              {formatPaise(
                Math.max(0, (payModalDebt?.totalAmountPaise ?? 0) - (payModalDebt?.paidAmountPaise ?? 0))
              )}
            </Text>
            <InputField
              label="Amount (₹)"
              keyboardType="decimal-pad"
              value={payAmountInput}
              onChangeText={setPayAmountInput}
            />

            <View style={styles.switchRow}>
              <Text style={{ color: colors.textPrimary, fontWeight: '600', flex: 1, paddingRight: SPACING.sm }}>
                {payModalDebt?.direction === 'i_owe'
                  ? 'Also deduct from an account'
                  : 'Also add to an account'}
              </Text>
              <Switch value={linkAccount} onValueChange={setLinkAccount} />
            </View>

            {linkAccount && accounts.length > 0 ? (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="always" style={{ marginBottom: SPACING.md }}>
                {accounts.map((acc) => {
                  const selected = acc.id === (selectedAccountId || accounts[0]?.id);
                  return (
                    <Pressable
                      key={acc.id}
                      onPress={() => setSelectedAccountId(acc.id)}
                      style={[
                        styles.chip,
                        {
                          backgroundColor: selected ? colors.accentSoft : colors.surfaceSubtle,
                          borderColor: selected ? colors.accent : colors.border,
                        },
                      ]}
                    >
                      <Text
                        style={{
                          fontSize: FONT_SIZE.xs,
                          fontWeight: '600',
                          color: selected ? colors.accent : colors.textSecondary,
                        }}
                      >
                        {acc.name}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
            ) : null}

            <View style={styles.btnRow}>
              <Button label="Cancel" variant="secondary" onPress={() => setPayModalDebt(null)} style={{ flex: 1 }} />
              <Button label="Save Payment" onPress={() => void handleRecordPayment()} style={{ flex: 1 }} />
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scroll: { padding: SPACING.lg, paddingBottom: 40 },
  summaryRow: { flexDirection: 'row', alignItems: 'center' },
  divider: { width: 1, height: 42 },
  label: { fontSize: FONT_SIZE.xs, fontWeight: '600' },
  big: { fontSize: FONT_SIZE.xxl, fontWeight: '800', marginTop: 2 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  title: { fontSize: FONT_SIZE.md, fontWeight: '700' },
  sub: { fontSize: FONT_SIZE.xs, lineHeight: 17 },
  amount: { fontSize: FONT_SIZE.lg, fontWeight: '700' },
  modalBg: { flex: 1, justifyContent: 'flex-end' },
  modalCard: {
    borderTopLeftRadius: RADIUS.xl,
    borderTopRightRadius: RADIUS.xl,
    borderTopWidth: 1,
    padding: SPACING.xl,
    maxHeight: '88%',
  },
  modalTitle: { fontSize: FONT_SIZE.xl, fontWeight: '700', marginBottom: SPACING.md },
  dirRow: { flexDirection: 'row', gap: SPACING.sm, marginBottom: SPACING.md },
  dirBtn: {
    flex: 1,
    paddingVertical: SPACING.sm,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    alignItems: 'center',
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: SPACING.sm,
  },
  chip: {
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    marginRight: SPACING.sm,
  },
  btnRow: { flexDirection: 'row', gap: SPACING.sm, marginTop: SPACING.md },
});
