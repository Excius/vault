import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from 'expo-router';
import React, { useCallback, useMemo, useRef, useState } from 'react';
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
import { Badge, Button, Card, EmptyState, InputField, ProgressBar, SectionHeader } from '../../components/ui/Primitives';
import { calculateGoalProgress } from '../../engine/calculations';
import { formatPaise, paiseToInputString, parseInrToPaise } from '../../engine/money';
import { calculatePoolBalances } from '../../engine/pools';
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
  const pools = useFinanceStore((s) => s.pools);
  const poolMovements = useFinanceStore((s) => s.poolMovements);
  const addGoal = useFinanceStore((s) => s.addGoal);
  const editGoal = useFinanceStore((s) => s.editGoal);
  const removeGoal = useFinanceStore((s) => s.removeGoal);
  const setGoalCurrentAmount = useFinanceStore((s) => s.setGoalCurrentAmount);
  const applyPoolMovements = useFinanceStore((s) => s.applyPoolMovements);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Goal | null>(null);
  const [name, setName] = useState('');
  const [target, setTarget] = useState('');
  const [monthly, setMonthly] = useState('0');
  const [targetDate, setTargetDate] = useState('');
  const [priority, setPriority] = useState<GoalPriority>('high');

  // Fund Goal modal (strictly pulls from Future Goals or another chosen pool!)
  const [fundGoal, setFundGoal] = useState<Goal | null>(null);
  const [fundAmount, setFundAmount] = useState('');
  const [fundPoolId, setFundPoolId] = useState('pool_goals');

  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);

  useFocusEffect(
    useCallback(() => {
      scrollRef.current?.scrollTo({ y: 0, animated: false });
    }, [])
  );

  const poolViews = useMemo(
    () => calculatePoolBalances(pools, poolMovements),
    [pools, poolMovements]
  );
  const futureGoalsPoolPaise =
    poolViews.find((v) => v.pool.id === 'pool_goals')?.balancePaise ?? 0;
  const totalInGoalsPaise = useMemo(
    () => goals.reduce((s, g) => s + Math.max(0, g.currentAmountPaise), 0),
    [goals]
  );
  const fundablePools = useMemo(
    () => poolViews.filter((v) => v.pool.isActive && v.balancePaise > 0),
    [poolViews]
  );

  const openCreateModal = (preset?: (typeof GOAL_PRESETS)[number]) => {
    setEditing(null);
    setName(preset?.name ?? '');
    setTarget(preset?.target ?? '');
    setMonthly(preset?.monthly ?? '0');
    setTargetDate('');
    setPriority('high');
    setModalOpen(true);
  };

  const openEditModal = (goal: Goal) => {
    setEditing(goal);
    setName(goal.name);
    setTarget(paiseToInputString(goal.targetAmountPaise));
    setMonthly(paiseToInputString(goal.monthlyTargetPaise));
    setTargetDate(goal.targetDate ?? '');
    setPriority(goal.priority);
    setModalOpen(true);
  };

  const openFundModal = (goal: Goal) => {
    const defaultPool =
      fundablePools.find((v) => v.pool.id === 'pool_goals')?.pool.id ??
      fundablePools[0]?.pool.id ??
      'pool_goals';
    setFundGoal(goal);
    setFundPoolId(defaultPool);
    setFundAmount('');
  };

  const handleSave = async () => {
    const tPaise = parseInrToPaise(target);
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
        targetDate: targetDate.trim() || null,
        priority,
        monthlyTargetPaise: mPaise,
      });
    } else {
      await addGoal({
        name: name.trim(),
        targetAmountPaise: tPaise,
        currentAmountPaise: 0,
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

  const handleConfirmFund = async () => {
    if (!fundGoal) return;
    const amt = parseInrToPaise(fundAmount);
    if (amt === null || amt <= 0) {
      Alert.alert('Invalid amount', 'Enter a positive amount to add.');
      return;
    }
    const sourceView = poolViews.find((v) => v.pool.id === fundPoolId);
    if (!sourceView || sourceView.balancePaise < amt) {
      Alert.alert(
        'Insufficient Pool Funds',
        `${sourceView?.pool.name ?? 'Selected pool'} only has ${formatPaise(Math.max(0, sourceView?.balancePaise ?? 0))} available.`
      );
      return;
    }

    const now = new Date().toISOString();
    await applyPoolMovements([
      {
        poolId: sourceView.pool.id,
        kind: 'transfer',
        amountPaise: -amt,
        month: selectedMonth,
        description: `Funded goal: ${fundGoal.name}`,
        relatedTxId: null,
        occurredAt: now,
      },
    ]);
    await setGoalCurrentAmount(fundGoal, fundGoal.currentAmountPaise + amt);
    setFundGoal(null);
    Alert.alert('Goal Funded', `Moved ${formatPaise(amt)} from ${sourceView.pool.name} to ${fundGoal.name}.`);
  };

  return (
    <ScrollView ref={scrollRef} keyboardShouldPersistTaps="always" style={[styles.root, { backgroundColor: colors.background }]} contentContainerStyle={styles.scroll}>
      <Card style={{ marginBottom: SPACING.md }}>
        <View style={styles.rowBetween}>
          <View>
            <Text style={[styles.muted, { color: colors.textMuted }]}>FUTURE GOALS POOL</Text>
            <Text style={[styles.big, { color: colors.info }]}>
              {formatPaise(Math.max(0, futureGoalsPoolPaise))}
            </Text>
          </View>
          <View style={{ alignItems: 'flex-end' }}>
            <Text style={[styles.muted, { color: colors.textMuted }]}>SAVED IN GOALS</Text>
            <Text style={[styles.big, { color: colors.accent }]}>
              {formatPaise(totalInGoalsPaise)}
            </Text>
          </View>
        </View>
        <Text style={[styles.sub, { color: colors.textMuted, marginTop: SPACING.xs }]}>
          Tap Add Funds on any goal to move money from Future Goals (or another pool) without double-counting Net Worth.
        </Text>
      </Card>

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
          description="Goals are completely flexible — fund them from your Future Goals pool anytime."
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
                  label: 'Add Funds',
                  icon: 'add-circle-outline',
                  color: colors.accent,
                  onPress: () => openFundModal(g),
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

      {/* Create / Edit Goal Modal */}
      <Modal visible={modalOpen} transparent animationType="slide" statusBarTranslucent onRequestClose={() => setModalOpen(false)}>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={[styles.modalBg, { backgroundColor: colors.overlay }]}>
          <View style={[styles.modalCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Text style={[styles.modalTitle, { color: colors.textPrimary }]}>{editing ? 'Edit Goal' : 'Create Goal'}</Text>
            <ScrollView keyboardShouldPersistTaps="always" showsVerticalScrollIndicator={false} style={{ flexShrink: 1 }}>
              <InputField label="Goal Name" placeholder="e.g. Laptop" value={name} onChangeText={setName} />
              <InputField label="Target Amount (₹)" placeholder="100000" keyboardType="decimal-pad" value={target} onChangeText={setTarget} />
              {editing ? (
                <View style={{ marginBottom: SPACING.md, padding: SPACING.md, borderRadius: RADIUS.md, backgroundColor: colors.surfaceSubtle }}>
                  <Text style={[styles.muted, { color: colors.textMuted }]}>CURRENT SAVED (LOCKED)</Text>
                  <Text style={[styles.big, { color: colors.textPrimary, fontSize: FONT_SIZE.lg }]}>
                    {formatPaise(editing.currentAmountPaise)}
                  </Text>
                  <Text style={[styles.sub, { color: colors.textMuted, marginTop: 2 }]}>
                    Use Add Funds on the goal card to move money from a pool.
                  </Text>
                </View>
              ) : null}
              <InputField label="Optional Monthly Contribution (₹)" placeholder="10000" keyboardType="decimal-pad" value={monthly} onChangeText={setMonthly} />
              <DatePickerField label="Target Date (optional)" mode="date" value={targetDate} onChange={setTargetDate} placeholder="Select target date" />
            </ScrollView>
            <View style={{ flexDirection: 'row', gap: SPACING.sm, marginTop: SPACING.md }}>
              <Button label="Cancel" variant="secondary" onPress={() => setModalOpen(false)} style={{ flex: 1 }} />
              <Button label={editing ? 'Save Changes' : 'Save Goal'} onPress={() => void handleSave()} style={{ flex: 1 }} />
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Fund Goal from Pool Modal */}
      <Modal visible={fundGoal !== null} transparent animationType="slide" statusBarTranslucent onRequestClose={() => setFundGoal(null)}>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={[styles.modalBg, { backgroundColor: colors.overlay }]}>
          <View style={[styles.modalCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Text style={[styles.modalTitle, { color: colors.textPrimary }]}>
              Add Funds · {fundGoal?.name}
            </Text>
            <Text style={[styles.muted, { color: colors.textSecondary, marginBottom: 6 }]}>FROM POOL</Text>
            {fundablePools.length === 0 ? (
              <Text style={[styles.sub, { color: colors.expense, marginBottom: SPACING.md }]}>
                No pools have funds available right now. Allocate income in Money → Pools first.
              </Text>
            ) : (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="always" style={{ marginBottom: SPACING.md }}>
                {fundablePools.map(({ pool, balancePaise }) => {
                  const selected = fundPoolId === pool.id;
                  return (
                    <Pressable
                      key={pool.id}
                      onPress={() => setFundPoolId(pool.id)}
                      style={[
                        styles.templateChip,
                        {
                          backgroundColor: selected ? colors.accentSoft : colors.surfaceSubtle,
                          borderColor: selected ? colors.accent : colors.border,
                        },
                      ]}
                    >
                      <Text style={{ color: selected ? colors.accent : colors.textSecondary, fontWeight: '600', fontSize: FONT_SIZE.xs }}>
                        {pool.name} ({formatPaise(balancePaise, { compact: true })})
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
            )}
            <InputField label="Amount (₹)" placeholder="5000" keyboardType="decimal-pad" value={fundAmount} onChangeText={setFundAmount} />
            <View style={{ flexDirection: 'row', gap: SPACING.sm, marginTop: SPACING.sm }}>
              <Button label="Cancel" variant="secondary" onPress={() => setFundGoal(null)} style={{ flex: 1 }} />
              <Button label="Add Funds" disabled={fundablePools.length === 0} onPress={() => void handleConfirmFund()} style={{ flex: 1 }} />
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
  muted: { fontSize: 10, fontWeight: '700', letterSpacing: 0.8 },
  big: { fontSize: FONT_SIZE.xxl, fontWeight: '800', marginTop: 2 },
  templateChip: { flexDirection: 'row', alignItems: 'center', gap: 6, borderWidth: 1, borderRadius: RADIUS.pill, paddingHorizontal: SPACING.md, paddingVertical: SPACING.sm, marginRight: SPACING.sm },
  templateText: { fontSize: FONT_SIZE.xs, fontWeight: '600' },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  title: { fontSize: FONT_SIZE.md, fontWeight: '700' },
  sub: { fontSize: FONT_SIZE.xs, lineHeight: 16 },
  pct: { fontSize: FONT_SIZE.lg, fontWeight: '800' },
  modalBg: { flex: 1, justifyContent: 'flex-end' },
  modalCard: { borderTopLeftRadius: RADIUS.xl, borderTopRightRadius: RADIUS.xl, borderTopWidth: 1, padding: SPACING.xl, maxHeight: '88%' },
  modalTitle: { fontSize: FONT_SIZE.xl, fontWeight: '700', marginBottom: SPACING.md },
});
