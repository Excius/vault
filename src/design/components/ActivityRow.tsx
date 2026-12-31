import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { formatShortDate } from '../../domain/dates';
import { formatPaise } from '../../domain/money';
import { ActivityItem, Category, Pool } from '../../domain/types';
import { useTheme } from '../theme';
import { SPACE, TYPE } from '../tokens';
import { PoolBadge } from './Primitives';

export function ActivityRow({
  item,
  poolMap,
  categoryMap,
  contextPoolId,
  onPress,
}: {
  item: ActivityItem;
  poolMap: Map<string, Pool>;
  categoryMap: Map<string, Category>;
  contextPoolId?: string;
  onPress?: () => void;
}) {
  const { colors } = useTheme();

  if (item.kind === 'transaction') {
    const tx = item.transaction;
    const cat = tx.categoryId ? categoryMap.get(tx.categoryId) : undefined;
    const pool = tx.poolId ? poolMap.get(tx.poolId) : undefined;

    const isPositive =
      tx.type === 'income' ||
      tx.type === 'opening_balance' ||
      tx.type === 'refund' ||
      (tx.type === 'correction' && tx.amountPaise > 0);

    const amountColor = isPositive
      ? colors.income
      : tx.type === 'expense'
        ? colors.textPrimary
        : colors.expense;

    const displayAmount = formatPaise(
      tx.type === 'expense' ? -tx.amountPaise : tx.amountPaise,
      { showSign: true }
    );

    const title =
      tx.payee?.trim() ||
      cat?.name ||
      (tx.type === 'opening_balance'
        ? 'Opening balance'
        : tx.type === 'correction'
          ? 'Balance correction'
          : tx.type === 'refund'
            ? 'Refund'
            : tx.type === 'income'
              ? 'Income'
              : 'Expense');

    const subtitleParts: string[] = [];
    if (tx.type === 'income' || tx.type === 'opening_balance') {
      subtitleParts.push('Unallocated');
    } else if (pool) {
      subtitleParts.push(pool.name);
    } else if (tx.type === 'correction') {
      subtitleParts.push('Unallocated');
    }
    subtitleParts.push(formatShortDate(tx.occurredDate));
    if (tx.isOverride) subtitleParts.push('Override');

    const iconName =
      cat?.icon ??
      (tx.type === 'income'
        ? 'arrow-down-outline'
        : tx.type === 'opening_balance'
          ? 'wallet-outline'
          : tx.type === 'refund'
            ? 'arrow-undo-outline'
            : tx.type === 'correction'
              ? 'options-outline'
              : 'cart-outline');

    const iconColor = isPositive
      ? colors.income
      : tx.type === 'correction'
        ? colors.warning
        : cat?.color ?? pool?.color ?? colors.textSecondary;

    return (
      <Pressable
        onPress={onPress}
        disabled={!onPress}
        style={({ pressed }) => [
          styles.row,
          { backgroundColor: pressed ? colors.surfacePressed : 'transparent' },
        ]}
        accessibilityRole={onPress ? 'button' : 'text'}
      >
        <PoolBadge icon={iconName} color={iconColor} size={40} />
        <View style={styles.mid}>
          <Text style={[TYPE.headline, { color: colors.textPrimary, fontSize: 15 }]} numberOfLines={1}>
            {title}
          </Text>
          <View style={styles.subRow}>
            <Text style={[TYPE.caption, { color: colors.textSecondary }]} numberOfLines={1}>
              {subtitleParts.join(' · ')}
            </Text>
            {tx.billInstanceId ? (
              <Ionicons name="receipt-outline" size={11} color={colors.accent} />
            ) : null}
          </View>
        </View>
        <View style={styles.right}>
          <Text style={[TYPE.headline, TYPE.tabular, { color: amountColor, fontSize: 15 }]}>
            {displayAmount}
          </Text>
        </View>
      </Pressable>
    );
  }

  // Transfer / Allocation / Rollover
  const tr = item.transfer;
  const fromName = tr.fromPoolId ? poolMap.get(tr.fromPoolId)?.name ?? 'Archived pool' : 'Unallocated';
  const toName = tr.toPoolId ? poolMap.get(tr.toPoolId)?.name ?? 'Archived pool' : 'Unallocated';

  const isIncomingToContext = contextPoolId ? tr.toPoolId === contextPoolId : null;
  const amountText =
    isIncomingToContext === null
      ? formatPaise(tr.amountPaise)
      : formatPaise(isIncomingToContext ? tr.amountPaise : -tr.amountPaise, { showSign: true });

  const kindLabel =
    tr.kind === 'allocation'
      ? 'Allocation'
      : tr.kind === 'deallocation'
        ? 'Returned'
        : tr.kind === 'rollover'
          ? 'Rollover'
          : 'Transfer';

  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      style={({ pressed }) => [
        styles.row,
        { backgroundColor: pressed ? colors.surfacePressed : 'transparent' },
      ]}
    >
      <PoolBadge
        icon={
          tr.kind === 'allocation'
            ? 'git-branch-outline'
            : tr.kind === 'rollover'
              ? 'refresh-outline'
              : 'swap-horizontal-outline'
        }
        color={colors.transfer}
        size={40}
      />
      <View style={styles.mid}>
        <Text style={[TYPE.headline, { color: colors.textPrimary, fontSize: 15 }]} numberOfLines={1}>
          {fromName} → {toName}
        </Text>
        <Text style={[TYPE.caption, { color: colors.textSecondary }]} numberOfLines={1}>
          {kindLabel} · {formatShortDate(item.date)}
        </Text>
      </View>
      <View style={styles.right}>
        <Text
          style={[
            TYPE.headline,
            TYPE.tabular,
            {
              color:
                isIncomingToContext === true
                  ? colors.transfer
                  : colors.textSecondary,
              fontSize: 15,
            },
          ]}
        >
          {amountText}
        </Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: SPACE.lg,
    paddingVertical: 12,
    gap: 12,
    minHeight: 62,
  },
  mid: {
    flex: 1,
    gap: 2,
  },
  subRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  right: {
    alignItems: 'flex-end',
  },
});
