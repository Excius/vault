import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { PoolBalance } from '../../domain/types';
import { useTheme } from '../theme';
import { FONT, RADIUS } from '../tokens';

/**
 * Proportional horizontal bar depicting allocated pool slices vs unallocated balance.
 * Clean, single-glance visual with zero chart clutter.
 */
export function AllocationBar({
  totalBalancePaise,
  unallocatedBalancePaise,
  poolBalances,
  height = 10,
}: {
  totalBalancePaise: number;
  unallocatedBalancePaise: number;
  poolBalances: PoolBalance[];
  height?: number;
}) {
  const { colors } = useTheme();

  const positivePools = poolBalances.filter((pb) => pb.availableBalancePaise > 0);
  const posUnalloc = Math.max(0, unallocatedBalancePaise);
  const denominator =
    positivePools.reduce((s, pb) => s + pb.availableBalancePaise, 0) + posUnalloc;

  if (totalBalancePaise <= 0 && denominator <= 0) {
    return (
      <View
        style={[
          styles.track,
          { height, backgroundColor: colors.surfaceTonal },
        ]}
      />
    );
  }

  return (
    <View
      style={[styles.track, { height, backgroundColor: colors.unallocatedBar }]}
      accessibilityRole="summary"
      accessibilityLabel="Proportion of balance allocated across pools versus unallocated"
    >
      {positivePools.map((pb) => (
        <View
          key={pb.pool.id}
          style={{
            flex: pb.availableBalancePaise,
            backgroundColor: pb.pool.color,
            height,
          }}
        />
      ))}
      {posUnalloc > 0 ? (
        <View
          style={{
            flex: posUnalloc,
            backgroundColor: colors.unallocatedBar,
            height,
          }}
        />
      ) : null}
    </View>
  );
}

/** Simple legend row beneath AllocationBar */
export function AllocationLegend({
  unallocatedBalancePaise,
  poolBalances,
}: {
  unallocatedBalancePaise: number;
  poolBalances: PoolBalance[];
}) {
  const { colors } = useTheme();
  const top = poolBalances.filter((pb) => pb.availableBalancePaise > 0).slice(0, 4);

  return (
    <View style={styles.legend}>
      {top.map((pb) => (
        <View key={pb.pool.id} style={styles.legendItem}>
          <View style={[styles.dot, { backgroundColor: pb.pool.color }]} />
          <Text style={[styles.legendText, { color: colors.textSecondary }]} numberOfLines={1}>
            {pb.pool.name}
          </Text>
        </View>
      ))}
      {unallocatedBalancePaise > 0 ? (
        <View style={styles.legendItem}>
          <View style={[styles.dot, { backgroundColor: colors.unallocatedBar }]} />
          <Text style={[styles.legendText, { color: colors.textMuted }]}>Unallocated</Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    width: '100%',
    borderRadius: RADIUS.pill,
    flexDirection: 'row',
    overflow: 'hidden',
    gap: 1.5,
  },
  legend: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    marginTop: 8,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  dot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  legendText: {
    fontFamily: FONT.medium,
    fontSize: 11,
  },
});
