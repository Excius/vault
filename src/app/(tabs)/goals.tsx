import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from 'expo-router';
import React, { useCallback, useRef, useState } from 'react';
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
import { DatePickerField } from '../../components/ui/DatePickerField';
import { EditableItemCard } from '../../components/ui/EditableItemCard';
import { Badge, Button, EmptyState, InputField, ProgressBar, SectionHeader } from '../../components/ui/Primitives';
import { calculateGoalProgress } from '../../engine/calculations';
import { formatPaise, paiseToInputString, parseInrToPaise } from '../../engine/money';
import { useTheme } from '../../hooks/useTheme';
import { useFinanceStore } from '../../store/useFinanceStore';
import { FONT_SIZE, RADIUS, SPACING } from '../../theme/tokens';
import { Goal, GoalPriority } from '../../types/finance';

const GOAL_PRESETS = [
  { name: 'Emergency Fund', target: '200000', monthly: '15000', color: '#059669', icon: 'shield-checkmark-outline' },
  { name: 'Laptop', target: '100000', monthly: '8500', color: '#2563EB', icon: 'laptop-outline' },
  { name: 'Vacation', target: '50000', monthly: '5000', color: '#D97706', icon: 'airplane-outline' },
  { name: 'Wealth Target', target: '500000', monthly: '20000', color: '#0F766E', icon: 'trending-up-outline' },
];

export default function GoalsScreen() {
  const { colors } = useTheme();
  const selectedMonth = useFinanceStore((s) => s.selectedMonth);
  const goals = useFinanceStore((s) => s.goals);
  const addGoal = useFinanceStore((s) => s.addGoal);
  const editGoal = useFinanceStore((s) => s.editGoal);
  const removeGoal = useFinanceStore((s) => s.removeGoal);
  const setGoalCurrentAmount = useFinanceStore((s) => s.setGoalCurrentAmount);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Goal | null>(null);
  const [name, setName] = useState('');
  const [target, setTarget] = useState('');
  const [current, setCurrent] = useState('0');
  const [monthly, setMonthly] = useState('0');
  const [targetDate, setTargetDate] = useState('');
  const [priority, setPriority] = useState<GoalPriority>('high');
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);

  useFocusEffect(
    useCallback(() => {
      scrollRef.current?.scrollTo({ y: 0, animated: false });
    }, [])
  );

  const openCreateModal = (preset?: (typeof GOAL_PRESETS)[number]) => {
    setEditing(null);
    setName(preset?.name ?? '');
    setTarget(preset?.target ?? '');
    setCurrent('0');
    setMonthly(preset?.monthly ?? '0');
    setTargetDate('');
    setPriority('high');
    setModalOpen(true);
  };

  const openEditModal = (goal: Goal) => {
    setEditing(goal);
    setName(goal.name);
    setTarget(paiseToInputString(goal.targetAmountPaise));
    setCurrent(paiseToInputString(goal.currentAmountPaise));
    setMonthly(paiseToInputString(goal.monthlyTargetPaise));
    setTargetDate(goal.targetDate ?? '');
    setPriority(goal.priority);
    setModalOpen(true);
  };

  const handleSave = async () => {
    const tPaise = parseInrToPaise(target);
    const cPaise = parseInrToPaise(current || '0') ?? 0;
    const mPaise = parseInrToPaise(monthly || '0') ?? 0;
    if (!name.trim() || tPaise === null || tPaise <= 0) {
      Alert.alert('Invalid input', 'Enter a goal name and positive target amount.');
      return;
    }

    if (editing) {
      await editGoal({
        ...editing,
        name: name.trim(),
        targetAmountPaise: tPaise,
        currentAmountPaise: cPaise,
        targetDate: targetDate.trim() || null,
        priority,
        monthlyTargetPaise: mPaise,
      });
    } else {
      await addGoal({
        name: name.trim(),
        targetAmountPaise: tPaise,
        currentAmountPaise: cPaise,
        linkedAccountId: null,
        targetDate: targetDate.trim() || null,
        priority,
        monthlyTargetPaise: mPaise,
        icon: 'flag-outline',
        color: colors.accent,
      });
    }
    setModalOpen(false);
  };

  return (
    <ScrollView ref={scrollRef} keyboardShouldPersistTaps="always" style={[styles.root, { backgroundColor: colors.background }]} contentContainerStyle={styles.scroll}>
      <SectionHeader title="Templates" />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="always" style={{ marginBottom: SPACING.md }}>
        {GOAL_PRESETS.map((p) => (
          <Pressable key={p.name} onPress={() => openCreateModal(p)} style={[styles.templateChip, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Ionicons name={p.icon as keyof typeof Ionicons.glyphMap} size={16} color={p.color} />
            <Text style={[styles.templateText, { color: colors.textPrimary }]}>{p.name}</Text>
          </Pressable>
        ))}
      </ScrollView>

      <SectionHeader title="Flexible Goals" actionLabel="+ New Goal" onAction={() => openCreateModal()} />
      {goals.length === 0 ? (
        <EmptyState
          icon="flag-outline"
          title="No goals yet"
          description="Goals are completely flexible — skipping a month never triggers a penalty."
          actionLabel="Create Goal"
          onAction={() => openCreateModal()}
        />
      ) : (
        goals.map((g) => {
          const prog = calculateGoalProgress(g, selectedMonth);
          return (
            <EditableItemCard
              key={g.id}
              onEdit={() => openEditModal(g)}
              style={{ marginBottom: SPACING.md }}
              actions={[
                {
                  label: '+₹5,000',
                  icon: 'add-circle-outline',
                  color: colors.accent,
                  onPress: () => void setGoalCurrentAmount(g, g.currentAmountPaise + 500000),
                },
                {
                  label: 'Delete',
                  icon: 'trash-outline',
                  color: colors.expense,
                  onPress: () =>
                    Alert.alert('Delete goal?', `Remove "${g.name}"?`, [
                      { text: 'Cancel', style: 'cancel' },
                      { text: 'Delete', style: 'destructive', onPress: () => void removeGoal(g.id) },
                    ]),
                },
              ]}
            >
              <View style={styles.rowBetween}>
                <View style={{ flex: 1 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACING.sm }}>
                    <Text style={[styles.title, { color: colors.textPrimary }]}>{g.name}</Text>
                    <Badge
                      label={g.isCompleted ? 'Reached' : g.priority}
                      color={g.isCompleted ? colors.income : colors.accent}
                      backgroundColor={g.isCompleted ? colors.incomeSoft : colors.accentSoft}
                    />
                  </View>
                  <Text style={[styles.sub, { color: colors.textMuted, marginTop: 2 }]}>
                    {formatPaise(g.currentAmountPaise)} of {formatPaise(g.targetAmountPaise)}
                  </Text>
                </View>
                <Text style={[styles.pct, { color: g.color }]}>{prog.percentComplete}%</Text>
              </View>
              <View style={{ marginTop: SPACING.sm }}>
                <ProgressBar progress={prog.percentComplete} color={g.color} />
              </View>
              <Text style={[styles.sub, { color: colors.textSecondary, marginTop: SPACING.sm }]}>
                Suggested: {formatPaise(prog.suggestedMonthlyPaise)}/mo
                {prog.monthsRemaining !== null ? ` · ${prog.monthsRemaining}m remaining` : ''}
              </Text>
            </EditableItemCard>
          );
        })
      )}

      <Modal visible={modalOpen} transparent animationType="slide" statusBarTranslucent onRequestClose={() => setModalOpen(false)}>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={[styles.modalBg, { backgroundColor: colors.overlay }]}>
          <View style={[styles.modalCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Text style={[styles.modalTitle, { color: colors.textPrimary }]}>{editing ? 'Edit Goal' : 'Create Goal'}</Text>
            <ScrollView keyboardShouldPersistTaps="always" showsVerticalScrollIndicator={false} style={{ flexShrink: 1 }}>
              <InputField label="Goal Name" placeholder="e.g. Emergency Fund" value={name} onChangeText={setName} />
              <InputField label="Target Amount (₹)" placeholder="200000" keyboardType="decimal-pad" value={target} onChangeText={setTarget} />
              <InputField label="Current Saved (₹)" placeholder="0" keyboardType="decimal-pad" value={current} onChangeText={setCurrent} />
              <InputField label="Optional Monthly Contribution (₹)" placeholder="15000" keyboardType="decimal-pad" value={monthly} onChangeText={setMonthly} />
              <DatePickerField label="Target Date (optional)" mode="date" value={targetDate} onChange={setTargetDate} placeholder="Select target date" />
            </ScrollView>
            <View style={{ flexDirection: 'row', gap: SPACING.sm, marginTop: SPACING.md }}>
              <Button label="Cancel" variant="secondary" onPress={() => setModalOpen(false)} style={{ flex: 1 }} />
              <Button label={editing ? 'Save Changes' : 'Save Goal'} onPress={() => void handleSave()} style={{ flex: 1 }} />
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
  templateChip: { flexDirection: 'row', alignItems: 'center', gap: 6, borderWidth: 1, borderRadius: RADIUS.pill, paddingHorizontal: SPACING.md, paddingVertical: SPACING.sm, marginRight: SPACING.sm },
  templateText: { fontSize: FONT_SIZE.xs, fontWeight: '600' },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  title: { fontSize: FONT_SIZE.md, fontWeight: '700' },
  sub: { fontSize: FONT_SIZE.xs },
  pct: { fontSize: FONT_SIZE.lg, fontWeight: '800' },
  modalBg: { flex: 1, justifyContent: 'flex-end' },
  modalCard: { borderTopLeftRadius: RADIUS.xl, borderTopRightRadius: RADIUS.xl, borderTopWidth: 1, padding: SPACING.xl, maxHeight: '88%' },
  modalTitle: { fontSize: FONT_SIZE.xl, fontWeight: '700', marginBottom: SPACING.md },
});
