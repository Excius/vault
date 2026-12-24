import { Ionicons } from '@expo/vector-icons';
import React, { useMemo, useState } from 'react';
import {
  Alert,
  FlatList,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { QuickAddModal } from '../../components/transactions/QuickAddModal';
import { EmptyState } from '../../components/ui/Primitives';
import { formatShortDate } from '../../engine/date';
import { formatPaise } from '../../engine/money';
import { useTheme } from '../../hooks/useTheme';
import { useFinanceStore } from '../../store/useFinanceStore';
import { FONT_SIZE, RADIUS, SPACING } from '../../theme/tokens';
import { TransactionType } from '../../types/finance';

const FILTERS: { key: TransactionType | 'all'; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'expense', label: 'Expense' },
  { key: 'income', label: 'Income' },
  { key: 'transfer', label: 'Transfer' },
  { key: 'investment', label: 'Invest' },
  { key: 'savings', label: 'Savings' },
  { key: 'refund', label: 'Refund' },
];

export default function TransactionsScreen() {
  const { colors } = useTheme();
  const transactions = useFinanceStore((s) => s.transactions);
  const accounts = useFinanceStore((s) => s.accounts);
  const categories = useFinanceStore((s) => s.categories);
  const removeTransaction = useFinanceStore((s) => s.removeTransaction);

  const [query, setQuery] = useState('');
  const [filterType, setFilterType] = useState<TransactionType | 'all'>('all');
  const [quickAddOpen, setQuickAddOpen] = useState(false);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return transactions.filter((tx) => {
      if (filterType !== 'all' && tx.type !== filterType) return false;
      if (!q) return true;
      const catName = categories.find((c) => c.id === tx.categoryId)?.name.toLowerCase() ?? '';
      return (
        tx.description.toLowerCase().includes(q) ||
        catName.includes(q) ||
        (tx.notes?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [transactions, filterType, query, categories]);

  const confirmDelete = (id: string, desc: string) => {
    Alert.alert(
      'Delete transaction?',
      `Remove "${desc}" from the ledger? Account balances and budgets will update immediately.`,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Delete', style: 'destructive', onPress: () => void removeTransaction(id) },
      ]
    );
  };

  return (
    <View style={[styles.root, { backgroundColor: colors.background }]}>
      <View style={styles.controls}>
        <View style={[styles.searchBox, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <Ionicons name="search-outline" size={18} color={colors.textMuted} />
          <TextInput
            placeholder="Search description, category, notes..."
            placeholderTextColor={colors.textMuted}
            value={query}
            onChangeText={setQuery}
            style={[styles.searchInput, { color: colors.textPrimary }]}
          />
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" style={styles.filterRow}>
          {FILTERS.map((f) => {
            const active = filterType === f.key;
            return (
              <Pressable
                key={f.key}
                onPress={() => setFilterType(f.key)}
                style={[
                  styles.filterChip,
                  {
                    backgroundColor: active ? colors.accent : colors.surface,
                    borderColor: active ? colors.accent : colors.border,
                  },
                ]}
              >
                <Text
                  style={{
                    fontSize: FONT_SIZE.xs,
                    fontWeight: '600',
                    color: active ? colors.textInverse : colors.textSecondary,
                  }}
                >
                  {f.label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      <FlatList
        data={filtered}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.list}
        ListEmptyComponent={
          <EmptyState
            icon="receipt-outline"
            title="No matching transactions"
            description="Record an income, expense, transfer, or investment to build your ledger."
            actionLabel="Add Transaction"
            onAction={() => setQuickAddOpen(true)}
          />
        }
        renderItem={({ item }) => {
          const cat = categories.find((c) => c.id === item.categoryId);
          const acc = accounts.find((a) => a.id === item.accountId);
          const toAcc = item.toAccountId ? accounts.find((a) => a.id === item.toAccountId) : null;
          const isPositive = item.type === 'income' || item.type === 'refund';
          const isTransfer = item.type === 'transfer';

          return (
            <Pressable
              onLongPress={() => confirmDelete(item.id, item.description)}
              style={[
                styles.row,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}
            >
              <View
                style={[
                  styles.iconCircle,
                  { backgroundColor: (cat?.color ?? colors.accent) + '1A' },
                ]}
              >
                <Ionicons
                  name={(cat?.icon ?? 'swap-horizontal-outline') as keyof typeof Ionicons.glyphMap}
                  size={18}
                  color={cat?.color ?? colors.accent}
                />
              </View>
              <View style={styles.info}>
                <Text style={[styles.title, { color: colors.textPrimary }]} numberOfLines={1}>
                  {item.description}
                </Text>
                <Text style={[styles.sub, { color: colors.textMuted }]} numberOfLines={1}>
                  {toAcc ? `${acc?.name ?? ''} → ${toAcc.name}` : acc?.name ?? 'Account'} ·{' '}
                  {formatShortDate(item.occurredAt)}
                </Text>
              </View>
              <View style={styles.right}>
                <Text
                  style={[
                    styles.amount,
                    {
                      color: isTransfer
                        ? colors.textSecondary
                        : isPositive
                          ? colors.income
                          : colors.textPrimary,
                    },
                  ]}
                >
                  {isTransfer
                    ? formatPaise(item.amountPaise)
                    : `${isPositive ? '+' : '-'}${formatPaise(item.amountPaise)}`}
                </Text>
                <Pressable onPress={() => confirmDelete(item.id, item.description)} hitSlop={8}>
                  <Ionicons name="trash-outline" size={14} color={colors.textMuted} />
                </Pressable>
              </View>
            </Pressable>
          );
        }}
      />

      <Pressable
        onPress={() => setQuickAddOpen(true)}
        style={[styles.fab, { backgroundColor: colors.accent }]}
      >
        <Ionicons name="add" size={28} color={colors.textInverse} />
      </Pressable>

      <QuickAddModal visible={quickAddOpen} onClose={() => setQuickAddOpen(false)} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  controls: {
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.sm,
    paddingBottom: SPACING.sm,
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: RADIUS.md,
    paddingHorizontal: SPACING.md,
    height: 44,
    gap: SPACING.sm,
  },
  searchInput: {
    flex: 1,
    fontSize: FONT_SIZE.md,
  },
  filterRow: {
    marginTop: SPACING.sm,
  },
  filterChip: {
    paddingHorizontal: SPACING.md,
    paddingVertical: 7,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    marginRight: SPACING.sm,
  },
  list: {
    padding: SPACING.lg,
    paddingBottom: 96,
    gap: SPACING.sm,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: RADIUS.md,
    borderWidth: 1,
    padding: SPACING.md,
    gap: SPACING.md,
  },
  iconCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  info: { flex: 1 },
  title: { fontSize: FONT_SIZE.md, fontWeight: '600' },
  sub: { fontSize: FONT_SIZE.xs, marginTop: 2 },
  right: { alignItems: 'flex-end', gap: 4 },
  amount: { fontSize: FONT_SIZE.md, fontWeight: '700' },
  fab: {
    position: 'absolute',
    right: SPACING.xl,
    bottom: SPACING.xl,
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 4,
  },
});
