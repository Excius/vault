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
import { EditableItemCard } from '../components/ui/EditableItemCard';
import { Badge, Button, Card, EmptyState, InputField, SectionHeader } from '../components/ui/Primitives';
import { calculateAccountBalances } from '../engine/calculations';
import { formatPaise, paiseToInputString, parseInrToPaise } from '../engine/money';
import { calculatePoolBalances, summarizePoolTotals } from '../engine/pools';
import { useTheme } from '../hooks/useTheme';
import { useFinanceStore } from '../store/useFinanceStore';
import { FONT_SIZE, RADIUS, SPACING } from '../theme/tokens';
import { Asset, AssetKind } from '../types/finance';

const ASSET_KINDS: { key: AssetKind; label: string }[] = [
  { key: 'mutual_fund', label: 'Mutual Fund' },
  { key: 'stock', label: 'Stocks' },
  { key: 'etf', label: 'ETF' },
  { key: 'fd', label: 'Fixed Deposit' },
  { key: 'gold', label: 'Gold' },
  { key: 'property', label: 'Property' },
  { key: 'other', label: 'Other' },
];

export default function AssetsScreen() {
  const { colors } = useTheme();
  const assets = useFinanceStore((s) => s.assets);
  const accounts = useFinanceStore((s) => s.accounts).filter((a) => a.isActive && a.type !== 'credit_card');
  const transactions = useFinanceStore((s) => s.transactions);
  const pools = useFinanceStore((s) => s.pools);
  const poolMovements = useFinanceStore((s) => s.poolMovements);
  const addAsset = useFinanceStore((s) => s.addAsset);
  const editAsset = useFinanceStore((s) => s.editAsset);
  const removeAsset = useFinanceStore((s) => s.removeAsset);
  const addTransaction = useFinanceStore((s) => s.addTransaction);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Asset | null>(null);
  const [name, setName] = useState('');
  const [kind, setKind] = useState<AssetKind>('mutual_fund');
  const [contributed, setContributed] = useState('');
  const [currentValue, setCurrentValue] = useState('');
  const [notes, setNotes] = useState('');
  const [deductFromBank, setDeductFromBank] = useState(true);
  const [sourceAccountId, setSourceAccountId] = useState('');

  const accountBalances = useMemo(() => {
    const map = new Map<string, number>();
    for (const s of calculateAccountBalances(accounts, transactions)) {
      map.set(s.account.id, s.currentBalancePaise);
    }
    return map;
  }, [accounts, transactions]);

  const summary = useMemo(() => {
    const totalContributed = assets.reduce((s, a) => s + a.contributedPaise, 0);
    const totalCurrent = assets.reduce((s, a) => s + a.currentValuePaise, 0);
    const poolTotals = summarizePoolTotals(calculatePoolBalances(pools, poolMovements));
    return {
      totalContributed,
      totalCurrent,
      gainPaise: totalCurrent - totalContributed,
      investmentReservePaise: poolTotals.investmentReservePaise,
    };
  }, [assets, pools, poolMovements]);

  const openCreate = () => {
    setEditing(null);
    setName('');
    setKind('mutual_fund');
    setContributed('');
    setCurrentValue('');
    setNotes('');
    setDeductFromBank(accounts.length > 0);
    setSourceAccountId(accounts[0]?.id ?? '');
    setModalOpen(true);
  };

  const openEdit = (a: Asset) => {
    setEditing(a);
    setName(a.name);
    setKind(a.kind);
    setContributed(paiseToInputString(a.contributedPaise));
    setCurrentValue(paiseToInputString(a.currentValuePaise));
    setNotes(a.notes ?? '');
    setModalOpen(true);
  };

  const handleSave = async () => {
    if (!name.trim()) {
      Alert.alert('Asset name required');
      return;
    }
    const cPaise = parseInrToPaise(contributed || '0') ?? 0;
    const vPaise = parseInrToPaise(currentValue || contributed || '0') ?? cPaise;
    const now = new Date().toISOString();

    if (editing) {
      await editAsset({
        ...editing,
        name: name.trim(),
        kind,
        currentValuePaise: vPaise,
        lastValuedAt: now,
        notes: notes.trim() || null,
      });
    } else if (deductFromBank) {
      const accId = sourceAccountId || accounts[0]?.id;
      if (!accId) {
        Alert.alert('Select a source account');
        return;
      }
      if (cPaise <= 0) {
        Alert.alert('Enter a positive amount to invest');
        return;
      }
      const avail = accountBalances.get(accId) ?? 0;
      if (cPaise > avail) {
        const accName = accounts.find((a) => a.id === accId)?.name ?? 'Account';
        Alert.alert(
          'Insufficient balance',
          `${accName} only has ${formatPaise(Math.max(0, avail))} available.`
        );
        return;
      }
      // Routes through addTransaction so Bank, Investment Reserve Pool, and Holding ALL update together!
      await addTransaction({
        type: 'investment',
        amountPaise: cPaise,
        accountId: accId,
        toAccountId: null,
        categoryId: 'cat_investment',
        subcategoryId: null,
        goalId: null,
        description: name.trim(),
        notes: notes.trim() || null,
        tags: [kind],
        occurredAt: now,
        isRecurring: false,
        recurringRuleId: null,
      });
    } else {
      await addAsset({
        name: name.trim(),
        kind,
        accountId: null,
        contributedPaise: cPaise,
        currentValuePaise: vPaise,
        lastValuedAt: now,
        notes: notes.trim() || null,
      });
    }
    setModalOpen(false);
  };

  return (
    <ScrollView keyboardShouldPersistTaps="always" style={[styles.root, { backgroundColor: colors.background }]} contentContainerStyle={styles.scroll}>
      <Card>
        <View style={styles.rowBetween}>
          <View>
            <Text style={[styles.muted, { color: colors.textMuted }]}>CURRENT VALUATION (MANUAL)</Text>
            <Text style={[styles.big, { color: colors.textPrimary }]}>{formatPaise(summary.totalCurrent)}</Text>
          </View>
          <View style={{ alignItems: 'flex-end' }}>
            <Text style={[styles.muted, { color: colors.textMuted }]}>RESERVE (UNINVESTED)</Text>
            <Text style={[styles.big, { color: colors.investment, fontSize: FONT_SIZE.xl }]}>
              {formatPaise(summary.investmentReservePaise)}
            </Text>
          </View>
        </View>
        <View style={[styles.metaRow, { borderTopColor: colors.border }]}>
          <Text style={[styles.sub, { color: colors.textSecondary }]}>
            Contributed: {formatPaise(summary.totalContributed)}
          </Text>
          <Text style={[styles.sub, { color: summary.gainPaise >= 0 ? colors.income : colors.expense, fontWeight: '700' }]}>
            {summary.gainPaise >= 0 ? '+' : ''}{formatPaise(summary.gainPaise)}
          </Text>
        </View>
      </Card>

      <Text style={[styles.disclaimer, { color: colors.textMuted }]}>
        Valuations are manually maintained. To invest money from a bank account (automatically updating Bank, Pool, and Holding together), use Quick Add → Invest. Adding here records an existing/manual asset without deducting cash.
      </Text>

      <SectionHeader title="Holdings & Assets" actionLabel="+ Add Asset" onAction={openCreate} />
      {assets.length === 0 ? (
        <EmptyState
          icon="trending-up-outline"
          title="No investments or assets yet"
          description="Track mutual funds, stocks, ETFs, fixed deposits, gold, or property with optional manual valuations."
          actionLabel="Add Holding"
          onAction={openCreate}
        />
      ) : (
        assets.map((a) => {
          const kindLabel = ASSET_KINDS.find((k) => k.key === a.kind)?.label ?? a.kind;
          const diff = a.currentValuePaise - a.contributedPaise;
          return (
            <EditableItemCard
              key={a.id}
              onEdit={() => openEdit(a)}
              style={{ marginBottom: SPACING.sm }}
              actions={[
                {
                  label: 'Delete',
                  icon: 'trash-outline',
                  color: colors.expense,
                  onPress: () =>
                    Alert.alert('Delete holding?', `Remove "${a.name}"?`, [
                      { text: 'Cancel', style: 'cancel' },
                      { text: 'Delete', style: 'destructive', onPress: () => void removeAsset(a.id) },
                    ]),
                },
              ]}
            >
              <View style={styles.rowBetween}>
                <View style={{ flex: 1 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACING.sm }}>
                    <Text style={[styles.title, { color: colors.textPrimary }]}>{a.name}</Text>
                    <Badge label={kindLabel} color={colors.investment} backgroundColor={colors.investmentSoft} />
                  </View>
                  <Text style={[styles.sub, { color: colors.textMuted, marginTop: 2 }]}>
                    Invested: {formatPaise(a.contributedPaise)}
                    {a.lastValuedAt ? ` · Updated ${a.lastValuedAt.slice(0, 10)}` : ''}
                  </Text>
                </View>
                <View style={{ alignItems: 'flex-end' }}>
                  <Text style={[styles.amt, { color: colors.textPrimary }]}>{formatPaise(a.currentValuePaise)}</Text>
                  <Text style={[styles.sub, { color: diff >= 0 ? colors.income : colors.expense, fontWeight: '600' }]}>
                    {diff >= 0 ? '+' : ''}{formatPaise(diff)}
                  </Text>
                </View>
              </View>
            </EditableItemCard>
          );
        })
      )}

      <Modal visible={modalOpen} transparent animationType="slide" statusBarTranslucent onRequestClose={() => setModalOpen(false)}>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={[styles.modalBg, { backgroundColor: colors.overlay }]}>
          <View style={[styles.modalCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Text style={[styles.modalTitle, { color: colors.textPrimary }]}>{editing ? 'Edit Asset' : 'Add Investment / Asset'}</Text>
            <ScrollView keyboardShouldPersistTaps="always" showsVerticalScrollIndicator={false} style={{ flexShrink: 1 }}>
              <InputField label="Name" placeholder="e.g. Nifty 50 Index Fund" value={name} onChangeText={setName} />
              <Text style={[styles.muted, { color: colors.textSecondary, marginBottom: 6 }]}>CATEGORY</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="always" style={{ marginBottom: SPACING.md }}>
                {ASSET_KINDS.map((k) => (
                  <Pressable key={k.key} onPress={() => setKind(k.key)} style={[styles.chip, { backgroundColor: kind === k.key ? colors.accent : colors.surfaceSubtle, borderColor: kind === k.key ? colors.accent : colors.border }]}>
                    <Text style={{ color: kind === k.key ? colors.textInverse : colors.textSecondary, fontWeight: '600', fontSize: FONT_SIZE.xs }}>{k.label}</Text>
                  </Pressable>
                ))}
              </ScrollView>
              {editing ? (
                <View style={{ marginBottom: SPACING.md, padding: SPACING.md, borderRadius: RADIUS.md, backgroundColor: colors.surfaceSubtle }}>
                  <Text style={[styles.muted, { color: colors.textMuted }]}>INVESTED (LOCKED)</Text>
                  <Text style={[styles.amt, { color: colors.textPrimary, marginTop: 2 }]}>
                    {formatPaise(editing.contributedPaise)}
                  </Text>
                  <Text style={[styles.sub, { color: colors.textMuted, marginTop: 2 }]}>
                    Use Quick Add → Invest to add more money so your bank & pools stay balanced.
                  </Text>
                </View>
              ) : (
                <>
                  <InputField label="Amount to Invest (₹)" placeholder="25000" keyboardType="decimal-pad" value={contributed} onChangeText={setContributed} />
                  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: SPACING.md }}>
                    <Text style={[styles.sub, { color: colors.textPrimary, fontWeight: '600', flex: 1, paddingRight: SPACING.sm }]}>
                      Deduct from bank & Investment Reserve
                    </Text>
                    <Switch value={deductFromBank} onValueChange={setDeductFromBank} />
                  </View>
                  {deductFromBank && accounts.length > 0 ? (
                    <>
                      <Text style={[styles.muted, { color: colors.textSecondary, marginBottom: 6 }]}>
                        SOURCE ACCOUNT · INVEST POOL {formatPaise(Math.max(0, summary.investmentReservePaise))}
                      </Text>
                      <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="always" style={{ marginBottom: SPACING.md }}>
                        {accounts.map((acc) => {
                          const selected = acc.id === (sourceAccountId || accounts[0]?.id);
                          const bal = accountBalances.get(acc.id) ?? 0;
                          return (
                            <Pressable
                              key={acc.id}
                              onPress={() => setSourceAccountId(acc.id)}
                              style={[
                                styles.chip,
                                {
                                  backgroundColor: selected ? colors.accentSoft : colors.surfaceSubtle,
                                  borderColor: selected ? colors.accent : colors.border,
                                },
                              ]}
                            >
                              <Text style={{ color: selected ? colors.accent : colors.textSecondary, fontWeight: '600', fontSize: FONT_SIZE.xs }}>
                                {acc.name} ({formatPaise(Math.max(0, bal), { compact: true })})
                              </Text>
                            </Pressable>
                          );
                        })}
                      </ScrollView>
                    </>
                  ) : null}
                </>
              )}
              {editing || !deductFromBank ? (
                <InputField label="Present Value (₹, manual)" placeholder="27500" keyboardType="decimal-pad" value={currentValue} onChangeText={setCurrentValue} />
              ) : null}
              <InputField label="Notes (optional)" value={notes} onChangeText={setNotes} />
            </ScrollView>
            <View style={{ flexDirection: 'row', gap: SPACING.sm, marginTop: SPACING.md }}>
              <Button label="Cancel" variant="secondary" onPress={() => setModalOpen(false)} style={{ flex: 1 }} />
              <Button label={editing ? 'Save Changes' : 'Save Asset'} onPress={() => void handleSave()} style={{ flex: 1 }} />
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
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  muted: { fontSize: 10, fontWeight: '700', letterSpacing: 0.8 },
  big: { fontSize: FONT_SIZE.xxl, fontWeight: '800', marginTop: 2 },
  metaRow: { flexDirection: 'row', justifyContent: 'space-between', borderTopWidth: 1, marginTop: SPACING.md, paddingTop: SPACING.sm },
  disclaimer: { fontSize: FONT_SIZE.xs, marginTop: SPACING.sm, lineHeight: 17 },
  title: { fontSize: FONT_SIZE.md, fontWeight: '700' },
  sub: { fontSize: FONT_SIZE.xs },
  amt: { fontSize: FONT_SIZE.lg, fontWeight: '700' },
  modalBg: { flex: 1, justifyContent: 'flex-end' },
  modalCard: { borderTopLeftRadius: RADIUS.xl, borderTopRightRadius: RADIUS.xl, borderTopWidth: 1, padding: SPACING.xl, maxHeight: '88%' },
  modalTitle: { fontSize: FONT_SIZE.xl, fontWeight: '700', marginBottom: SPACING.md },
  chip: { paddingHorizontal: SPACING.md, paddingVertical: SPACING.sm, borderRadius: RADIUS.pill, borderWidth: 1, marginRight: SPACING.sm },
});
