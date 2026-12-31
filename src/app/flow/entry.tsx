import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import React, { useMemo, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  editTransactionCommand,
  recordTransactionCommand,
} from '../../application/commands';
import { showDialog } from '../../design/components/ConfirmDialog';
import { DateStepperField } from '../../design/components/DateStepperField';
import {
  Field,
  FilterChip,
  PoolBadge,
  PrimaryButton,
  SectionLabel,
} from '../../design/components/Primitives';
import { useTheme } from '../../design/theme';
import { FONT, RADIUS, SPACE, TYPE } from '../../design/tokens';
import { getCurrentTimeHHMM, getTodayDate } from '../../domain/dates';
import {
  computeLedgerSnapshot,
  getPoolBalancePaise,
  getRecentPayees,
} from '../../domain/ledger';
import { formatPaise, paiseToInputString, parseInrToPaise } from '../../domain/money';
import { TransactionType } from '../../domain/types';
import { useVaultStore } from '../../state/useVaultStore';

const ENTRY_TYPES: { key: TransactionType; label: string }[] = [
  { key: 'expense', label: 'Expense' },
  { key: 'income', label: 'Income' },
  { key: 'refund', label: 'Refund' },
  { key: 'opening_balance', label: 'Opening' },
  { key: 'correction', label: 'Adjust' },
];

export default function EntryScreen() {
  const { colors } = useTheme();
  const params = useLocalSearchParams<{
    type?: string;
    poolId?: string;
    billInstanceId?: string;
    amountPaise?: string;
    payee?: string;
    categoryId?: string;
    editId?: string;
  }>();

  const db = useVaultStore((s) => s.db);
  const data = useVaultStore((s) => s.data);
  const refresh = useVaultStore((s) => s.refresh);

  const editingTx = useMemo(
    () => (params.editId ? data.transactions.find((t) => t.id === params.editId) ?? null : null),
    [params.editId, data.transactions]
  );

  const activePools = useMemo(() => data.pools.filter((p) => !p.isArchived), [data.pools]);
  const snapshot = useMemo(
    () => computeLedgerSnapshot(data.pools, data.transactions, data.transfers),
    [data.pools, data.transactions, data.transfers]
  );
  const recentPayees = useMemo(() => getRecentPayees(data.transactions, 6), [data.transactions]);

  const initialType: TransactionType =
    editingTx?.type ??
    (params.type === 'income' ||
    params.type === 'refund' ||
    params.type === 'opening_balance' ||
    params.type === 'correction' ||
    params.type === 'expense'
      ? params.type
      : 'expense');

  const [type, setType] = useState<TransactionType>(initialType);
  const [amountText, setAmountText] = useState(
    editingTx
      ? paiseToInputString(Math.abs(editingTx.amountPaise))
      : params.amountPaise
        ? paiseToInputString(Number.parseInt(params.amountPaise, 10) || 0)
        : ''
  );
  const [correctionSign, setCorrectionSign] = useState<1 | -1>(
    editingTx && editingTx.amountPaise < 0 ? -1 : 1
  );
  const [poolId, setPoolId] = useState<string | null>(
    editingTx
      ? editingTx.poolId
      : params.poolId ?? activePools[0]?.id ?? null
  );
  const [categoryId, setCategoryId] = useState<string | null>(
    editingTx?.categoryId ?? params.categoryId ?? null
  );
  const [payee, setPayee] = useState(editingTx?.payee ?? params.payee ?? '');
  const [note, setNote] = useState(editingTx?.note ?? '');
  const [occurredDate, setOccurredDate] = useState(editingTx?.occurredDate ?? getTodayDate());
  const [allowOverride, setAllowOverride] = useState(editingTx?.isOverride ?? false);
  const [overrideReason, setOverrideReason] = useState(editingTx?.overrideReason ?? '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedIncomePaise, setSavedIncomePaise] = useState<number | null>(null);

  const needsPool = type === 'expense' || type === 'refund';
  const showsPoolOptional = type === 'correction';

  const categories = useMemo(() => {
    const kind = type === 'income' ? 'income' : type === 'refund' ? 'refund' : 'expense';
    return data.categories.filter((c) => c.kind === kind);
  }, [data.categories, type]);

  const parsedAbs = parseInrToPaise(amountText);
  const signedPaise =
    parsedAbs === null ? null : type === 'correction' ? Math.abs(parsedAbs) * correctionSign : Math.abs(parsedAbs);

  const selectedPoolBalance = useMemo(() => {
    if (!poolId) return 0;
    const base = getPoolBalancePaise(snapshot, poolId);
    if (editingTx && editingTx.type === 'expense' && editingTx.poolId === poolId) {
      return base + editingTx.amountPaise;
    }
    return base;
  }, [snapshot, poolId, editingTx]);

  const wouldExceedPool =
    type === 'expense' &&
    poolId !== null &&
    parsedAbs !== null &&
    parsedAbs > 0 &&
    parsedAbs > selectedPoolBalance;

  async function handleSave() {
    if (!db) return;
    setError(null);
    if (signedPaise === null || signedPaise === 0) {
      setError('Enter a valid amount greater than ₹0.');
      return;
    }
    if (needsPool && !poolId) {
      setError(type === 'expense' ? 'Select a pool to spend from.' : 'Select a destination pool.');
      return;
    }
    if (wouldExceedPool && !allowOverride) {
      setError('Selected pool does not have enough balance. Enable Override to continue.');
      return;
    }

    setSaving(true);
    try {
      if (editingTx) {
        await editTransactionCommand(db, editingTx.id, {
          amountPaise: signedPaise,
          poolId: type === 'income' || type === 'opening_balance' ? null : poolId,
          categoryId: type === 'opening_balance' || type === 'correction' ? null : categoryId,
          payee: payee.trim() || null,
          note: note.trim() || null,
          occurredDate,
          allowOverride: wouldExceedPool ? allowOverride : false,
          overrideReason: wouldExceedPool && allowOverride ? overrideReason.trim() || null : null,
        });
        await refresh();
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        router.back();
        return;
      }

      await recordTransactionCommand(db, {
        type,
        amountPaise: signedPaise,
        poolId: type === 'income' || type === 'opening_balance' ? null : poolId,
        categoryId: type === 'opening_balance' || type === 'correction' ? null : categoryId,
        billInstanceId: params.billInstanceId ?? null,
        payee: payee.trim() || null,
        note: note.trim() || null,
        occurredDate,
        occurredTime: getCurrentTimeHHMM(),
        allowOverride: wouldExceedPool ? allowOverride : false,
        overrideReason: wouldExceedPool && allowOverride ? overrideReason.trim() || null : null,
      });
      await refresh();
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);

      // After saving Income, offer the manual allocation flow (never automatic!)
      if (type === 'income') {
        setSavedIncomePaise(signedPaise);
        setSaving(false);
        return;
      }
      router.back();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save entry.');
    } finally {
      setSaving(false);
    }
  }

  // Post-income allocation prompt
  if (savedIncomePaise !== null) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['bottom']}>
        <Stack.Screen options={{ title: 'Income Saved' }} />
        <View style={styles.doneWrap}>
          <View style={[styles.doneIcon, { backgroundColor: colors.incomeSoft }]}>
            <Ionicons name="checkmark" size={32} color={colors.income} />
          </View>
          <Text style={[TYPE.display, TYPE.tabular, { color: colors.income }]}>
            +{formatPaise(savedIncomePaise)}
          </Text>
          <Text style={[TYPE.titleMedium, { color: colors.textPrimary, textAlign: 'center' }]}>
            Added to Unallocated Balance
          </Text>
          <Text style={[TYPE.body, { color: colors.textSecondary, textAlign: 'center', maxWidth: 300 }]}>
            Nothing has been distributed automatically. Want to assign this money to your pools now?
          </Text>

          <View style={{ width: '100%', gap: SPACE.sm, marginTop: SPACE.xl }}>
            <PrimaryButton
              label={`Allocate ${formatPaise(savedIncomePaise)} now`}
              icon="git-branch-outline"
              onPress={() =>
                router.replace({
                  pathname: '/flow/allocate',
                  params: { baseAmountPaise: String(savedIncomePaise) },
                })
              }
            />
            <PrimaryButton
              label="Leave unallocated for now"
              variant="secondary"
              onPress={() => router.back()}
            />
          </View>
        </View>
      </SafeAreaView>
    );
  }

  const title = editingTx
    ? `Edit ${type.replace('_', ' ')}`
    : params.billInstanceId
      ? 'Pay Bill'
      : type === 'income'
        ? 'Add Income'
        : type === 'expense'
          ? 'Add Expense'
          : type === 'refund'
            ? 'Add Refund'
            : type === 'opening_balance'
              ? 'Opening Balance'
              : 'Balance Correction';

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['bottom']}>
      <Stack.Screen options={{ title }} />
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          {/* Type Switcher (locked while editing or paying a bill) */}
          {!editingTx && !params.billInstanceId ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
              {ENTRY_TYPES.map((t) => (
                <FilterChip
                  key={t.key}
                  label={t.label}
                  selected={type === t.key}
                  onPress={() => {
                    if (t.key !== type) {
                      setCategoryId(null);
                      setAllowOverride(false);
                      setOverrideReason('');
                      if (t.key === 'expense' || t.key === 'refund') {
                        setPoolId((prev) => prev ?? activePools[0]?.id ?? null);
                      }
                    }
                    setType(t.key);
                    setError(null);
                  }}
                />
              ))}
            </ScrollView>
          ) : null}

          {/* Correction sign selector */}
          {type === 'correction' ? (
            <View style={{ flexDirection: 'row', gap: SPACE.sm }}>
              <FilterChip
                label="+ Add money"
                selected={correctionSign === 1}
                onPress={() => setCorrectionSign(1)}
              />
              <FilterChip
                label="− Remove money"
                selected={correctionSign === -1}
                onPress={() => setCorrectionSign(-1)}
              />
            </View>
          ) : null}

          {/* Hero Amount Input */}
          <View style={styles.amountWrap}>
            <Text style={[TYPE.eyebrow, { color: colors.textMuted }]}>AMOUNT (INR)</Text>
            <View style={styles.amountRow}>
              <Text style={[TYPE.display, { color: colors.textMuted, fontSize: 32 }]}>
                {type === 'correction' && correctionSign < 0 ? '−₹' : '₹'}
              </Text>
              <TextInput
                value={amountText}
                onChangeText={(txt) => {
                  setAmountText(txt.replace(/[^0-9.]/g, ''));
                  setError(null);
                }}
                keyboardType="decimal-pad"
                placeholder="0"
                placeholderTextColor={colors.textMuted}
                autoFocus={!editingTx}
                style={[styles.amountInput, { color: colors.textPrimary }]}
              />
            </View>
            {type === 'income' || type === 'opening_balance' ? (
              <Text style={[TYPE.caption, { color: colors.textSecondary }]}>
                Enters your Unallocated balance. Allocate manually afterward.
              </Text>
            ) : type === 'expense' ? (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={{ gap: 8, paddingTop: 6 }}
              >
                {[50, 100, 200, 500, 1000, 2000].map((inr) => {
                  const active = amountText === String(inr);
                  return (
                    <Pressable
                      key={inr}
                      onPress={() => {
                        setAmountText(String(inr));
                        setError(null);
                        void Haptics.selectionAsync();
                      }}
                      style={[
                        styles.recentPill,
                        {
                          backgroundColor: active ? colors.accentSoft : colors.surfaceTonal,
                          paddingHorizontal: 12,
                          paddingVertical: 6,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          TYPE.caption,
                          TYPE.tabular,
                          {
                            color: active ? colors.accent : colors.textSecondary,
                            fontFamily: FONT.semibold,
                          },
                        ]}
                      >
                        ₹{inr}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
            ) : null}
          </View>

          {/* Pool Picker */}
          {needsPool || showsPoolOptional ? (
            <View>
              <SectionLabel title={type === 'refund' ? 'DESTINATION POOL' : 'POOL'} />
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
                {showsPoolOptional ? (
                  <FilterChip
                    label="Unallocated"
                    selected={poolId === null}
                    onPress={() => setPoolId(null)}
                  />
                ) : null}
                {activePools.map((p) => {
                  const bal = getPoolBalancePaise(snapshot, p.id);
                  const selected = poolId === p.id;
                  return (
                    <Pressable
                      key={p.id}
                      onPress={() => {
                        setPoolId(p.id);
                        setError(null);
                      }}
                      style={[
                        styles.poolPick,
                        {
                          backgroundColor: selected ? colors.accentSoft : colors.surface,
                          borderColor: selected ? colors.accent : colors.border,
                        },
                      ]}
                    >
                      <PoolBadge icon={p.icon} color={p.color} size={30} />
                      <View>
                        <Text style={[TYPE.label, { color: colors.textPrimary }]}>{p.name}</Text>
                        <Text style={[TYPE.caption, TYPE.tabular, { color: bal < 0 ? colors.expense : colors.textMuted }]}>
                          {formatPaise(bal)}
                        </Text>
                      </View>
                    </Pressable>
                  );
                })}
              </ScrollView>
            </View>
          ) : null}

          {/* Override warning when expense exceeds selected pool */}
          {wouldExceedPool ? (
            <View style={[styles.overrideBox, { backgroundColor: colors.warningSoft }]}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <Ionicons name="warning-outline" size={20} color={colors.warning} />
                <View style={{ flex: 1 }}>
                  <Text style={[TYPE.label, { color: colors.warning }]}>
                    Exceeds pool balance ({formatPaise(selectedPoolBalance)} left)
                  </Text>
                  <Text style={[TYPE.caption, { color: colors.textSecondary }]}>
                    Allow this pool to go temporarily negative and flag the entry as an override.
                  </Text>
                </View>
                <Switch
                  value={allowOverride}
                  onValueChange={setAllowOverride}
                  trackColor={{ true: colors.warning, false: colors.borderStrong }}
                />
              </View>
              {allowOverride ? (
                <Field
                  placeholder="Optional reason (e.g. emergency repair)"
                  value={overrideReason}
                  onChangeText={setOverrideReason}
                />
              ) : null}
            </View>
          ) : null}

          {/* Categories */}
          {type !== 'opening_balance' && type !== 'correction' ? (
            <View>
              <SectionLabel title="CATEGORY" />
              <View style={styles.catGrid}>
                {categories.map((c) => (
                  <FilterChip
                    key={c.id}
                    label={c.name}
                    icon={c.icon as keyof typeof Ionicons.glyphMap}
                    selected={categoryId === c.id}
                    onPress={() => setCategoryId(categoryId === c.id ? null : c.id)}
                  />
                ))}
              </View>
            </View>
          ) : null}

          {/* Payee + recent suggestions */}
          <View style={{ gap: SPACE.sm }}>
            <Field
              label={type === 'income' ? 'Source / payer (optional)' : 'Payee / merchant (optional)'}
              placeholder={type === 'income' ? 'e.g. Employer, Freelance client' : 'e.g. Swiggy, DMart, Landlord'}
              value={payee}
              onChangeText={setPayee}
            />
            {recentPayees.length > 0 && !payee ? (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
                {recentPayees.map((rp) => (
                  <Pressable
                    key={rp}
                    onPress={() => setPayee(rp)}
                    style={[styles.recentPill, { backgroundColor: colors.surfaceTonal }]}
                  >
                    <Text style={[TYPE.caption, { color: colors.textSecondary }]}>{rp}</Text>
                  </Pressable>
                ))}
              </ScrollView>
            ) : null}
          </View>

          <DateStepperField label="Date" value={occurredDate} onChange={setOccurredDate} />

          <Field
            label="Note (optional)"
            placeholder="Add context for future you"
            value={note}
            onChangeText={setNote}
            multiline
          />

          {error ? (
            <Text style={[TYPE.label, { color: colors.expense, textAlign: 'center' }]}>{error}</Text>
          ) : null}
        </ScrollView>

        <View style={[styles.footer, { backgroundColor: colors.bg, borderTopColor: colors.border }]}>
          <PrimaryButton
            label={
              editingTx
                ? 'Save changes'
                : parsedAbs && parsedAbs > 0
                  ? `Confirm ${formatPaise(signedPaise ?? 0)}`
                  : 'Save entry'
            }
            onPress={() => {
              if (params.billInstanceId) {
                const chosenPool = activePools.find((p) => p.id === poolId);
                const isNonBills = chosenPool && !chosenPool.name.toLowerCase().includes('bill');
                if (isNonBills) {
                  showDialog({
                    title: `Pay from ${chosenPool.name}?`,
                    message:
                      'This bill will be recorded against a pool other than Bills and explicitly noted.',
                    tone: 'warning',
                    icon: 'swap-horizontal-outline',
                    confirmLabel: 'Confirm & pay',
                    onConfirm: () => handleSave(),
                  });
                  return;
                }
              }
              void handleSave();
            }}
            loading={saving}
            disabled={parsedAbs === null || parsedAbs === 0}
          />
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingHorizontal: SPACE.xl,
    paddingTop: SPACE.md,
    paddingBottom: SPACE.xxxl,
    gap: SPACE.xl,
  },
  amountWrap: {
    alignItems: 'center',
    paddingVertical: SPACE.md,
    gap: 6,
  },
  amountRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  amountInput: {
    fontFamily: FONT.extrabold,
    fontSize: 44,
    fontVariant: ['tabular-nums'],
    minWidth: 100,
    textAlign: 'center',
    paddingVertical: 0,
  },
  poolPick: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderRadius: RADIUS.md,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  catGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  recentPill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADIUS.pill,
  },
  overrideBox: {
    borderRadius: RADIUS.md,
    padding: SPACE.md,
    gap: SPACE.sm,
  },
  footer: {
    paddingHorizontal: SPACE.xl,
    paddingTop: SPACE.md,
    paddingBottom: SPACE.md,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  doneWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: SPACE.xxl,
    gap: SPACE.md,
  },
  doneIcon: {
    width: 64,
    height: 64,
    borderRadius: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
