import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Line, Path, Rect } from 'react-native-svg';
import { formatMonthShort } from '../../domain/dates';
import { formatPaise } from '../../domain/money';
import { MonthlyComparisonPoint, PoolBalancePoint } from '../../domain/insights';
import { useTheme } from '../theme';
import { SPACE, TYPE } from '../tokens';

/**
 * Calm paired bar chart: Monthly Income vs Spending (allocations explicitly excluded).
 */
export function IncomeExpenseBarChart({
  data,
  height = 160,
}: {
  data: MonthlyComparisonPoint[];
  height?: number;
}) {
  const { colors } = useTheme();
  const maxVal = Math.max(
    1,
    ...data.map((d) => Math.max(d.incomePaise, d.expensePaise))
  );
  const width = 320;
  const padTop = 10;
  const padBottom = 6;
  const chartH = height - padTop - padBottom;
  const groupW = width / Math.max(1, data.length);
  const barW = Math.min(16, groupW * 0.28);

  return (
    <View>
      <View style={styles.legendRow}>
        <View style={styles.legendItem}>
          <View style={[styles.swatch, { backgroundColor: colors.income }]} />
          <Text style={[TYPE.caption, { color: colors.textSecondary }]}>Income</Text>
        </View>
        <View style={styles.legendItem}>
          <View style={[styles.swatch, { backgroundColor: colors.expense }]} />
          <Text style={[TYPE.caption, { color: colors.textSecondary }]}>Spending</Text>
        </View>
        <Text style={[TYPE.caption, TYPE.tabular, { color: colors.textMuted, marginLeft: 'auto' }]}>
          Peak {formatPaise(maxVal, { compact: true })}
        </Text>
      </View>

      <Svg width="100%" height={height} viewBox={`0 0 ${width} ${height}`}>
        {[0, 0.5, 1].map((step) => {
          const y = padTop + chartH * (1 - step);
          return (
            <Line
              key={step}
              x1={0}
              x2={width}
              y1={y}
              y2={y}
              stroke={colors.border}
              strokeWidth={step === 0 ? 1 : 0.75}
              strokeDasharray={step === 0 ? undefined : '4,4'}
            />
          );
        })}

        {data.map((d, i) => {
          const cx = groupW * i + groupW / 2;
          const incH = d.incomePaise > 0 ? Math.max(4, (d.incomePaise / maxVal) * chartH) : 0;
          const expH = d.expensePaise > 0 ? Math.max(4, (d.expensePaise / maxVal) * chartH) : 0;
          return (
            <React.Fragment key={d.month}>
              {incH > 0 ? (
                <Rect
                  x={cx - barW - 2}
                  y={padTop + chartH - incH}
                  width={barW}
                  height={incH}
                  rx={4}
                  fill={colors.income}
                />
              ) : null}
              {expH > 0 ? (
                <Rect
                  x={cx + 2}
                  y={padTop + chartH - expH}
                  width={barW}
                  height={expH}
                  rx={4}
                  fill={colors.expense}
                />
              ) : null}
            </React.Fragment>
          );
        })}
      </Svg>

      <View style={styles.axisLabels}>
        {data.map((d) => (
          <Text key={d.month} style={[TYPE.caption, styles.axisLabel, { color: colors.textMuted }]}>
            {formatMonthShort(d.month)}
          </Text>
        ))}
      </View>
    </View>
  );
}

/**
 * Calm line/sparkline chart tracking a single pool's accumulated balance over time.
 */
export function BalanceTrendChart({
  data,
  color,
  height = 128,
}: {
  data: PoolBalancePoint[];
  color: string;
  height?: number;
}) {
  const { colors } = useTheme();
  const values = data.map((d) => d.balancePaise);
  const minVal = Math.min(0, ...values);
  const maxVal = Math.max(100, ...values);
  const range = Math.max(1, maxVal - minVal);
  const width = 320;
  const padX = 12;
  const padY = 14;
  const chartW = width - padX * 2;
  const chartH = height - padY * 2;

  const points = data.map((d, idx) => {
    const x =
      data.length <= 1 ? width / 2 : padX + (idx / (data.length - 1)) * chartW;
    const y = padY + chartH - ((d.balancePaise - minVal) / range) * chartH;
    return { x, y, month: d.month, val: d.balancePaise };
  });

  const linePath = points
    .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
    .join(' ');

  return (
    <View>
      <Svg width="100%" height={height} viewBox={`0 0 ${width} ${height}`}>
        <Line
          x1={padX}
          x2={width - padX}
          y1={padY + chartH}
          y2={padY + chartH}
          stroke={colors.border}
          strokeWidth={1}
        />
        {points.length > 1 ? (
          <Path
            d={linePath}
            fill="none"
            stroke={color}
            strokeWidth={2.5}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        ) : null}
        {points.map((p) => (
          <Circle key={p.month} cx={p.x} cy={p.y} r={3.5} fill={color} />
        ))}
      </Svg>
      <View style={styles.axisLabels}>
        {data.map((d) => (
          <Text key={d.month} style={[TYPE.caption, styles.axisLabel, { color: colors.textMuted }]}>
            {formatMonthShort(d.month)}
          </Text>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  legendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACE.md,
    marginBottom: SPACE.sm,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  swatch: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  axisLabels: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    marginTop: 4,
  },
  axisLabel: {
    fontSize: 11,
  },
});
