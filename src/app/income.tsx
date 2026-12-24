import React, { useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { DatePickerField } from '../components/ui/DatePickerField';
import { EditableItemCard } from '../components/ui/EditableItemCard';
import { Badge, Button, Card, EmptyState, InputField, SectionHeader } from '../components/ui/Primitives';
import { calculatePlannedMonthlyIncome } from '../engine/calculations';
import { formatPaise, paiseToInputString, parseInrToPaise } from '../engine/money';
import { useTheme } from '../hooks/useTheme';
import { useFinanceStore } from '../store/useFinanceStore';
import { FONT_SIZE, RADIUS, SPACING } from '../theme/tokens';
import { IncomeSource } from '../types/finance';

const KINDS: IncomeSource['kind'][] = ['stipend', 'salary', 'bonus', 'variable', 'additional'];

export default function IncomeScreen() {
  const { colors } = useTheme();
  const selectedMonth = useFinanceStore((s) => s.selectedMonth);
  const incomeSources = useFinanceStore((s) => s.incomeSources);
  const addIncomeSource = useFinanceStore((s) => s.addIncomeSource);
  const editIncomeSource = useFinanceStore((s) => s.editIncomeSource);
  const removeIncomeSource = useFinanceStore((s) => s.removeIncomeSource);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<IncomeSource | null>(null);
  const [name, setName] = useState('');
  const [kind, setKind] = useState<IncomeSource['kind']>('stipend');
  const [takeHome, setTakeHome] = useState('');
  const [ctcAnnual, setCtcAnnual] = useState('');
  const [fromMonth, setFromMonth] = useState(selectedMonth);
  const [toMonth, setToMonth] = useState('');

  const plannedThisMonth = calculatePlannedMonthlyIncome(incomeSources, selectedMonth);

  const openCreateModal = () => {
    setEditing(null);
    setName('');
    setKind('stipend');
    setTakeHome('');
    setCtcAnnual('');
    setFromMonth(selectedMonth);
    setToMonth('');
    setModalOpen(true);
  };

  const openEditModal = (src: IncomeSource) => {
    setEditing(src);
    setName(src.name);
    setKind(src.kind);
    setTakeHome(paiseToInputString(src.expectedTakeHomePaise));
    setCtcAnnual(
      src.reportedCtcAnnualPaise !== null ? paiseToInputString(src.reportedCtcAnnualPaise) : ''
    );
    setFromMonth(src.effectiveFromMonth);
    setToMonth(src.effectiveToMonth ?? '');
    setModalOpen(true);
  };

  const handleSave = async () => {
    const parsedTakeHome = parseInrToPaise(takeHome);
    if (!name.trim() || parsedTakeHome === null || parsedTakeHome < 0) {
      Alert.alert('Invalid input', 'Enter a name and valid monthly take-home amount.');
      return;
    }
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(fromMonth)) {
      Alert.alert('Invalid start month', 'Select a valid start month.');
      return;
    }
    if (toMonth.trim() && !/^\d{4}-(0[1-9]|1[0-2])$/.test(toMonth.trim())) {
      Alert.alert('Invalid end month', 'Leave blank or select a valid end month.');
      return;
    }

    const parsedCtc = ctcAnnual.trim() ? parseInrToPaise(ctcAnnual) : null;

    if (editing) {
      await editIncomeSource({
        ...editing,
        name: name.trim(),
        kind,
        expectedTakeHomePaise: parsedTakeHome,
        reportedCtcAnnualPaise: parsedCtc,
        effectiveFromMonth: fromMonth.trim(),
        effectiveToMonth: toMonth.trim() || null,
      });
    } else {
      await addIncomeSource({
        name: name.trim(),
        kind,
        expectedTakeHomePaise: parsedTakeHome,
        reportedCtcAnnualPaise: parsedCtc,
        frequency: 'monthly',
        creditDayOfMonth: 1,
        effectiveFromMonth: fromMonth.trim(),
        effectiveToMonth: toMonth.trim() || null,
        accountId: null,
        isActive: true,
        notes: null,
      });
    }

    setModalOpen(false);
  };

  return (
    <ScrollView
      keyboardShouldPersistTaps="always"
      style={[styles.root, { backgroundColor: colors.background }]}
      contentContainerStyle={styles.scroll}
    >
      <Card>
        <Text style={[styles.label, { color: colors.textMuted }]}>Planned Take-Home ({selectedMonth})</Text>
        <Text style={[styles.big, { color: colors.income }]}>{formatPaise(plannedThisMonth)}</Text>
        <Text style={[styles.note, { color: colors.textSecondary }]}>
          CTC is stored purely for reference. Budgets always use actual or entered monthly take-home income.
        </Text>
      </Card>

      <SectionHeader title="Configured Income" actionLabel="+ Add" onAction={openCreateModal} />

      {incomeSources.length === 0 ? (
        <EmptyState
          icon="cash-outline"
          title="No income sources yet"
          description="Add your internship stipend (e.g. Jan–Jun 2027: ₹75,000) or scheduled salary changes."
          actionLabel="Add Income Source"
          onAction={openCreateModal}
        />
      ) : (
        incomeSources.map((src) => (
          <EditableItemCard
            key={src.id}
            onEdit={() => openEditModal(src)}
            style={{ marginBottom: SPACING.sm }}
            actions={[
              {
                label: 'Remove',
                icon: 'trash-outline',
                color: colors.expense,
                onPress: () =>
                  Alert.alert('Remove income source?', src.name, [
                    { text: 'Cancel', style: 'cancel' },
                    {
                      text: 'Remove',
                      style: 'destructive',
                      onPress: () => void removeIncomeSource(src.id),
                    },
                  ]),
              },
            ]}
          >
            <View style={styles.rowBetween}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.title, { color: colors.textPrimary }]}>{src.name}</Text>
                <Text style={[styles.sub, { color: colors.textMuted }]}>
                  {src.effectiveFromMonth} → {src.effectiveToMonth ?? 'Ongoing'} · {src.frequency}
                </Text>
              </View>
              <View style={{ alignItems: 'flex-end', gap: 4 }}>
                <Text style={[styles.amount, { color: colors.income }]}>
                  {formatPaise(src.expectedTakeHomePaise)}
                </Text>
                <Badge label={src.kind} color={colors.accent} backgroundColor={colors.accentSoft} />
              </View>
            </View>
            {src.reportedCtcAnnualPaise ? (
              <Text style={[styles.ctcNote, { color: colors.textMuted }]}>
                Reference CTC: {formatPaise(src.reportedCtcAnnualPaise, { compact: true })}/yr (not used as take-home)
              </Text>
            ) : null}
          </EditableItemCard>
        ))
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
              {editing ? 'Edit Income Source' : 'Add Income Source'}
            </Text>
            <ScrollView
              keyboardShouldPersistTaps="always"
              showsVerticalScrollIndicator={false}
              style={{ flexShrink: 1 }}
            >
              <InputField label="Name" placeholder="e.g. Internship Stipend" value={name} onChangeText={setName} />
              <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="always" style={{ marginBottom: SPACING.md }}>
                {KINDS.map((k) => {
                  const active = kind === k;
                  return (
                    <Pressable
                      key={k}
                      onPress={() => setKind(k)}
                      style={[
                        styles.chip,
                        {
                          backgroundColor: active ? colors.accent : colors.surfaceSubtle,
                          borderColor: active ? colors.accent : colors.border,
                        },
                      ]}
                    >
                      <Text style={{ color: active ? colors.textInverse : colors.textSecondary, fontWeight: '600', fontSize: FONT_SIZE.xs, textTransform: 'capitalize' }}>
                        {k}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
              <InputField label="Monthly Take-Home (₹)" placeholder="75000" keyboardType="decimal-pad" value={takeHome} onChangeText={setTakeHome} />
              <InputField label="Annual CTC Reference (₹, optional)" placeholder="1800000" keyboardType="decimal-pad" value={ctcAnnual} onChangeText={setCtcAnnual} />
              <DatePickerField
                label="Effective From"
                mode="month"
                value={fromMonth}
                onChange={setFromMonth}
                placeholder="Select start month"
                allowClear={false}
              />
              <DatePickerField
                label="Effective To (optional)"
                mode="month"
                value={toMonth}
                onChange={setToMonth}
                placeholder="Ongoing (no end month)"
              />
            </ScrollView>
            <View style={{ flexDirection: 'row', gap: SPACING.sm, marginTop: SPACING.md }}>
              <Button label="Cancel" variant="secondary" onPress={() => setModalOpen(false)} style={{ flex: 1 }} />
              <Button label={editing ? 'Save Changes' : 'Save Income'} onPress={() => void handleSave()} style={{ flex: 1 }} />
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
  label: { fontSize: FONT_SIZE.xs, fontWeight: '600' },
  big: { fontSize: FONT_SIZE.display, fontWeight: '800', marginTop: 4 },
  note: { fontSize: FONT_SIZE.xs, marginTop: SPACING.sm, lineHeight: 18 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  title: { fontSize: FONT_SIZE.md, fontWeight: '700' },
  sub: { fontSize: FONT_SIZE.xs, marginTop: 2 },
  amount: { fontSize: FONT_SIZE.lg, fontWeight: '700' },
  ctcNote: { fontSize: FONT_SIZE.xs, marginTop: SPACING.xs },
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
