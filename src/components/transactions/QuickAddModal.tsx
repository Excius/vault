import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import React, { useEffect, useMemo, useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { calculateAccountBalances } from '../../engine/calculations';
import { formatPaise, paiseToInputString, parseInrToPaise } from '../../engine/money';
import { calculatePoolBalances } from '../../engine/pools';
import { useTheme } from '../../hooks/useTheme';
import { useFinanceStore } from '../../store/useFinanceStore';
import { FONT_SIZE, RADIUS, SPACING } from '../../theme/tokens';
import { QuickAddPreset, TransactionType } from '../../types/finance';
import { Button, InputField } from '../ui/Primitives';

const TX_TYPES: { key: TransactionType; label: string }[] = [
  { key: 'expense', label: 'Expense' },
  { key: 'income', label: 'Income' },
  { key: 'transfer', label: 'Transfer' },
  { key: 'investment', label: 'Invest' },
  { key: 'refund', label: 'Refund' },
];

export function QuickAddModal({
  visible,
  onClose,
  initialPreset = null,
}: {
  visible: boolean;
  onClose: () => void;
  initialPreset?: QuickAddPreset | null;
}) {
  const { colors } = useTheme();
  const accounts = useFinanceStore((s) => s.accounts);
  const transactions = useFinanceStore((s) => s.transactions);
  const pools = useFinanceStore((s) => s.pools);
  const poolMovements = useFinanceStore((s) => s.poolMovements);
  const categories = useFinanceStore((s) => s.categories);
  const goals = useFinanceStore((s) => s.goals);
  const quickPresets = useFinanceStore((s) => s.quickPresets);
  const addTransaction = useFinanceStore((s) => s.addTransaction);

  const [type, setType] = useState<TransactionType>('expense');
  const [amountInput, setAmountInput] = useState('');
  const [description, setDescription] = useState('');
  const [accountId, setAccountId] = useState<string>('');
  const [toAccountId, setToAccountId] = useState<string>('');
  const [categoryId, setCategoryId] = useState<string>('cat_food');
  const [goalId, setGoalId] = useState<string>('');
  const [overflowPoolId, setOverflowPoolId] = useState<string>('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const applyPresetToForm = (preset: QuickAddPreset) => {
    setType(preset.type);
    setAmountInput(paiseToInputString(preset.amountPaise));
    setDescription(preset.label);
    setCategoryId(preset.categoryId);
    setAccountId(preset.accountId || accounts[0]?.id || '');
    setToAccountId('');
    setGoalId('');
    setError(null);
  };

  useEffect(() => {
    if (!visible) return;
    if (initialPreset) {
      applyPresetToForm(initialPreset);
    } else {
      setError(null);
    }
  }, [visible, initialPreset]);

  const activeAccountId = accountId || accounts[0]?.id || '';
  const accountBalances = useMemo(() => {
    const map = new Map<string, number>();
    for (const s of calculateAccountBalances(accounts, transactions)) {
      map.set(s.account.id, s.currentBalancePaise);
    }
    return map;
  }, [accounts, transactions]);
  const selectedAccount = accounts.find((a) => a.id === activeAccountId);
  const selectedBalancePaise = accountBalances.get(activeAccountId) ?? 0;

  const poolViews = useMemo(
    () => calculatePoolBalances(pools, poolMovements),
    [pools, poolMovements]
  );
  const investReservePaise =
    poolViews.find((v) => v.pool.id === 'pool_invest_reserve')?.balancePaise ?? 0;
  const parsedAmountPreview = parseInrToPaise(amountInput) ?? 0;
  const investOverflowPaise =
    type === 'investment' && parsedAmountPreview > investReservePaise
      ? parsedAmountPreview - Math.max(0, investReservePaise)
      : 0;
  const overflowPoolOptions = poolViews.filter(
    (v) => v.pool.isActive && v.pool.id !== 'pool_invest_reserve' && v.balancePaise > 0
  );
  const visibleCategories = categories.filter((c) => {
    if (type === 'income') return c.kind === 'income';
    if (type === 'refund') return c.kind === 'expense' || c.id === 'cat_cashback';
    if (type === 'investment') return c.kind === 'investment';
    if (type === 'savings') return c.kind === 'savings' || c.id === 'cat_future_purchase';
    if (type === 'transfer') return c.kind === 'transfer';
    return c.kind === 'expense';
  });

  const handlePreset = (presetId: string) => {
    const preset = quickPresets.find((p) => p.id === presetId);
    if (!preset) return;
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    applyPresetToForm(preset);
  };

  const handleSave = async () => {
    const parsed = parseInrToPaise(amountInput);
    if (parsed === null || parsed <= 0) {
      setError('Enter a valid amount greater than zero.');
      return;
    }
    if (!activeAccountId) {
      setError('Add an account first.');
      return;
    }
    if (type === 'transfer' && (!toAccountId || toAccountId === activeAccountId)) {
      setError('Select a different destination account for transfers.');
      return;
    }

    // Prevent spending / moving more money than exists in any non-credit-card account
    const leavesAccount =
      type === 'expense' ||
      type === 'transfer' ||
      type === 'investment' ||
      type === 'lend' ||
      (type === 'savings' && Boolean(toAccountId));

    if (leavesAccount && selectedAccount && selectedAccount.type !== 'credit_card') {
      if (parsed > selectedBalancePaise) {
        setError(
          `Insufficient balance in ${selectedAccount.name} (available: ${formatPaise(Math.max(0, selectedBalancePaise))}).`
        );
        return;
      }
    }

    setSaving(true);
    setError(null);
    try {
      const selectedCat = categories.find((c) => c.id === categoryId);
      const fallbackDesc =
        description.trim() || selectedCat?.name || `${type.charAt(0).toUpperCase()}${type.slice(1)}`;

      await addTransaction(
        {
          type,
          amountPaise: parsed,
          accountId: activeAccountId,
          toAccountId:
            type === 'transfer' || type === 'investment' || type === 'savings'
              ? toAccountId || null
              : null,
          categoryId: type === 'transfer' ? 'cat_transfer' : categoryId || null,
          subcategoryId: null,
          goalId: type === 'savings' || type === 'investment' ? goalId || null : null,
          description: fallbackDesc,
          notes: null,
          tags: [],
          occurredAt: new Date().toISOString(),
          isRecurring: false,
          recurringRuleId: null,
        },
        type === 'investment' && overflowPoolId ? { overflowPoolId } : undefined
      );
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setAmountInput('');
      setDescription('');
      setGoalId('');
      setOverflowPoolId('');
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save transaction.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={[styles.overlay, { backgroundColor: colors.overlay }]}
      >
        <View style={[styles.sheet, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <View style={styles.sheetHeader}>
            <Text style={[styles.sheetTitle, { color: colors.textPrimary }]}>Quick Add</Text>
            <Pressable onPress={onClose} hitSlop={10}>
              <Ionicons name="close" size={24} color={colors.textSecondary} />
            </Pressable>
          </View>

          <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="always">
            {/* One-tap presets */}
            <Text style={[styles.label, { color: colors.textMuted }]}>One-tap presets</Text>
            <View style={styles.presetRow}>
              {quickPresets.map((p) => (
                <Pressable
                  key={p.id}
                  onPress={() => void handlePreset(p.id)}
                  disabled={saving}
                  style={[
                    styles.presetChip,
                    { backgroundColor: colors.accentSoft, borderColor: colors.accent },
                  ]}
                >
                  <Ionicons
                    name={p.icon as keyof typeof Ionicons.glyphMap}
                    size={15}
                    color={colors.accent}
                  />
                  <Text style={[styles.presetText, { color: colors.accent }]}>
                    {p.label} {formatPaise(p.amountPaise)}
                  </Text>
                </Pressable>
              ))}
            </View>

            {/* Transaction Type */}
            <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="always" style={styles.typeScroll}>
              {TX_TYPES.map((t) => {
                const active = type === t.key;
                return (
                  <Pressable
                    key={t.key}
                    onPress={() => {
                      setType(t.key);
                      setError(null);
                      if (t.key === 'income') setCategoryId('cat_salary');
                      else if (t.key === 'investment') setCategoryId('cat_investment');
                      else if (t.key === 'savings') setCategoryId('cat_emergency');
                      else if (t.key === 'expense' || t.key === 'refund') setCategoryId('cat_food');
                    }}
                    style={[
                      styles.chip,
                      {
                        backgroundColor: active ? colors.accent : colors.surfaceSubtle,
                        borderColor: active ? colors.accent : colors.border,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.chipText,
                        { color: active ? colors.textInverse : colors.textSecondary },
                      ]}
                    >
                      {t.label}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>

            <InputField
              label={
                type === 'investment'
                  ? `Amount (₹) · Invest Pool left ${formatPaise(Math.max(0, investReservePaise))}`
                  : 'Amount (₹)'
              }
              placeholder="0.00"
              keyboardType="decimal-pad"
              autoFocus={Boolean(initialPreset)}
              value={amountInput}
              onChangeText={(v) => {
                setAmountInput(v);
                setError(null);
              }}
              error={error}
            />

            {type === 'investment' && investOverflowPaise > 0 && overflowPoolOptions.length > 0 ? (
              <>
                <Text style={[styles.label, { color: colors.warning }]}>
                  Extra {formatPaise(investOverflowPaise)} — deduct from:
                </Text>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  keyboardShouldPersistTaps="always"
                  style={styles.rowScroll}
                >
                  <Pressable
                    onPress={() => setOverflowPoolId('')}
                    style={[
                      styles.chip,
                      {
                        backgroundColor: !overflowPoolId ? colors.accentSoft : colors.surfaceSubtle,
                        borderColor: !overflowPoolId ? colors.accent : colors.border,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.chipText,
                        { color: !overflowPoolId ? colors.accent : colors.textSecondary },
                      ]}
                    >
                      Auto (priority)
                    </Text>
                  </Pressable>
                  {overflowPoolOptions.map(({ pool, balancePaise }) => {
                    const selected = overflowPoolId === pool.id;
                    return (
                      <Pressable
                        key={pool.id}
                        onPress={() => setOverflowPoolId(pool.id)}
                        style={[
                          styles.chip,
                          {
                            backgroundColor: selected ? colors.accentSoft : colors.surfaceSubtle,
                            borderColor: selected ? colors.accent : colors.border,
                          },
                        ]}
                      >
                        <Text
                          style={[
                            styles.chipText,
                            { color: selected ? colors.accent : colors.textSecondary },
                          ]}
                        >
                          {pool.name} ({formatPaise(balancePaise, { compact: true })})
                        </Text>
                      </Pressable>
                    );
                  })}
                </ScrollView>
              </>
            ) : null}

            <InputField
              label="Description (optional)"
              placeholder="e.g. Lunch with friends"
              value={description}
              onChangeText={setDescription}
            />

            {/* Account selector */}
            <Text style={[styles.label, { color: colors.textSecondary }]}>
              {type === 'transfer' ? 'From Account' : 'Account'}
              {selectedAccount && selectedAccount.type !== 'credit_card'
                ? ` · Avail ${formatPaise(Math.max(0, selectedBalancePaise))}`
                : ''}
            </Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="always" style={styles.rowScroll}>
              {accounts.map((acc) => {
                const selected = acc.id === activeAccountId;
                return (
                  <Pressable
                    key={acc.id}
                    onPress={() => setAccountId(acc.id)}
                    style={[
                      styles.chip,
                      {
                        backgroundColor: selected ? colors.accentSoft : colors.surfaceSubtle,
                        borderColor: selected ? colors.accent : colors.border,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.chipText,
                        { color: selected ? colors.accent : colors.textSecondary },
                      ]}
                    >
                      {acc.name}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>

            {type === 'transfer' || type === 'investment' || type === 'savings' ? (
              <>
                <Text style={[styles.label, { color: colors.textSecondary }]}>
                  {type === 'transfer' ? 'To Account' : 'Destination Account (optional)'}
                </Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="always" style={styles.rowScroll}>
                  {accounts
                    .filter((a) => a.id !== activeAccountId)
                    .map((acc) => {
                      const selected = acc.id === toAccountId;
                      return (
                        <Pressable
                          key={acc.id}
                          onPress={() => setToAccountId(selected ? '' : acc.id)}
                          style={[
                            styles.chip,
                            {
                              backgroundColor: selected ? colors.accentSoft : colors.surfaceSubtle,
                              borderColor: selected ? colors.accent : colors.border,
                            },
                          ]}
                        >
                          <Text
                            style={[
                              styles.chipText,
                              { color: selected ? colors.accent : colors.textSecondary },
                            ]}
                          >
                            {acc.name}
                          </Text>
                        </Pressable>
                      );
                    })}
                </ScrollView>
              </>
            ) : null}

            {type !== 'transfer' ? (
              <>
                <Text style={[styles.label, { color: colors.textSecondary }]}>Category</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="always" style={styles.rowScroll}>
                  {visibleCategories.map((cat) => {
                    const selected = cat.id === categoryId;
                    return (
                      <Pressable
                        key={cat.id}
                        onPress={() => setCategoryId(cat.id)}
                        style={[
                          styles.chip,
                          {
                            backgroundColor: selected ? colors.accentSoft : colors.surfaceSubtle,
                            borderColor: selected ? colors.accent : colors.border,
                          },
                        ]}
                      >
                        <Ionicons
                          name={cat.icon as keyof typeof Ionicons.glyphMap}
                          size={14}
                          color={selected ? colors.accent : cat.color}
                        />
                        <Text
                          style={[
                            styles.chipText,
                            { color: selected ? colors.accent : colors.textSecondary },
                          ]}
                        >
                          {cat.name}
                        </Text>
                      </Pressable>
                    );
                  })}
                </ScrollView>
              </>
            ) : null}

            {(type === 'savings' || type === 'investment') && goals.length > 0 ? (
              <>
                <Text style={[styles.label, { color: colors.textSecondary }]}>Link Goal (optional)</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="always" style={styles.rowScroll}>
                  {goals.map((g) => {
                    const selected = g.id === goalId;
                    return (
                      <Pressable
                        key={g.id}
                        onPress={() => setGoalId(selected ? '' : g.id)}
                        style={[
                          styles.chip,
                          {
                            backgroundColor: selected ? colors.accentSoft : colors.surfaceSubtle,
                            borderColor: selected ? colors.accent : colors.border,
                          },
                        ]}
                      >
                        <Text
                          style={[
                            styles.chipText,
                            { color: selected ? colors.accent : colors.textSecondary },
                          ]}
                        >
                          {g.name}
                        </Text>
                      </Pressable>
                    );
                  })}
                </ScrollView>
              </>
            ) : null}

            <View style={{ height: SPACING.sm }} />
          </ScrollView>
          <Button
            label={saving ? 'Saving...' : 'Save Transaction'}
            icon="checkmark-circle-outline"
            onPress={() => void handleSave()}
            disabled={saving}
            style={{ marginTop: SPACING.sm }}
          />
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  sheet: {
    borderTopLeftRadius: RADIUS.xl,
    borderTopRightRadius: RADIUS.xl,
    borderTopWidth: 1,
    padding: SPACING.xl,
    maxHeight: '90%',
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: SPACING.md,
  },
  sheetTitle: {
    fontSize: FONT_SIZE.xl,
    fontWeight: '700',
  },
  label: {
    fontSize: FONT_SIZE.sm,
    fontWeight: '600',
    marginBottom: 6,
  },
  presetRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.sm,
    marginBottom: SPACING.lg,
  },
  presetChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
  },
  presetText: {
    fontSize: FONT_SIZE.xs,
    fontWeight: '700',
  },
  typeScroll: {
    marginBottom: SPACING.lg,
  },
  rowScroll: {
    marginBottom: SPACING.md,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    marginRight: SPACING.sm,
  },
  chipText: {
    fontSize: FONT_SIZE.sm,
    fontWeight: '600',
  },
});
