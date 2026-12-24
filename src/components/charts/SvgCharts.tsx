import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, G, Path, Rect } from 'react-native-svg';
import { useTheme } from '../../hooks/useTheme';
import { FONT_SIZE, SPACING } from '../../theme/tokens';

export interface DonutSlice {
  label: string;
  value: number;
  color: string;
}

export function DonutChart({
  slices,
  size = 156,
  strokeWidth = 22,
  centerLabel,
  centerValue,
}: {
  slices: DonutSlice[];
  size?: number;
  strokeWidth?: number;
  centerLabel?: string;
  centerValue?: string;
}) {
  const { colors } = useTheme();
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const total = slices.reduce((s, d) => s + Math.max(0, d.value), 0);

  let cumulative = 0;

  return (
    <View style={styles.donutWrap}>
      <Svg width={size} height={size}>
        <G rotation="-90" origin={`${size / 2}, ${size / 2}`}>
          <Circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            stroke={colors.surfaceSubtle}
            strokeWidth={strokeWidth}
            fill="none"
          />
          {total > 0
            ? slices
                .filter((s) => s.value > 0)
                .map((slice, idx) => {
                  const fraction = slice.value / total;
                  const dashLength = Math.max(2, fraction * circumference);
                  const dashOffset = -cumulative * circumference;
                  cumulative += fraction;
                  return (
                    <Circle
                      key={`${slice.label}-${idx}`}
                      cx={size / 2}
                      cy={size / 2}
                      r={radius}
                      stroke={slice.color}
                      strokeWidth={strokeWidth}
                      strokeDasharray={`${dashLength} ${circumference}`}
                      strokeDashoffset={dashOffset}
                      strokeLinecap="butt"
                      fill="none"
                    />
                  );
                })
            : null}
        </G>
      </Svg>
      {centerValue ? (
        <View style={styles.donutCenter} pointerEvents="none">
          {centerLabel ? (
            <Text style={[styles.donutLabel, { color: colors.textMuted }]}>{centerLabel}</Text>
          ) : null}
          <Text style={[styles.donutValue, { color: colors.textPrimary }]}>{centerValue}</Text>
        </View>
      ) : null}
    </View>
  );
}

export interface BarDatum {
  label: string;
  primary: number;
  secondary?: number;
}

export function BarComparisonChart({
  data,
  height = 140,
  primaryColor,
  secondaryColor,
}: {
  data: BarDatum[];
  height?: number;
  primaryColor: string;
  secondaryColor?: string;
}) {
  const { colors } = useTheme();
  if (data.length === 0) return null;
  const maxVal = Math.max(
    1,
    ...data.map((d) => Math.max(d.primary, d.secondary ?? 0))
  );
  const chartHeight = height - 24;
  const width = 300;
  const slot = width / data.length;
  const barWidth = secondaryColor ? Math.min(14, slot * 0.32) : Math.min(24, slot * 0.52);

  return (
    <View style={styles.barWrap}>
      <Svg width="100%" height={height} viewBox={`0 0 ${width} ${height}`}>
        {data.map((d, i) => {
          const cx = i * slot + slot / 2;
          const h1 = Math.max(2, (Math.max(0, d.primary) / maxVal) * chartHeight);
          const h2 =
            secondaryColor && d.secondary !== undefined
              ? Math.max(2, (Math.max(0, d.secondary) / maxVal) * chartHeight)
              : 0;
          return (
            <G key={`${d.label}-${i}`}>
              <Rect
                x={secondaryColor ? cx - barWidth - 2 : cx - barWidth / 2}
                y={chartHeight - h1}
                width={barWidth}
                height={h1}
                rx={4}
                fill={primaryColor}
              />
              {secondaryColor && d.secondary !== undefined ? (
                <Rect
                  x={cx + 2}
                  y={chartHeight - h2}
                  width={barWidth}
                  height={h2}
                  rx={4}
                  fill={secondaryColor}
                />
              ) : null}
            </G>
          );
        })}
      </Svg>
      <View style={styles.barLabels}>
        {data.map((d, i) => (
          <Text
            key={`${d.label}-lbl-${i}`}
            style={[styles.barLabelText, { color: colors.textMuted }]}
            numberOfLines={1}
          >
            {d.label}
          </Text>
        ))}
      </View>
    </View>
  );
}

export function SparklineChart({
  values,
  color,
  height = 56,
}: {
  values: number[];
  color: string;
  height?: number;
}) {
  if (values.length < 2) return null;
  const width = 260;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const range = Math.max(1, max - min);
  const pad = 6;
  const usableH = height - pad * 2;
  const stepX = width / (values.length - 1);

  const d = values
    .map((v, i) => {
      const x = i * stepX;
      const y = pad + (1 - (v - min) / range) * usableH;
      return `${i === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`;
    })
    .join(' ');

  return (
    <Svg width="100%" height={height} viewBox={`0 0 ${width} ${height}`}>
      <Path d={d} stroke={color} strokeWidth={2.5} fill="none" strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

const styles = StyleSheet.create({
  donutWrap: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  donutCenter: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
  },
  donutLabel: {
    fontSize: FONT_SIZE.xs,
    fontWeight: '500',
  },
  donutValue: {
    fontSize: FONT_SIZE.lg,
    fontWeight: '700',
    marginTop: 2,
  },
  barWrap: {
    width: '100%',
  },
  barLabels: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    marginTop: -SPACING.md,
  },
  barLabelText: {
    fontSize: FONT_SIZE.xs,
    flex: 1,
    textAlign: 'center',
  },
});
