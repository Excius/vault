import { Ionicons } from '@expo/vector-icons';
import React, { useState } from 'react';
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
import { QuickAddModal } from '../components/transactions/QuickAddModal';
import { EditableItemCard } from '../components/ui/EditableItemCard';
import { Badge, Button, Card, EmptyState, InputField, SectionHeader } from '../components/ui/Primitives';
import { calculateMandatoryExpenses, normalizeToMonthlyPaise } from '../engine/calculations';
import { formatPaise, paiseToInputString, parseInrToPaise } from '../engine/money';
import { useTheme } from '../hooks/useTheme';
import { useFinanceStore } from '../store/useFinanceStore';
import { FONT_SIZE, RADIUS, SPACING } from '../theme/tokens';
import { Frequency, QuickAddPreset, RecurringExpense } from '../types/finance';

const FREQUENCIES: { key: Frequency; label: string }[] = [
  { key: 'monthly', label: 'Monthly' },
  { key: 'quarterly', label: 'Quarterly' },
  { key: 'yearly', label: 'Yearly' },
  { key: 'weekly', label: 'Weekly' },
  { key: 'biweekly', label: 'Biweekly' },
  { key: 'daily', label: 'Daily' },
  { key: 'one_time', label: 'One-time' },
];

export default function ExpensesScreen() {
  const { colors } = useTheme();
  const recurringExpenses = useFinanceStore((s) => s.recurringExpenses);
  const categories = useFinanceStore((s) => s.categories).filter((c) => c.kind === 'expense');
  const addRecurringExpense = useFinanceStore((s) => s.addRecurringExpense);
  const editRecurringExpense = useFinanceStore((s) => s.editRecurringExpense);
  const toggleRecurringExpense = useFinanceStore((s) => s.toggleRecurringExpense);
  const removeRecurringExpense = useFinanceStore((s) => s.removeRecurringExpense);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<RecurringExpense | null>(null);
  const [logPreset, setLogPreset] = useState<QuickAddPreset | null>(null);
  const [name, setName] = useState('');
  const [amount, setAmount] = useState('');
  const [categoryId, setCategoryId] = useState('cat_rent');
  const [frequency, setFrequency] = useState<Frequency>('monthly');
  const [dueDay, setDueDay] = useState('5');
  const [isEssential, setIsEssential] = useState(true);
  const [isFixed, setIsFixed] = useState(true);

  const totalMandatory = calculateMandatoryExpenses(recurringExpenses);
  const totalAll = calculateMandatoryExpenses(recurringExpenses, { includeOptional: true });

  const openCreateModal = () => {
    setEditing(null);
    setName('');
    setAmount('');
    setCategoryId('cat_rent');
    setFrequency('monthly');
    setDueDay('5');
    setIsEssential(true);
    setIsFixed(true);
    setModalOpen(true);
  };

  const openEditModal = (item: RecurringExpense) => {
    setEditing(item);
    setName(item.name);
    setAmount(paiseToInputString(item.amountPaise));
    setCategoryId(item.categoryId);
    setFrequency(item.frequency);
    setDueDay(String(item.dueDayOfMonth));
    setIsEssential(item.isEssential);
    setIsFixed(item.isFixed);
    setModalOpen(true);
  };

  const handleSave = async () => {
    const parsed = parseInrToPaise(amount);
    if (!name.trim() || parsed === null || parsed <= 0) {
      Alert.alert('Invalid input', 'Enter a name and positive amount.');
      return;
    }
    const parsedDue = Math.max(1, Math.min(31, Number.parseInt(dueDay || '1', 10) || 1));

    if (editing) {
      await editRecurringExpense({
        ...editing,
        name: name.trim(),
        categoryId,
        amountPaise: parsed,
        isFixed,
        frequency,
        dueDayOfMonth: parsedDue,
        isEssential,
      });
    } else {
      await addRecurringExpense({
        name: name.trim(),
        categoryId,
        amountPaise: parsed,
        isFixed,
        frequency,
        dueDayOfMonth: parsedDue,
        accountId: null,
        isEssential,
        isActive: true,
        notes: null,
      });
    }
    setModalOpen(false);
  };

  const freqLabel = (f: Frequency) => FREQUENCIES.find((x) => x.key === f)?.label ?? f;

  return (
    <ScrollView
      keyboardShouldPersistTaps="always"
      style={[styles.root, { backgroundColor: colors.background }]}
      contentContainerStyle={styles.scroll}
    >
      <Card>
        <Text style={[styles.label, { color: colors.textMuted }]}>Reserved Essential Bills / Month</Text>
        <Text style={[styles.big, { color: colors.warning }]}>{formatPaise(totalMandatory)}</Text>
        <Text style={[styles.sub, { color: colors.textSecondary, marginTop: 4 }]}>
          Total incl. optional recurring: {formatPaise(totalAll)} · Quarterly and yearly bills are automatically averaged into your monthly reserve.
        </Text>
      </Card>

      <SectionHeader title="Recurring Items" actionLabel="+ Add Bill" onAction={openCreateModal} />

      {recurringExpenses.length === 0 ? (
        <EmptyState
          icon="repeat-outline"
          title="No recurring expenses"
          description="Add rent, groceries, utilities, quarterly bills, internet, mobile recharge, EMIs, or subscriptions."
          actionLabel="Add Compulsory Expense"
          onAction={openCreateModal}
        />
      ) : (
        recurringExpenses.map((item) => {
          const cat = categories.find((c) => c.id === item.categoryId);
          const monthlyEq = normalizeToMonthlyPaise(item.amountPaise, item.frequency);
          const showMonthlyEq = item.frequency !== 'monthly' && item.frequency !== 'one_time';

          return (
            <EditableItemCard
              key={item.id}
              onEdit={() => openEditModal(item)}
              style={{ marginBottom: SPACING.sm, opacity: item.isActive ? 1 : 0.6 }}
              actions={[
                ...(item.isActive
                  ? [
                      {
                        label: 'Log Paid',
                        icon: 'checkmark-circle-outline' as const,
                        color: colors.accent,
                        onPress: () =>
                          setLogPreset({
                            id: `rec_log_${item.id}`,
                            label: item.name,
                            amountPaise: item.amountPaise,
                            categoryId: item.categoryId,
                            accountId: item.accountId,
                            type: 'expense',
                            icon: 'repeat-outline',
                          }),
                      },
                    ]
                  : []),
                {
                  label: 'Delete',
                  icon: 'trash-outline',
                  color: colors.expense,
                  onPress: () =>
                    Alert.alert('Delete recurring bill?', `Remove "${item.name}"?`, [
                      { text: 'Cancel', style: 'cancel' },
                      {
                        text: 'Delete',
                        style: 'destructive',
                        onPress: () => void removeRecurringExpense(item.id),
                      },
                    ]),
                },
              ]}
            >
              <View style={styles.rowBetween}>
                <View style={{ flex: 1, paddingRight: SPACING.sm }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACING.xs, flexWrap: 'wrap' }}>
                    <Text style={[styles.title, { color: colors.textPrimary }]}>{item.name}</Text>
                    <Badge
                      label={item.isEssential ? 'Essential' : 'Optional'}
                      color={item.isEssential ? colors.warning : colors.textSecondary}
                      backgroundColor={item.isEssential ? colors.warningSoft : colors.surfaceSubtle}
                    />
                    <Badge
                      label={freqLabel(item.frequency)}
                      color={colors.accent}
                      backgroundColor={colors.accentSoft}
                    />
                  </View>
                  <Text style={[styles.sub, { color: colors.textMuted, marginTop: 3 }]}>
                    {cat?.name ?? 'Expense'} · {item.isFixed ? 'Fixed' : 'Variable'} · Due day {item.dueDayOfMonth}
                  </Text>
                  {showMonthlyEq ? (
                    <Text style={[styles.sub, { color: colors.textSecondary, marginTop: 2, fontWeight: '600' }]}>
                      Monthly reserve: {formatPaise(monthlyEq)}/mo
                    </Text>
                  ) : null}
                </View>
                <View style={{ alignItems: 'flex-end', gap: 6 }}>
                  <Text style={[styles.amount, { color: colors.textPrimary }]}>
                    {formatPaise(item.amountPaise)}
                  </Text>
                  <Switch
                    value={item.isActive}
                    onValueChange={(v) => void toggleRecurringExpense(item.id, v)}
                  />
                </View>
              </View>

            </EditableItemCard>
          );
        })
      )}

      <Modal
        visible={modalOpen}
        transparent
        animationType="slide"
        statusBarTranslucent
        onRequestClose={() => setModalOpen(false)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={[styles.modalBg, { backgroundColor: colors.overlay }]}
        >
          <View style={[styles.modalCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Text style={[styles.modalTitle, { color: colors.textPrimary }]}>
              {editing ? 'Edit Recurring Bill' : 'New Recurring Expense'}
            </Text>

            <ScrollView
              keyboardShouldPersistTaps="always"
              showsVerticalScrollIndicator={false}
              style={{ flexShrink: 1 }}
            >
              <InputField label="Name" placeholder="e.g. Rent, Health Insurance" value={name} onChangeText={setName} />
              <InputField label="Amount (₹)" placeholder="12000" keyboardType="decimal-pad" value={amount} onChangeText={setAmount} />

              <Text style={[styles.label, { color: colors.textSecondary, marginBottom: 6 }]}>Timeline / Frequency</Text>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                keyboardShouldPersistTaps="always"
                style={{ marginBottom: SPACING.md }}
              >
                {FREQUENCIES.map((f) => {
                  const active = frequency === f.key;
                  return (
                    <Pressable
                      key={f.key}
                      onPress={() => setFrequency(f.key)}
                      style={[
                        styles.chip,
                        {
                          backgroundColor: active ? colors.accent : colors.surfaceSubtle,
                          borderColor: active ? colors.accent : colors.border,
                        },
                      ]}
                    >
                      <Text
                        style={{
                          color: active ? colors.textInverse : colors.textSecondary,
                          fontWeight: '600',
                          fontSize: FONT_SIZE.xs,
                        }}
                      >
                        {f.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>

              <InputField
                label="Due Day of Month (1–31)"
                placeholder="5"
                keyboardType="number-pad"
                maxLength={2}
                value={dueDay}
                onChangeText={setDueDay}
              />

              <Text style={[styles.label, { color: colors.textSecondary, marginBottom: 6 }]}>Category</Text>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                keyboardShouldPersistTaps="always"
                style={{ marginBottom: SPACING.md }}
              >
                {categories.map((c) => {
                  const active = categoryId === c.id;
                  return (
                    <Pressable
                      key={c.id}
                      onPress={() => setCategoryId(c.id)}
                      style={[
                        styles.chip,
                        {
                          backgroundColor: active ? colors.accent : colors.surfaceSubtle,
                          borderColor: active ? colors.accent : colors.border,
                        },
                      ]}
                    >
                      <Text
                        style={{
                          color: active ? colors.textInverse : colors.textSecondary,
                          fontWeight: '600',
                          fontSize: FONT_SIZE.xs,
                        }}
                      >
                        {c.name}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>

              <View style={styles.switchRow}>
                <Text style={{ color: colors.textPrimary, fontWeight: '600', flex: 1 }}>
                  Essential (reserve before allocation)
                </Text>
                <Switch value={isEssential} onValueChange={setIsEssential} />
              </View>
              <View style={styles.switchRow}>
                <Text style={{ color: colors.textPrimary, fontWeight: '600' }}>Fixed amount</Text>
                <Switch value={isFixed} onValueChange={setIsFixed} />
              </View>
            </ScrollView>

            <View style={{ flexDirection: 'row', gap: SPACING.sm, marginTop: SPACING.md }}>
              <Button label="Cancel" variant="secondary" onPress={() => setModalOpen(false)} style={{ flex: 1 }} />
              <Button
                label={editing ? 'Save Changes' : 'Save Bill'}
                onPress={() => void handleSave()}
                style={{ flex: 1 }}
              />
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      <QuickAddModal
        visible={logPreset !== null}
        initialPreset={logPreset}
        onClose={() => setLogPreset(null)}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scroll: { padding: SPACING.lg, paddingBottom: 40 },
  label: { fontSize: FONT_SIZE.xs, fontWeight: '600' },
  big: { fontSize: FONT_SIZE.display, fontWeight: '800', marginTop: 4 },
  sub: { fontSize: FONT_SIZE.xs, lineHeight: 17 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  title: { fontSize: FONT_SIZE.md, fontWeight: '700' },
  amount: { fontSize: FONT_SIZE.lg, fontWeight: '700' },
  cardActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: SPACING.xl,
    borderTopWidth: 1,
    marginTop: SPACING.sm,
    paddingTop: SPACING.sm,
  },
  actionBtn: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  actionText: { fontSize: FONT_SIZE.xs, fontWeight: '600' },
  switchRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: SPACING.sm },
  modalBg: { flex: 1, justifyContent: 'flex-end' },
  modalCard: {
    borderTopLeftRadius: RADIUS.xl,
    borderTopRightRadius: RADIUS.xl,
    borderTopWidth: 1,
    padding: SPACING.xl,
    maxHeight: '88%',
  },
  modalTitle: { fontSize: FONT_SIZE.xl, fontWeight: '700', marginBottom: SPACING.md },
  chip: {
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    marginRight: SPACING.sm,
  },
});
