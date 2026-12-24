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
  Switch,
  Text,
  View,
} from 'react-native';
import { EditableItemCard } from '../../components/ui/EditableItemCard';
import { Badge, Button, Card, InputField, ProgressBar, SectionHeader } from '../../components/ui/Primitives';
import { calculateAccountBalances, calculateMandatoryExpenses, calculateNetWorth, calculatePlannedMonthlyIncome } from '../../engine/calculations';
import { formatPaise, paiseToInputString, parseInrToPaise } from '../../engine/money';
import {
  calculatePoolBalances,
  calculateRolloverInstructions,
  proposeWithdrawal,
  suggestMonthlyPoolAllocations,
  summarizePoolTotals,
} from '../../engine/pools';
import { useTheme } from '../../hooks/useTheme';
import { useFinanceStore } from '../../store/useFinanceStore';
import { FONT_SIZE, RADIUS, SPACING } from '../../theme/tokens';
import {
  Account,
  AccountPurpose,
  AccountType,
  FinancialPool,
  PoolAllocationMode,
  PoolBehavior,
} from '../../types/finance';

const ACCOUNT_TYPES: { key: AccountType; label: string; icon: keyof typeof Ionicons.glyphMap }[] = [
  { key: 'savings', label: 'Savings', icon: 'business-outline' },
  { key: 'checking', label: 'Bank', icon: 'card-outline' },
  { key: 'cash', label: 'Cash', icon: 'cash-outline' },
  { key: 'credit_card', label: 'Credit Card', icon: 'card' },
  { key: 'investment', label: 'Investment', icon: 'trending-up-outline' },
  { key: 'asset', label: 'Asset', icon: 'cube-outline' },
];

const ACCOUNT_PURPOSES: { key: AccountPurpose; label: string }[] = [
  { key: 'everyday', label: 'Everyday' },
  { key: 'salary', label: 'Salary' },
  { key: 'emergency', label: 'Emergency' },
  { key: 'savings', label: 'Savings' },
  { key: 'investment', label: 'Investment' },
  { key: 'credit', label: 'Credit' },
  { key: 'general', label: 'General' },
];

const BEHAVIORS: { key: PoolBehavior; label: string }[] = [
  { key: 'accumulate', label: 'Accumulate' },
  { key: 'reset_to_general', label: 'Reset → General' },
  { key: 'flexible', label: 'Flexible' },
];

export default function MoneyScreen() {
  const { colors } = useTheme();
  const [section, setSection] = useState<'pools' | 'accounts' | 'planner'>('pools');

  const selectedMonth = useFinanceStore((s) => s.selectedMonth);
  const accounts = useFinanceStore((s) => s.accounts);
  const transactions = useFinanceStore((s) => s.transactions);
  const assets = useFinanceStore((s) => s.assets);
  const debts = useFinanceStore((s) => s.debts);
  const goals = useFinanceStore((s) => s.goals);
  const pools = useFinanceStore((s) => s.pools);
  const poolMovements = useFinanceStore((s) => s.poolMovements);
  const recoveryPlans = useFinanceStore((s) => s.recoveryPlans);
  const incomeSources = useFinanceStore((s) => s.incomeSources);
  const recurringExpenses = useFinanceStore((s) => s.recurringExpenses);

  const addAccount = useFinanceStore((s) => s.addAccount);
  const editAccount = useFinanceStore((s) => s.editAccount);
  const removeAccount = useFinanceStore((s) => s.removeAccount);
  const addPool = useFinanceStore((s) => s.addPool);
  const editPool = useFinanceStore((s) => s.editPool);
  const applyPoolMovements = useFinanceStore((s) => s.applyPoolMovements);
  const markRecoveryProgress = useFinanceStore((s) => s.markRecoveryProgress);

  // Account modal state
  const [accModalOpen, setAccModalOpen] = useState(false);
  const [editingAcc, setEditingAcc] = useState<Account | null>(null);
  const [accName, setAccName] = useState('');
  const [accType, setAccType] = useState<AccountType>('savings');
  const [accPurpose, setAccPurpose] = useState<AccountPurpose>('everyday');
  const [accOpening, setAccOpening] = useState('0');
  const [accLimit, setAccLimit] = useState('');
  const [accBank, setAccBank] = useState('');

  // Pool modal state
  const [poolModalOpen, setPoolModalOpen] = useState(false);
  const [editingPool, setEditingPool] = useState<FinancialPool | null>(null);
  const [poolName, setPoolName] = useState('');
  const [poolBehavior, setPoolBehavior] = useState<PoolBehavior>('accumulate');
  const [poolAllocMode, setPoolAllocMode] = useState<PoolAllocationMode>('percentage');
  const [poolAllocVal, setPoolAllocVal] = useState('0');
  const [poolPriority, setPoolPriority] = useState('5');
  const [poolProtected, setPoolProtected] = useState(false);
  const [poolTarget, setPoolTarget] = useState('');

  // Allocate income modal state
  const [allocModalOpen, setAllocModalOpen] = useState(false);
  const [allocAmountInput, setAllocAmountInput] = useState('');
  const [allocTargetMode, setAllocTargetMode] = useState<'rules' | 'single'>('rules');
  const [allocTargetPoolId, setAllocTargetPoolId] = useState('pool_general');

  // Move money between pools modal state
  const [moveModalOpen, setMoveModalOpen] = useState(false);
  const [moveFromPoolId, setMoveFromPoolId] = useState('pool_general');
  const [moveToPoolId, setMoveToPoolId] = useState('pool_spending');
  const [moveAmountInput, setMoveAmountInput] = useState('');

  // Withdrawal Planner state
  const [needInput, setNeedInput] = useState('');
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);

  useFocusEffect(
    useCallback(() => {
      scrollRef.current?.scrollTo({ y: 0, animated: false });
    }, [])
  );

  const computed = useMemo(() => {
    const accountSummaries = calculateAccountBalances(accounts, transactions);
    const netWorth = calculateNetWorth(accountSummaries, { assets, debts });
    const poolViews = calculatePoolBalances(pools, poolMovements);
    const poolTotals = summarizePoolTotals(poolViews);
    const plannedIncome = calculatePlannedMonthlyIncome(incomeSources, selectedMonth);
    const mandatory = calculateMandatoryExpenses(recurringExpenses);
    const totalGoalsSavedPaise = goals.reduce((s, g) => s + Math.max(0, g.currentAmountPaise), 0);
    const unassignedPaise = netWorth.liquidAssetsPaise - poolTotals.totalAllocatedPaise - totalGoalsSavedPaise;

    const requestedWithdraw = parseInrToPaise(needInput || '0') ?? 0;
    const withdrawalProposal = requestedWithdraw > 0 ? proposeWithdrawal(requestedWithdraw, poolViews) : null;
    const rollovers = calculateRolloverInstructions(poolViews);

    return {
      accountSummaries,
      netWorth,
      poolViews,
      poolTotals,
      plannedIncome,
      mandatory,
      unassignedPaise,
      withdrawalProposal,
      rollovers,
    };
  }, [accounts, transactions, assets, debts, goals, pools, poolMovements, incomeSources, recurringExpenses, selectedMonth, needInput]);

  // ─── Account Handlers ───
  const openCreateAcc = () => {
    setEditingAcc(null);
    setAccName('');
    setAccType('savings');
    setAccPurpose('everyday');
    setAccOpening('0');
    setAccLimit('');
    setAccBank('');
    setAccModalOpen(true);
  };

  const openEditAcc = (acc: Account) => {
    setEditingAcc(acc);
    setAccName(acc.name);
    setAccType(acc.type);
    setAccPurpose(acc.purpose);
    const displayOpen = acc.type === 'credit_card' && acc.openingBalancePaise < 0 ? Math.abs(acc.openingBalancePaise) : acc.openingBalancePaise;
    setAccOpening(paiseToInputString(displayOpen));
    setAccLimit(acc.creditLimitPaise !== null ? paiseToInputString(acc.creditLimitPaise) : '');
    setAccBank(acc.bankName ?? '');
    setAccModalOpen(true);
  };

  const saveAccount = async () => {
    if (!accName.trim()) {
      Alert.alert('Account name required');
      return;
    }
    const rawOpen = parseInrToPaise(accOpening || '0');
    if (rawOpen === null) {
      Alert.alert('Invalid opening balance');
      return;
    }
    const openingBalancePaise = accType === 'credit_card' && rawOpen > 0 ? -rawOpen : rawOpen;
    const creditLimitPaise = accType === 'credit_card' && accLimit.trim() ? parseInrToPaise(accLimit) : null;

    if (editingAcc) {
      await editAccount({
        ...editingAcc,
        name: accName.trim(),
        type: accType,
        purpose: accPurpose,
        openingBalancePaise,
        bankName: accBank.trim() || null,
        creditLimitPaise,
      });
    } else {
      await addAccount({
        name: accName.trim(),
        type: accType,
        purpose: accPurpose,
        description: null,
        openingBalancePaise,
        bankName: accBank.trim() || null,
        creditLimitPaise,
        isActive: true,
      });
    }
    setAccModalOpen(false);
  };

  // ─── Pool Handlers ───
  const openCreatePool = () => {
    setEditingPool(null);
    setPoolName('');
    setPoolBehavior('accumulate');
    setPoolAllocMode('percentage');
    setPoolAllocVal('0');
    setPoolPriority(String(pools.length + 1));
    setPoolProtected(false);
    setPoolTarget('');
    setPoolModalOpen(true);
  };

  const openEditPool = (p: FinancialPool) => {
    setEditingPool(p);
    setPoolName(p.name);
    setPoolBehavior(p.behavior);
    setPoolAllocMode(p.allocationMode);
    setPoolAllocVal(
      p.allocationMode === 'percentage'
        ? String(p.allocationValue / 100)
        : paiseToInputString(p.allocationValue)
    );
    setPoolPriority(String(p.withdrawalPriority));
    setPoolProtected(p.isProtected);
    setPoolTarget(p.targetBalancePaise !== null ? paiseToInputString(p.targetBalancePaise) : '');
    setPoolModalOpen(true);
  };

  const savePool = async () => {
    if (!poolName.trim()) {
      Alert.alert('Pool name required');
      return;
    }
    const allocVal =
      poolAllocMode === 'percentage'
        ? Math.round((Number.parseFloat(poolAllocVal || '0') || 0) * 100)
        : poolAllocMode === 'fixed'
          ? parseInrToPaise(poolAllocVal || '0') ?? 0
          : 0;
    const priority = Math.max(1, Number.parseInt(poolPriority || '5', 10) || 5);
    const targetPaise = poolTarget.trim() ? parseInrToPaise(poolTarget) : null;

    if (editingPool) {
      await editPool({
        ...editingPool,
        name: poolName.trim(),
        behavior: poolBehavior,
        allocationMode: poolAllocMode,
        allocationValue: allocVal,
        withdrawalPriority: priority,
        isProtected: poolProtected,
        targetBalancePaise: targetPaise,
      });
    } else {
      await addPool({
        name: poolName.trim(),
        kind: 'custom',
        description: null,
        icon: 'layers-outline',
        color: colors.accent,
        behavior: poolBehavior,
        allocationMode: poolAllocMode,
        allocationValue: allocVal,
        withdrawalPriority: priority,
        isProtected: poolProtected,
        minBalancePaise: 0,
        targetBalancePaise: targetPaise,
        rolloverTargetPoolId: null,
        isActive: true,
      });
    }
    setPoolModalOpen(false);
  };

  // ─── Allocate Available Money to Pools (hard cap at Unassigned!) ───
  const openAllocateModal = () => {
    const maxUnassigned = Math.max(0, computed.unassignedPaise);
    if (maxUnassigned <= 0) {
      Alert.alert(
        'No Unassigned Money',
        'All of your liquid cash is already assigned to pools. Add income or move money between pools instead.'
      );
      return;
    }
    setAllocAmountInput(paiseToInputString(maxUnassigned));
    setAllocTargetMode('rules');
    setAllocTargetPoolId(pools[0]?.id ?? 'pool_general');
    setAllocModalOpen(true);
  };

  const confirmAllocate = async () => {
    const amt = parseInrToPaise(allocAmountInput);
    if (amt === null || amt <= 0) {
      Alert.alert('Enter a valid amount to allocate');
      return;
    }
    if (amt > computed.unassignedPaise) {
      Alert.alert(
        'Exceeds Unassigned Money',
        `You only have ${formatPaise(Math.max(0, computed.unassignedPaise))} unassigned. Unassigned money cannot go negative.`
      );
      return;
    }
    const now = new Date().toISOString();
    if (allocTargetMode === 'single') {
      const target = pools.find((p) => p.id === allocTargetPoolId);
      if (!target) return;
      await applyPoolMovements([
        {
          poolId: target.id,
          kind: 'allocation',
          amountPaise: amt,
          month: selectedMonth,
          description: `Allocated directly to ${target.name}`,
          relatedTxId: null,
          occurredAt: now,
        },
      ]);
      setAllocModalOpen(false);
      Alert.alert('Allocated', `Added ${formatPaise(amt)} directly to ${target.name}.`);
      return;
    }

    const plan = suggestMonthlyPoolAllocations(amt, pools);
    await applyPoolMovements(
      plan.items
        .filter((i) => i.suggestedPaise > 0)
        .map((i) => ({
          poolId: i.pool.id,
          kind: 'allocation',
          amountPaise: i.suggestedPaise,
          month: selectedMonth,
          description: `Allocated to ${i.pool.name}`,
          relatedTxId: null,
          occurredAt: now,
        }))
    );
    setAllocModalOpen(false);
    Alert.alert('Allocated', `Distributed ${formatPaise(amt)} across your pools. No bank transactions were created.`);
  };

  // ─── Move Money Between Pools ───
  const openMoveModal = () => {
    const firstWithFunds = computed.poolViews.find((v) => v.balancePaise > 0)?.pool.id ?? pools[0]?.id ?? 'pool_general';
    const other = pools.find((p) => p.id !== firstWithFunds)?.id ?? pools[0]?.id ?? 'pool_spending';
    setMoveFromPoolId(firstWithFunds);
    setMoveToPoolId(other);
    setMoveAmountInput('');
    setMoveModalOpen(true);
  };

  const confirmMove = async () => {
    if (moveFromPoolId === moveToPoolId) {
      Alert.alert('Select two different pools');
      return;
    }
    const amt = parseInrToPaise(moveAmountInput);
    if (amt === null || amt <= 0) {
      Alert.alert('Enter a valid amount to move');
      return;
    }
    const fromView = computed.poolViews.find((v) => v.pool.id === moveFromPoolId);
    const toPool = pools.find((p) => p.id === moveToPoolId);
    if (!fromView || !toPool) return;
    if (amt > fromView.balancePaise) {
      Alert.alert(
        'Insufficient Pool Balance',
        `${fromView.pool.name} only has ${formatPaise(Math.max(0, fromView.balancePaise))} available.`
      );
      return;
    }
    const now = new Date().toISOString();
    await applyPoolMovements([
      {
        poolId: fromView.pool.id,
        kind: 'transfer',
        amountPaise: -amt,
        month: selectedMonth,
        description: `Moved to ${toPool.name}`,
        relatedTxId: null,
        occurredAt: now,
      },
      {
        poolId: toPool.id,
        kind: 'transfer',
        amountPaise: amt,
        month: selectedMonth,
        description: `Moved from ${fromView.pool.name}`,
        relatedTxId: null,
        occurredAt: now,
      },
    ]);
    setMoveModalOpen(false);
    Alert.alert('Moved', `Transferred ${formatPaise(amt)} from ${fromView.pool.name} to ${toPool.name}.`);
  };

  // ─── Execute Withdrawal Proposal ───
  const executeWithdrawal = () => {
    const prop = computed.withdrawalProposal;
    if (!prop || prop.slices.length === 0) return;
    if (prop.uncoveredPaise > 0) {
      Alert.alert(
        'Insufficient Pool Funds',
        `You asked for ${formatPaise(prop.requestedPaise)}, but only ${formatPaise(prop.coveredPaise)} is available across all pools. Cannot withdraw more than you have.`
      );
      return;
    }

    const proceed = async () => {
      const now = new Date().toISOString();
      const movements = prop.slices.map((s) => ({
        poolId: s.pool.id,
        kind: 'withdrawal' as const,
        amountPaise: -s.withdrawPaise,
        month: selectedMonth,
        description: `Large expense withdrawal (${formatPaise(prop.requestedPaise)})`,
        relatedTxId: null,
        occurredAt: now,
      }));
      const recoveryEntries = prop.slices
        .filter((s) => s.requiresConfirmation)
        .map((s) => ({
          poolId: s.pool.id,
          amountPaise: s.withdrawPaise,
          reason: `Tapped for ${formatPaise(prop.requestedPaise)} expense`,
        }));
      await applyPoolMovements(movements, recoveryEntries);
      setNeedInput('');
      Alert.alert(
        'Pools Updated',
        recoveryEntries.length > 0
          ? 'Withdrawal recorded and optional recovery plan created for protected pools.'
          : 'Withdrawal recorded cleanly across pools.'
      );
    };

    if (prop.requiresProtectedConfirmation) {
      Alert.alert(
        'Confirm Protected Withdrawal',
        'This withdrawal touches a protected pool (Long-Term Savings or Emergency Fund). Proceed?',
        [
          { text: 'Cancel', style: 'cancel' },
          { text: 'Proceed', style: 'destructive', onPress: () => void proceed() },
        ]
      );
    } else {
      void proceed();
    }
  };

  const runRollover = () => {
    if (computed.rollovers.length === 0) {
      Alert.alert('Nothing to roll over', 'All pools are set to accumulate or currently have ₹0 leftover.');
      return;
    }
    Alert.alert(
      'Run Month-End Rollover?',
      `Will move ${computed.rollovers.map((r) => `${formatPaise(r.amountPaise)}`).join(', ')} according to each pool's rollover rule.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Roll Over',
          onPress: async () => {
            const now = new Date().toISOString();
            const moves = computed.rollovers.flatMap((r) => [
              { poolId: r.fromPoolId, kind: 'rollover' as const, amountPaise: -r.amountPaise, month: selectedMonth, description: r.description, relatedTxId: null, occurredAt: now },
              { poolId: r.toPoolId, kind: 'rollover' as const, amountPaise: r.amountPaise, month: selectedMonth, description: r.description, relatedTxId: null, occurredAt: now },
            ]);
            await applyPoolMovements(moves);
            Alert.alert('Rollover Complete', 'Leftover allowances moved cleanly without losing a single rupee.');
          },
        },
      ]
    );
  };

  return (
    <View style={[styles.root, { backgroundColor: colors.background }]}>
      <ScrollView ref={scrollRef} keyboardShouldPersistTaps="always" contentContainerStyle={styles.scroll}>
        {/* Section Switcher */}
        <View style={[styles.segment, { backgroundColor: colors.surfaceSubtle }]}>
          {(
            [
              { key: 'pools', label: 'Pools' },
              { key: 'accounts', label: 'Accounts' },
              { key: 'planner', label: 'Planner' },
            ] as const
          ).map((t) => {
            const active = section === t.key;
            return (
              <Pressable
                key={t.key}
                onPress={() => setSection(t.key)}
                style={[
                  styles.segBtn,
                  active && { backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1 },
                ]}
              >
                <Text style={{ fontSize: FONT_SIZE.sm, fontWeight: '700', color: active ? colors.textPrimary : colors.textMuted }}>
                  {t.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {section === 'pools' ? (
          <>
            <Card>
              <View style={styles.rowBetween}>
                <View>
                  <Text style={[styles.mutedLabel, { color: colors.textMuted }]}>ASSIGNED TO POOLS</Text>
                  <Text style={[styles.bigVal, { color: colors.textPrimary }]}>
                    {formatPaise(computed.poolTotals.totalAllocatedPaise)}
                  </Text>
                </View>
                <View style={{ alignItems: 'flex-end' }}>
                  <Text style={[styles.mutedLabel, { color: colors.textMuted }]}>UNASSIGNED</Text>
                  <Text
                    style={[
                      styles.bigVal,
                      { color: computed.unassignedPaise < 0 ? colors.expense : colors.accent, fontSize: FONT_SIZE.xl },
                    ]}
                  >
                    {formatPaise(computed.unassignedPaise)}
                  </Text>
                </View>
              </View>
              <View style={styles.btnRow}>
                <Button label="Allocate" icon="pie-chart-outline" onPress={openAllocateModal} style={{ flex: 1 }} />
                <Button label="Move" variant="secondary" icon="swap-horizontal-outline" onPress={openMoveModal} style={{ flex: 1 }} />
              </View>
              <Button label="New Custom Pool" variant="secondary" icon="add" onPress={openCreatePool} style={{ marginTop: SPACING.sm }} />
            </Card>

            <SectionHeader title="Financial Pools (Withdrawal Order)" />
            {computed.poolViews.map(({ pool, balancePaise }) => {
              const targetPct =
                pool.targetBalancePaise && pool.targetBalancePaise > 0
                  ? Math.min(100, Math.round((balancePaise / pool.targetBalancePaise) * 100))
                  : null;
              return (
                <EditableItemCard key={pool.id} onEdit={() => openEditPool(pool)} style={{ marginBottom: SPACING.sm }}>
                  <View style={styles.rowBetween}>
                    <View style={styles.leftRow}>
                      <View style={[styles.iconBox, { backgroundColor: pool.color + '1E' }]}>
                        <Ionicons name={pool.icon as keyof typeof Ionicons.glyphMap} size={18} color={pool.color} />
                      </View>
                      <View style={{ flexShrink: 1 }}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                          <Text style={[styles.itemTitle, { color: colors.textPrimary }]}>{pool.name}</Text>
                          {pool.isProtected ? (
                            <Badge label="Protected" color={colors.accent} backgroundColor={colors.accentSoft} />
                          ) : null}
                        </View>
                        <Text style={[styles.itemSub, { color: colors.textMuted }]}>
                          #{pool.withdrawalPriority} ·{' '}
                          {pool.allocationMode === 'percentage'
                            ? `${(pool.allocationValue / 100).toFixed(1)}%`
                            : pool.allocationMode === 'fixed'
                              ? `${formatPaise(pool.allocationValue)}/mo`
                              : 'Manual'}{' '}
                          · {pool.behavior === 'reset_to_general' ? 'Resets' : pool.behavior}
                        </Text>
                      </View>
                    </View>
                    <Text style={[styles.itemAmt, { color: balancePaise < 0 ? colors.expense : colors.textPrimary }]}>
                      {formatPaise(balancePaise)}
                    </Text>
                  </View>
                  {targetPct !== null && pool.targetBalancePaise ? (
                    <View style={{ marginTop: SPACING.sm }}>
                      <ProgressBar progress={targetPct} color={pool.color} height={5} />
                      <Text style={[styles.itemSub, { color: colors.textMuted, marginTop: 3 }]}>
                        Target: {formatPaise(pool.targetBalancePaise)} ({targetPct}%)
                      </Text>
                    </View>
                  ) : null}
                </EditableItemCard>
              );
            })}
          </>
        ) : section === 'accounts' ? (
          <>
            <Card>
              <Text style={[styles.mutedLabel, { color: colors.textMuted }]}>TOTAL LIQUID ASSETS</Text>
              <Text style={[styles.bigVal, { color: colors.textPrimary }]}>
                {formatPaise(computed.netWorth.liquidAssetsPaise)}
              </Text>
              <Text style={[styles.itemSub, { color: colors.textMuted, marginTop: 4 }]}>
                Type describes where money sits; Purpose describes why you hold it.
              </Text>
              <Button label="Add Account" icon="add" onPress={openCreateAcc} style={{ marginTop: SPACING.md }} />
            </Card>

            <SectionHeader title="Your Accounts" />
            {computed.accountSummaries.map((s) => {
              const isCredit = s.account.type === 'credit_card';
              const meta = ACCOUNT_TYPES.find((t) => t.key === s.account.type);
              const limit = s.account.creditLimitPaise;
              const util =
                isCredit && limit && limit > 0
                  ? Math.min(100, Math.round((s.outstandingLiabilityPaise / limit) * 100))
                  : null;
              return (
                <EditableItemCard
                  key={s.account.id}
                  onEdit={() => openEditAcc(s.account)}
                  style={{ marginBottom: SPACING.sm, opacity: s.account.isActive ? 1 : 0.55 }}
                  actions={[
                    s.account.isActive
                      ? {
                          label: 'Remove',
                          icon: 'trash-outline',
                          color: colors.expense,
                          onPress: () =>
                            Alert.alert(`Remove "${s.account.name}"?`, 'Unreferenced accounts are deleted; used accounts are archived.', [
                              { text: 'Cancel', style: 'cancel' },
                              {
                                text: 'Remove',
                                style: 'destructive',
                                onPress: async () => {
                                  const res = await removeAccount(s.account.id);
                                  if (!res.deleted) {
                                    await editAccount({ ...s.account, isActive: false });
                                    Alert.alert('Archived', `Account has ${res.transactionCount} transaction(s), so it was archived safely.`);
                                  }
                                },
                              },
                            ]),
                        }
                      : {
                          label: 'Restore',
                          icon: 'refresh-outline',
                          color: colors.accent,
                          onPress: () => void editAccount({ ...s.account, isActive: true }),
                        },
                  ]}
                >
                  <View style={styles.rowBetween}>
                    <View style={styles.leftRow}>
                      <View style={[styles.iconBox, { backgroundColor: colors.accentSoft }]}>
                        <Ionicons name={meta?.icon ?? 'wallet-outline'} size={18} color={colors.accent} />
                      </View>
                      <View>
                        <Text style={[styles.itemTitle, { color: colors.textPrimary }]}>{s.account.name}</Text>
                        <Text style={[styles.itemSub, { color: colors.textMuted }]}>
                          {meta?.label ?? s.account.type} · Purpose: {s.account.purpose}
                        </Text>
                      </View>
                    </View>
                    <Text style={[styles.itemAmt, { color: isCredit && s.outstandingLiabilityPaise > 0 ? colors.expense : colors.textPrimary }]}>
                      {isCredit ? formatPaise(s.outstandingLiabilityPaise) : formatPaise(s.currentBalancePaise)}
                    </Text>
                  </View>
                  {util !== null && limit ? (
                    <View style={{ marginTop: SPACING.sm }}>
                      <ProgressBar progress={util} color={util > 70 ? colors.expense : colors.accent} height={5} />
                      <Text style={[styles.itemSub, { color: colors.textMuted, marginTop: 3 }]}>
                        Available: {formatPaise(Math.max(0, limit - s.outstandingLiabilityPaise))} / {formatPaise(limit)}
                      </Text>
                    </View>
                  ) : null}
                </EditableItemCard>
              );
            })}
          </>
        ) : (
          <>
            <Card>
              <Text style={[styles.cardTitle, { color: colors.textPrimary }]}>Withdrawal Priority Planner</Text>
              <Text style={[styles.itemSub, { color: colors.textSecondary, marginTop: 4, marginBottom: SPACING.md }]}>
                Need a large amount suddenly? Enter it below and Vault proposes which pools to tap first without touching protected savings unless necessary.
              </Text>
              <InputField
                label="Amount Needed (₹)"
                placeholder="e.g. 20000"
                keyboardType="decimal-pad"
                value={needInput}
                onChangeText={setNeedInput}
              />
              {computed.withdrawalProposal ? (
                <View style={{ marginTop: SPACING.xs }}>
                  {computed.withdrawalProposal.slices.map((s) => (
                    <View key={s.pool.id} style={styles.sliceRow}>
                      <View style={{ flex: 1 }}>
                        <Text style={[styles.itemTitle, { color: colors.textPrimary, fontSize: FONT_SIZE.sm }]}>
                          {s.pool.name} {s.requiresConfirmation ? '🔒' : ''}
                        </Text>
                        <Text style={[styles.itemSub, { color: colors.textMuted }]}>
                          After: {formatPaise(s.remainingAfterPaise)}
                        </Text>
                      </View>
                      <Text style={[styles.itemAmt, { color: s.requiresConfirmation ? colors.warning : colors.expense }]}>
                        -{formatPaise(s.withdrawPaise)}
                      </Text>
                    </View>
                  ))}
                  {computed.withdrawalProposal.uncoveredPaise > 0 ? (
                    <Text style={[styles.itemSub, { color: colors.expense, marginTop: 6, fontWeight: '600' }]}>
                      Uncovered shortfall: {formatPaise(computed.withdrawalProposal.uncoveredPaise)}
                    </Text>
                  ) : null}
                  <Button
                    label={
                      computed.withdrawalProposal.uncoveredPaise > 0
                        ? `Short by ${formatPaise(computed.withdrawalProposal.uncoveredPaise)}`
                        : computed.withdrawalProposal.requiresProtectedConfirmation
                          ? 'Confirm & Withdraw (Protected)'
                          : 'Approve Withdrawal'
                    }
                    disabled={computed.withdrawalProposal.uncoveredPaise > 0}
                    onPress={executeWithdrawal}
                    style={{ marginTop: SPACING.md }}
                  />
                </View>
              ) : null}
            </Card>

            <SectionHeader title="Month-End Rollover" />
            <Card>
              <Text style={[styles.itemSub, { color: colors.textSecondary, marginBottom: SPACING.md }]}>
                Accumulating pools keep their balance. Resetting pools (like Monthly Spending) sweep leftover funds into General Available so nothing disappears.
              </Text>
              <Button label={`Run Rollover (${computed.rollovers.length} pending)`} variant="secondary" icon="repeat-outline" onPress={runRollover} />
            </Card>

            {recoveryPlans.filter((r) => !r.isResolved).length > 0 ? (
              <>
                <SectionHeader title="Optional Recovery Plans" />
                {recoveryPlans
                  .filter((r) => !r.isResolved)
                  .map((r) => {
                    const pool = pools.find((p) => p.id === r.poolId);
                    const pct = Math.min(100, Math.round((r.recoveredPaise / r.originalWithdrawalPaise) * 100));
                    return (
                      <Card key={r.id} style={{ marginBottom: SPACING.sm }}>
                        <View style={styles.rowBetween}>
                          <Text style={[styles.itemTitle, { color: colors.textPrimary }]}>{pool?.name ?? 'Pool'}</Text>
                          <Text style={[styles.itemSub, { color: colors.textMuted }]}>{pct}% restored</Text>
                        </View>
                        <View style={{ marginVertical: SPACING.sm }}>
                          <ProgressBar progress={pct} color={colors.accent} height={5} />
                        </View>
                        <View style={styles.rowBetween}>
                          <Text style={[styles.itemSub, { color: colors.textSecondary }]}>
                            Suggested: {formatPaise(r.suggestedMonthlyPaise)}/mo
                          </Text>
                          <Pressable onPress={() => void markRecoveryProgress(r.id, r.suggestedMonthlyPaise)}>
                            <Text style={{ color: colors.accent, fontWeight: '700', fontSize: FONT_SIZE.xs }}>
                              Mark +1 step
                            </Text>
                          </Pressable>
                        </View>
                      </Card>
                    );
                  })}
              </>
            ) : null}
          </>
        )}
        <View style={{ height: 48 }} />
      </ScrollView>

      {/* Account Add/Edit Modal */}
      <Modal visible={accModalOpen} transparent animationType="slide" statusBarTranslucent onRequestClose={() => setAccModalOpen(false)}>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={[styles.modalBg, { backgroundColor: colors.overlay }]}>
          <View style={[styles.modalCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Text style={[styles.modalTitle, { color: colors.textPrimary }]}>{editingAcc ? 'Edit Account' : 'New Account'}</Text>
            <ScrollView keyboardShouldPersistTaps="always" showsVerticalScrollIndicator={false} style={{ flexShrink: 1 }}>
              <InputField label="Name" placeholder="e.g. HDFC Main Bank" value={accName} onChangeText={setAccName} />
              <Text style={[styles.mutedLabel, { color: colors.textSecondary, marginBottom: 6 }]}>ACCOUNT TYPE</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="always" style={{ marginBottom: SPACING.md }}>
                {ACCOUNT_TYPES.map((t) => (
                  <Pressable key={t.key} onPress={() => setAccType(t.key)} style={[styles.chip, { backgroundColor: accType === t.key ? colors.accent : colors.surfaceSubtle, borderColor: accType === t.key ? colors.accent : colors.border }]}>
                    <Text style={{ color: accType === t.key ? colors.textInverse : colors.textSecondary, fontWeight: '600', fontSize: FONT_SIZE.xs }}>{t.label}</Text>
                  </Pressable>
                ))}
              </ScrollView>
              <Text style={[styles.mutedLabel, { color: colors.textSecondary, marginBottom: 6 }]}>PURPOSE (SEPARATE FROM TYPE)</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="always" style={{ marginBottom: SPACING.md }}>
                {ACCOUNT_PURPOSES.map((p) => (
                  <Pressable key={p.key} onPress={() => setAccPurpose(p.key)} style={[styles.chip, { backgroundColor: accPurpose === p.key ? colors.accentSoft : colors.surfaceSubtle, borderColor: accPurpose === p.key ? colors.accent : colors.border }]}>
                    <Text style={{ color: accPurpose === p.key ? colors.accent : colors.textSecondary, fontWeight: '600', fontSize: FONT_SIZE.xs }}>{p.label}</Text>
                  </Pressable>
                ))}
              </ScrollView>
              <InputField label={accType === 'credit_card' ? 'Current Unpaid Bill (₹)' : 'Opening Balance (₹)'} keyboardType="decimal-pad" value={accOpening} onChangeText={setAccOpening} />
              {accType === 'credit_card' ? (
                <InputField label="Credit Limit (₹, optional)" keyboardType="decimal-pad" value={accLimit} onChangeText={setAccLimit} />
              ) : null}
              <InputField label="Bank Name (optional)" value={accBank} onChangeText={setAccBank} />
            </ScrollView>
            <View style={styles.btnRow}>
              <Button label="Cancel" variant="secondary" onPress={() => setAccModalOpen(false)} style={{ flex: 1 }} />
              <Button label={editingAcc ? 'Save Changes' : 'Create'} onPress={() => void saveAccount()} style={{ flex: 1 }} />
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Pool Add/Edit Modal */}
      <Modal visible={poolModalOpen} transparent animationType="slide" statusBarTranslucent onRequestClose={() => setPoolModalOpen(false)}>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={[styles.modalBg, { backgroundColor: colors.overlay }]}>
          <View style={[styles.modalCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Text style={[styles.modalTitle, { color: colors.textPrimary }]}>{editingPool ? 'Edit Pool' : 'New Custom Pool'}</Text>
            <ScrollView keyboardShouldPersistTaps="always" showsVerticalScrollIndicator={false} style={{ flexShrink: 1 }}>
              <InputField label="Pool Name" value={poolName} onChangeText={setPoolName} placeholder="e.g. Travel Fund" />
              <Text style={[styles.mutedLabel, { color: colors.textSecondary, marginBottom: 6 }]}>ROLLOVER BEHAVIOR</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="always" style={{ marginBottom: SPACING.md }}>
                {BEHAVIORS.map((b) => (
                  <Pressable key={b.key} onPress={() => setPoolBehavior(b.key)} style={[styles.chip, { backgroundColor: poolBehavior === b.key ? colors.accent : colors.surfaceSubtle, borderColor: poolBehavior === b.key ? colors.accent : colors.border }]}>
                    <Text style={{ color: poolBehavior === b.key ? colors.textInverse : colors.textSecondary, fontWeight: '600', fontSize: FONT_SIZE.xs }}>{b.label}</Text>
                  </Pressable>
                ))}
              </ScrollView>
              <Text style={[styles.mutedLabel, { color: colors.textSecondary, marginBottom: 6 }]}>ALLOCATION MODE</Text>
              <View style={[styles.btnRow, { marginTop: 0, marginBottom: SPACING.md }]}>
                {(['percentage', 'fixed', 'manual'] as PoolAllocationMode[]).map((m) => (
                  <Pressable key={m} onPress={() => setPoolAllocMode(m)} style={[styles.chip, { flex: 1, marginRight: 0, alignItems: 'center', backgroundColor: poolAllocMode === m ? colors.accentSoft : colors.surfaceSubtle, borderColor: poolAllocMode === m ? colors.accent : colors.border }]}>
                    <Text style={{ color: poolAllocMode === m ? colors.accent : colors.textSecondary, fontWeight: '600', fontSize: FONT_SIZE.xs, textTransform: 'capitalize' }}>{m}</Text>
                  </Pressable>
                ))}
              </View>
              {poolAllocMode !== 'manual' ? (
                <InputField label={poolAllocMode === 'percentage' ? 'Percentage (%)' : 'Fixed Amount (₹/mo)'} keyboardType="decimal-pad" value={poolAllocVal} onChangeText={setPoolAllocVal} />
              ) : null}
              <InputField label="Withdrawal Priority (1 = first tapped)" keyboardType="number-pad" value={poolPriority} onChangeText={setPoolPriority} />
              <InputField label="Target Balance (₹, optional)" keyboardType="decimal-pad" value={poolTarget} onChangeText={setPoolTarget} />
              <View style={styles.switchRow}>
                <Text style={{ color: colors.textPrimary, fontWeight: '600' }}>Protected (require confirmation)</Text>
                <Switch value={poolProtected} onValueChange={setPoolProtected} />
              </View>
            </ScrollView>
            <View style={styles.btnRow}>
              <Button label="Cancel" variant="secondary" onPress={() => setPoolModalOpen(false)} style={{ flex: 1 }} />
              <Button label="Save Pool" onPress={() => void savePool()} style={{ flex: 1 }} />
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Allocate Money Modal */}
      <Modal visible={allocModalOpen} transparent animationType="slide" statusBarTranslucent onRequestClose={() => setAllocModalOpen(false)}>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={[styles.modalBg, { backgroundColor: colors.overlay }]}>
          <View style={[styles.modalCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Text style={[styles.modalTitle, { color: colors.textPrimary }]}>Allocate Unassigned Money</Text>
            <Text style={[styles.itemSub, { color: colors.textSecondary, marginBottom: SPACING.md }]}>
              Available unassigned: {formatPaise(Math.max(0, computed.unassignedPaise))} (cannot go negative).
            </Text>

            <View style={[styles.btnRow, { marginTop: 0, marginBottom: SPACING.md }]}>
              {(
                [
                  { key: 'rules', label: 'By Rules' },
                  { key: 'single', label: 'Single Pool' },
                ] as const
              ).map((m) => (
                <Pressable
                  key={m.key}
                  onPress={() => setAllocTargetMode(m.key)}
                  style={[
                    styles.chip,
                    {
                      flex: 1,
                      marginRight: 0,
                      alignItems: 'center',
                      backgroundColor: allocTargetMode === m.key ? colors.accentSoft : colors.surfaceSubtle,
                      borderColor: allocTargetMode === m.key ? colors.accent : colors.border,
                    },
                  ]}
                >
                  <Text style={{ color: allocTargetMode === m.key ? colors.accent : colors.textSecondary, fontWeight: '600', fontSize: FONT_SIZE.xs }}>
                    {m.label}
                  </Text>
                </Pressable>
              ))}
            </View>

            {allocTargetMode === 'single' ? (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="always" style={{ marginBottom: SPACING.md }}>
                {pools.filter((p) => p.isActive).map((p) => (
                  <Pressable
                    key={p.id}
                    onPress={() => setAllocTargetPoolId(p.id)}
                    style={[
                      styles.chip,
                      {
                        backgroundColor: allocTargetPoolId === p.id ? colors.accent : colors.surfaceSubtle,
                        borderColor: allocTargetPoolId === p.id ? colors.accent : colors.border,
                      },
                    ]}
                  >
                    <Text style={{ color: allocTargetPoolId === p.id ? colors.textInverse : colors.textSecondary, fontWeight: '600', fontSize: FONT_SIZE.xs }}>
                      {p.name}
                    </Text>
                  </Pressable>
                ))}
              </ScrollView>
            ) : null}

            <InputField label="Amount to Allocate (₹)" keyboardType="decimal-pad" value={allocAmountInput} onChangeText={setAllocAmountInput} />
            <View style={styles.btnRow}>
              <Button label="Cancel" variant="secondary" onPress={() => setAllocModalOpen(false)} style={{ flex: 1 }} />
              <Button label={allocTargetMode === 'single' ? 'Add to Pool' : 'Distribute'} onPress={() => void confirmAllocate()} style={{ flex: 1 }} />
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Move Money Between Pools Modal */}
      <Modal visible={moveModalOpen} transparent animationType="slide" statusBarTranslucent onRequestClose={() => setMoveModalOpen(false)}>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={[styles.modalBg, { backgroundColor: colors.overlay }]}>
          <View style={[styles.modalCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Text style={[styles.modalTitle, { color: colors.textPrimary }]}>Move Between Pools</Text>
            <Text style={[styles.mutedLabel, { color: colors.textSecondary, marginBottom: 6 }]}>FROM POOL</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="always" style={{ marginBottom: SPACING.md }}>
              {computed.poolViews.map(({ pool, balancePaise }) => (
                <Pressable
                  key={pool.id}
                  onPress={() => setMoveFromPoolId(pool.id)}
                  style={[
                    styles.chip,
                    {
                      backgroundColor: moveFromPoolId === pool.id ? colors.accent : colors.surfaceSubtle,
                      borderColor: moveFromPoolId === pool.id ? colors.accent : colors.border,
                    },
                  ]}
                >
                  <Text style={{ color: moveFromPoolId === pool.id ? colors.textInverse : colors.textSecondary, fontWeight: '600', fontSize: FONT_SIZE.xs }}>
                    {pool.name} ({formatPaise(balancePaise, { compact: true })})
                  </Text>
                </Pressable>
              ))}
            </ScrollView>

            <Text style={[styles.mutedLabel, { color: colors.textSecondary, marginBottom: 6 }]}>TO POOL</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="always" style={{ marginBottom: SPACING.md }}>
              {pools.filter((p) => p.isActive && p.id !== moveFromPoolId).map((p) => (
                <Pressable
                  key={p.id}
                  onPress={() => setMoveToPoolId(p.id)}
                  style={[
                    styles.chip,
                    {
                      backgroundColor: moveToPoolId === p.id ? colors.accentSoft : colors.surfaceSubtle,
                      borderColor: moveToPoolId === p.id ? colors.accent : colors.border,
                    },
                  ]}
                >
                  <Text style={{ color: moveToPoolId === p.id ? colors.accent : colors.textSecondary, fontWeight: '600', fontSize: FONT_SIZE.xs }}>
                    {p.name}
                  </Text>
                </Pressable>
              ))}
            </ScrollView>

            <InputField label="Amount to Move (₹)" keyboardType="decimal-pad" value={moveAmountInput} onChangeText={setMoveAmountInput} />
            <View style={styles.btnRow}>
              <Button label="Cancel" variant="secondary" onPress={() => setMoveModalOpen(false)} style={{ flex: 1 }} />
              <Button label="Move Funds" onPress={() => void confirmMove()} style={{ flex: 1 }} />
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scroll: { paddingHorizontal: SPACING.lg, paddingTop: SPACING.sm },
  segment: { flexDirection: 'row', borderRadius: RADIUS.md, padding: 3, marginBottom: SPACING.lg },
  segBtn: { flex: 1, paddingVertical: 8, borderRadius: RADIUS.sm, alignItems: 'center' },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  leftRow: { flexDirection: 'row', alignItems: 'center', gap: SPACING.md, flex: 1, paddingRight: SPACING.sm },
  iconBox: { width: 38, height: 38, borderRadius: RADIUS.md, alignItems: 'center', justifyContent: 'center' },
  mutedLabel: { fontSize: 10, fontWeight: '700', letterSpacing: 0.8 },
  bigVal: { fontSize: FONT_SIZE.xxl, fontWeight: '800', marginTop: 2 },
  cardTitle: { fontSize: FONT_SIZE.lg, fontWeight: '700' },
  itemTitle: { fontSize: FONT_SIZE.md, fontWeight: '700' },
  itemSub: { fontSize: FONT_SIZE.xs, marginTop: 2, lineHeight: 16 },
  itemAmt: { fontSize: FONT_SIZE.md, fontWeight: '700' },
  btnRow: { flexDirection: 'row', gap: SPACING.sm, marginTop: SPACING.md },
  sliceRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: SPACING.sm, borderBottomWidth: 1, borderBottomColor: 'rgba(128,128,128,0.12)' },
  modalBg: { flex: 1, justifyContent: 'flex-end' },
  modalCard: { borderTopLeftRadius: RADIUS.xl, borderTopRightRadius: RADIUS.xl, borderTopWidth: 1, padding: SPACING.xl, maxHeight: '88%' },
  modalTitle: { fontSize: FONT_SIZE.xl, fontWeight: '700', marginBottom: SPACING.md },
  chip: { paddingHorizontal: SPACING.md, paddingVertical: SPACING.sm, borderRadius: RADIUS.pill, borderWidth: 1, marginRight: SPACING.sm },
  switchRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: SPACING.xs },
});
