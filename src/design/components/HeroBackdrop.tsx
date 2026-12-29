import React from 'react';
import { StyleSheet, View, ViewStyle } from 'react-native';
import Svg, { Circle, Defs, Line, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import { useTheme } from '../theme';
import { RADIUS } from '../tokens';

/**
 * Full-width editorial gradient hero backdrop using react-native-svg.
 * Matches the bold, warm-minimalist fintech aesthetic with zero extra dependencies.
 */
export function HeroBackdrop({
  children,
  borderRadius = RADIUS.hero,
  style,
}: {
  children: React.ReactNode;
  borderRadius?: number;
  style?: ViewStyle;
}) {
  const { colors } = useTheme();
  return (
    <View style={[styles.wrap, { borderBottomLeftRadius: borderRadius, borderBottomRightRadius: borderRadius }, style]}>
      <Svg style={StyleSheet.absoluteFill} width="100%" height="100%" preserveAspectRatio="none" viewBox="0 0 100 100">
        <Defs>
          <LinearGradient id="vaultHeroGrad" x1="0" y1="0" x2="0.15" y2="1">
            <Stop offset="0%" stopColor={colors.heroTop} stopOpacity="1" />
            <Stop offset="52%" stopColor={colors.heroMid} stopOpacity="1" />
            <Stop offset="100%" stopColor={colors.heroBottom} stopOpacity="1" />
          </LinearGradient>
        </Defs>
        <Rect x="0" y="0" width="100" height="100" fill="url(#vaultHeroGrad)" />
        {/* Subtle ambient architectural highlight */}
        <Circle cx="86" cy="14" r="32" fill="#FFFFFF" fillOpacity="0.06" />
      </Svg>
      {children}
    </View>
  );
}

/**
 * Smooth glowing area sparkline designed to sit seamlessly inside a HeroBackdrop.
 * When all values are zero, renders a calm subtle dashed baseline instead of a harsh line.
 */
export function HeroAreaWave({
  values,
  height = 84,
  selectedIndex,
}: {
  values: number[];
  height?: number;
  selectedIndex?: number;
}) {
  const safeValues = values.length >= 2 ? values : [0, 0];
  const hasAnyData = safeValues.some((v) => v > 0);
  const width = 320;
  const padX = 20;
  const padTop = 12;
  const padBottom = 10;
  const chartW = width - padX * 2;
  const chartH = height - padTop - padBottom;

  if (!hasAnyData) {
    const baselineY = padTop + chartH * 0.72;
    return (
      <Svg width="100%" height={height} viewBox={`0 0 ${width} ${height}`}>
        <Line
          x1={padX}
          x2={width - padX}
          y1={baselineY}
          y2={baselineY}
          stroke="rgba(255,255,255,0.28)"
          strokeWidth={1.5}
          strokeDasharray="5,6"
        />
      </Svg>
    );
  }

  const minVal = Math.min(0, ...safeValues);
  const maxVal = Math.max(100, ...safeValues);
  const range = Math.max(1, maxVal - minVal);

  const pts = safeValues.map((v, i) => ({
    x: padX + (i / (safeValues.length - 1)) * chartW,
    y: padTop + chartH - ((v - minVal) / range) * chartH,
  }));

  // Smooth cubic bezier segments for organic editorial wave
  let lineD = `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
  for (let i = 1; i < pts.length; i++) {
    const prev = pts[i - 1];
    const curr = pts[i];
    const midX = (prev.x + curr.x) / 2;
    lineD += ` C ${midX.toFixed(1)} ${prev.y.toFixed(1)}, ${midX.toFixed(1)} ${curr.y.toFixed(1)}, ${curr.x.toFixed(1)} ${curr.y.toFixed(1)}`;
  }

  const areaD = `${lineD} L ${pts[pts.length - 1].x.toFixed(1)} ${height} L ${pts[0].x.toFixed(1)} ${height} Z`;
  const activePt =
    selectedIndex !== undefined && pts[selectedIndex] ? pts[selectedIndex] : pts[pts.length - 1];

  return (
    <Svg width="100%" height={height} viewBox={`0 0 ${width} ${height}`}>
      <Defs>
        <LinearGradient id="heroWaveFill" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.34" />
          <Stop offset="100%" stopColor="#FFFFFF" stopOpacity="0.02" />
        </LinearGradient>
      </Defs>
      <Path d={areaD} fill="url(#heroWaveFill)" />
      <Path
        d={lineD}
        fill="none"
        stroke="rgba(255,255,255,0.88)"
        strokeWidth={2.2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {activePt ? (
        <>
          <Circle cx={activePt.x} cy={activePt.y} r={8} fill="rgba(255,255,255,0.22)" />
          <Circle cx={activePt.x} cy={activePt.y} r={4.2} fill="#FFFFFF" />
        </>
      ) : null}
    </Svg>
  );
}

const styles = StyleSheet.create({
  wrap: {
    overflow: 'hidden',
  },
});
