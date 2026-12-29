import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import React, { useMemo, useState } from 'react';
import {
  Alert,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { deleteTransactionCommand } from '../../application/commands';
import { ActivityRow } from '../../design/components/ActivityRow';
import {
  Divider,
  EmptyState,
  FilterChip,
  PrimaryButton,
  StatusPill,
  SurfaceGroup,
} from '../../design/components/Primitives';
import { useTheme } from '../../design/theme';
import { RADIUS, SPACE, TYPE } from '../../design/tokens';
import { formatMonthLabel, formatShortDate } from '../../domain/dates';
import { buildActivityFeed } from '../../domain/ledger';
import { formatPaise } from '../../domain/money';
import { ActivityItem, MonthKey } from '../../domain/types';
import { useVaultStore } from '../../state/useVaultStore';

type TypeFilter =
  | 'all'
  | 'expense'
  | 'income'
  | 'refund'
  | 'transfer'
  | 'allocation'
  | 'correction';

export default function TransactionsScreen() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const db = useVaultStore((s) => s.db);
  const data = useVaultStore((s) => s.data);
  const refresh = useVaultStore((s) => s.refresh);

  const [query, setQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<TypeFilter>('all');
  const [poolFilter, setPoolFilter] = useState<string | null>(null);
  const [selectedItem, setSelectedItem] = useState<ActivityItem | null>(null);

  const poolMap = useMemo(() => new Map(data.pools.map((p) => [p.id, p])), [data.pools]);
  const categoryMap = useMemo(() => new Map(data.categories.map((c) => [c.id, c])), [data.categories]);

  const feed = useMemo(() => buildActivityFeed(data.transactions, data.transfers), [data.transactions, data.transfers]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return feed.filter((item) => {
      if (item.kind === 'transaction') {
        const tx = item.transaction;
        if (poolFilter && tx.poolId !== poolFilter) return false;
        if (typeFilter === 'transfer' || typeFilter === 'allocation') return false;
        if (typeFilter !== 'all' && tx.type !== typeFilter) return false;
        if (q) {
          const catName = tx.categoryId ? categoryMap.get(tx.categoryId)?.name ?? '' : '';
          const poolName = tx.poolId ? poolMap.get(tx.poolId)?.name ?? '' : 'unallocated';
          const hay = `${tx.payee ?? ''} ${tx.note ?? ''} ${catName} ${poolName} ${formatPaise(tx.amountPaise)}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      } else {
        const tr = item.transfer;
        if (poolFilter && tr.fromPoolId !== poolFilter && tr.toPoolId !== poolFilter) return false;
        if (typeFilter === 'expense' || typeFilter === 'income' || typeFilter === 'refund' || typeFilter === 'correction') {
          return false;
        }
        if (typeFilter === 'allocation' && tr.kind !== 'allocation') return false;
        if (typeFilter === 'transfer' && tr.kind === 'allocation') return false;
        if (q) {
          const from = tr.fromPoolId ? poolMap.get(tr.fromPoolId)?.name ?? '' : 'unallocated';
          const to = tr.toPoolId ? poolMap.get(tr.toPoolId)?.name ?? '' : 'unallocated';
          const hay = `${from} ${to} ${tr.note ?? ''} ${tr.kind} ${formatPaise(tr.amountPaise)}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      }
    });
  }, [feed, typeFilter, poolFilter, query, categoryMap, poolMap]);

  const grouped = useMemo(() => {
    const map = new Map<MonthKey, { items: ActivityItem[]; inPaise: number; outPaise: number }>();
    for (const item of filtered) {
      const m = item.date.slice(0, 7);
      const bucket = map.get(m) ?? { items: [], inPaise: 0, outPaise: 0 };
      bucket.items.push(item);
      if (item.kind === 'transaction') {
        const tx = item.transaction;
        if (tx.type === 'income' || tx.type === 'refund') bucket.inPaise += tx.amountPaise;
        if (tx.type === 'expense') bucket.outPaise += tx.amountPaise;
      }
      map.set(m, bucket);
    }
    return Array.from(map.entries()).sort((a, b) => (a[0] < b[0] ? 1 : -1));
  }, [filtered]);

  function confirmDelete(txId: string) {
    Alert.alert(
      'Delete transaction?',
      'This will soft-delete the entry, record an audit trail, and reconcile affected balances immediately. Linked bills return to unpaid.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            if (!db) return;
            await deleteTransactionCommand(db, txId);
            await refresh();
            setSelectedItem(null);
          },
        },
      ]
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg, paddingTop: Math.max(12, insets.top) }}>
      <View style={styles.top}>
        <View style={styles.header}>
          <Text style={[TYPE.titleLarge, { color: colors.textPrimary }]}>Ledger</Text>
          <Pressable
            onPress={() => router.push({ pathname: '/flow/entry', params: { type: 'expense' } })}
            style={[styles.addBtn, { backgroundColor: colors.ink }]}
          >
            <Ionicons name="add" size={18} color={colors.onInk} />
            <Text style={[TYPE.label, { color: colors.onInk }]}>Entry</Text>
          </Pressable>
        </View>

        <View style={[styles.searchBox, { backgroundColor: colors.surfaceTonal }]}>
          <Ionicons name="search-outline" size={18} color={colors.textMuted} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Search payee, note, pool, amount"
            placeholderTextColor={colors.textMuted}
            style={[TYPE.body, { flex: 1, color: colors.textPrimary, paddingVertical: 0 }]}
          />
          {query ? (
            <Pressable onPress={() => setQuery('')} hitSlop={8}>
              <Ionicons name="close-circle" size={18} color={colors.textMuted} />
            </Pressable>
          ) : null}
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
          {(
            [
              ['all', 'All'],
              ['expense', 'Expenses'],
              ['income', 'Income'],
              ['refund', 'Refunds'],
              ['allocation', 'Allocations'],
              ['transfer', 'Transfers'],
              ['correction', 'Corrections'],
            ] as [TypeFilter, string][]
          ).map(([k, label]) => (
            <FilterChip
              key={k}
              label={label}
              selected={typeFilter === k}
              onPress={() => setTypeFilter(k)}
            />
          ))}
        </ScrollView>

        {data.pools.length > 0 ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
            <FilterChip
              label="Any pool"
              selected={poolFilter === null}
              onPress={() => setPoolFilter(null)}
            />
            {data.pools.map((p) => (
              <FilterChip
                key={p.id}
                label={p.name}
                selected={poolFilter === p.id}
                onPress={() => setPoolFilter(poolFilter === p.id ? null : p.id)}
              />
            ))}
          </ScrollView>
        ) : null}
        {query.trim().length > 0 || typeFilter !== 'all' || poolFilter !== null ? (
          <View style={styles.filterMeta}>
            <Text style={[TYPE.caption, TYPE.tabular, { color: colors.textSecondary }]}>
              {filtered.length} matching {filtered.length === 1 ? 'entry' : 'entries'}
            </Text>
            <Pressable
              onPress={() => {
                setQuery('');
                setTypeFilter('all');
                setPoolFilter(null);
              }}
              hitSlop={8}
            >
              <Text style={[TYPE.label, { color: colors.accent }]}>Reset filters</Text>
            </Pressable>
          </View>
        ) : null}
      </View>

      <ScrollView
        contentContainerStyle={[
          styles.list,
          { paddingBottom: Math.max(112, insets.bottom + 98) },
        ]}
        showsVerticalScrollIndicator={false}
      >
        {grouped.length === 0 ? (
          <EmptyState
            icon="list-outline"
            title="No matching entries"
            message="Adjust your filters or record a transaction to see it here."
            actionLabel="Record entry"
            onAction={() => router.push({ pathname: '/flow/entry', params: { type: 'expense' } })}
          />
        ) : (
          grouped.map(([month, bucket]) => (
            <View key={month} style={{ gap: SPACE.sm }}>
              <View style={styles.monthHeader}>
                <Text style={[TYPE.eyebrow, { color: colors.textMuted }]}>
                  {formatMonthLabel(month, 'long')}
                </Text>
                <View style={styles.monthTotals}>
                  {bucket.inPaise > 0 ? (
                    <Text style={[TYPE.caption, TYPE.tabular, { color: colors.income }]}>
                      +{formatPaise(bucket.inPaise)}
                    </Text>
                  ) : null}
                  {bucket.outPaise > 0 ? (
                    <Text style={[TYPE.caption, TYPE.tabular, { color: colors.expense }]}>
                      −{formatPaise(bucket.outPaise)}
                    </Text>
                  ) : null}
                </View>
              </View>
              <SurfaceGroup>
                {bucket.items.map((item, idx) => (
                  <React.Fragment key={item.id}>
                    {idx > 0 ? <Divider inset={68} /> : null}
                    <ActivityRow
                      item={item}
                      poolMap={poolMap}
                      categoryMap={categoryMap}
                      onPress={() => setSelectedItem(item)}
                    />
                  </React.Fragment>
                ))}
              </SurfaceGroup>
            </View>
          ))
        )}
      </ScrollView>

      {/* Detail Sheet */}
      <Modal
        visible={selectedItem !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setSelectedItem(null)}
      >
        <Pressable style={[styles.backdrop, { backgroundColor: colors.overlay }]} onPress={() => setSelectedItem(null)}>
          <Pressable
            style={[styles.sheet, { backgroundColor: colors.surface }]}
            onPress={() => {}}
          >
            {selectedItem?.kind === 'transaction' ? (
              <TxDetailContent
                item={selectedItem}
                poolName={
                  selectedItem.transaction.poolId
                    ? poolMap.get(selectedItem.transaction.poolId)?.name ?? 'Archived pool'
                    : 'Unallocated'
                }
                categoryName={
                  selectedItem.transaction.categoryId
                    ? categoryMap.get(selectedItem.transaction.categoryId)?.name ?? '—'
                    : '—'
                }
                onClose={() => setSelectedItem(null)}
                onEdit={() => {
                  const id = selectedItem.transaction.id;
                  setSelectedItem(null);
                  router.push({ pathname: '/flow/entry', params: { editId: id } });
                }}
                onDelete={() => confirmDelete(selectedItem.transaction.id)}
              />
            ) : selectedItem?.kind === 'transfer' ? (
              <View style={{ gap: SPACE.md }}>
                <Text style={[TYPE.titleMedium, { color: colors.textPrimary }]}>
                  {selectedItem.transfer.kind === 'allocation'
                    ? 'Allocation'
                    : selectedItem.transfer.kind === 'rollover'
                      ? 'Month-end Rollover'
                      : 'Transfer'}
                </Text>
                <Text style={[TYPE.display, TYPE.tabular, { color: colors.transfer, fontSize: 32 }]}>
                  {formatPaise(selectedItem.transfer.amountPaise)}
                </Text>
                <Text style={[TYPE.body, { color: colors.textSecondary }]}>
                  {selectedItem.transfer.fromPoolId
                    ? poolMap.get(selectedItem.transfer.fromPoolId)?.name ?? 'Archived pool'
                    : 'Unallocated'}{' '}
                  →{' '}
                  {selectedItem.transfer.toPoolId
                    ? poolMap.get(selectedItem.transfer.toPoolId)?.name ?? 'Archived pool'
                    : 'Unallocated'}
                </Text>
                {selectedItem.transfer.note ? (
                  <Text style={[TYPE.body, { color: colors.textSecondary }]}>
                    Note: {selectedItem.transfer.note}
                  </Text>
                ) : null}
                <Text style={[TYPE.caption, { color: colors.textMuted }]}>
                  {formatShortDate(selectedItem.date)} · Total balance unchanged
                </Text>
                <PrimaryButton label="Close" variant="secondary" onPress={() => setSelectedItem(null)} />
              </View>
            ) : null}
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

function TxDetailContent({
  item,
  poolName,
  categoryName,
  onClose,
  onEdit,
  onDelete,
}: {
  item: Extract<ActivityItem, { kind: 'transaction' }>;
  poolName: string;
  categoryName: string;
  onClose: () => void;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const { colors } = useTheme();
  const tx = item.transaction;
  const isPos =
    tx.type === 'income' || tx.type === 'opening_balance' || tx.type === 'refund' || (tx.type === 'correction' && tx.amountPaise > 0);

  return (
    <View style={{ gap: SPACE.md }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <StatusPill label={tx.type.replace('_', ' ')} tone={isPos ? 'income' : 'expense'} />
        <Pressable onPress={onClose} hitSlop={8}>
          <Ionicons name="close" size={22} color={colors.textMuted} />
        </Pressable>
      </View>

      <Text
        style={[
          TYPE.display,
          TYPE.tabular,
          { fontSize: 32, color: isPos ? colors.income : colors.textPrimary },
        ]}
      >
        {formatPaise(tx.type === 'expense' ? -tx.amountPaise : tx.amountPaise, { showSign: true })}
      </Text>

      <View style={[styles.detailGrid, { borderTopColor: colors.border, borderBottomColor: colors.border }]}>
        <DetailLine label="Payee" value={tx.payee ?? '—'} />
        <DetailLine label="Pool" value={poolName} />
        <DetailLine label="Category" value={categoryName} />
        <DetailLine label="Date" value={tx.occurredTime ? `${tx.occurredDate} · ${tx.occurredTime}` : tx.occurredDate} />
        {tx.note ? <DetailLine label="Note" value={tx.note} /> : null}
        {tx.isOverride ? (
          <DetailLine label="Override" value={tx.overrideReason ?? 'Pool went negative'} warn />
        ) : null}
      </View>

      <View style={{ flexDirection: 'row', gap: SPACE.sm }}>
        <PrimaryButton label="Edit" variant="secondary" icon="create-outline" onPress={onEdit} style={{ flex: 1 }} />
        <PrimaryButton label="Delete" variant="danger" icon="trash-outline" onPress={onDelete} style={{ flex: 1 }} />
      </View>
    </View>
  );
}

function DetailLine({ label, value, warn }: { label: string; value: string; warn?: boolean }) {
  const { colors } = useTheme();
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 16 }}>
      <Text style={[TYPE.caption, { color: colors.textMuted }]}>{label}</Text>
      <Text style={[TYPE.label, { color: warn ? colors.warning : colors.textPrimary, flexShrink: 1, textAlign: 'right' }]}>
        {value}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  top: {
    paddingHorizontal: SPACE.xl,
    paddingTop: SPACE.md,
    gap: SPACE.md,
    paddingBottom: SPACE.sm,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 14,
    height: 38,
    borderRadius: RADIUS.pill,
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: RADIUS.md,
    paddingHorizontal: 12,
    height: 44,
  },
  chips: {
    gap: 8,
  },
  filterMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 2,
  },
  list: {
    paddingHorizontal: SPACE.xl,
    paddingTop: SPACE.sm,
    paddingBottom: SPACE.xxxl + 16,
    gap: SPACE.xl,
  },
  monthHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  monthTotals: {
    flexDirection: 'row',
    gap: 10,
  },
  backdrop: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  sheet: {
    borderTopLeftRadius: RADIUS.xl,
    borderTopRightRadius: RADIUS.xl,
    padding: SPACE.xl,
    paddingBottom: SPACE.xxxl,
  },
  detailGrid: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderBottomWidth: StyleSheet.hairlineWidth,
    paddingVertical: SPACE.md,
    gap: 10,
  },
});
