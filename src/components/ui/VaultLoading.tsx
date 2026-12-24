import React, { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, Text, View } from 'react-native';
import Svg, { Path, Polygon } from 'react-native-svg';
import { useTheme } from '../../hooks/useTheme';
import { FONT_SIZE, SPACING } from '../../theme/tokens';

/**
 * Lightweight geometric Vault brand mark (pure vector SVG — zero image asset bloat).
 */
export function VaultLogoMark({ size = 56, color }: { size?: number; color: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 64 64" fill="none">
      <Polygon
        points="32,4 56,18 56,46 32,60 8,46 8,18"
        stroke={color}
        strokeWidth={3.5}
        strokeLinejoin="round"
        fill={color + '18'}
      />
      <Path
        d="M21 24 L32 43 L43 24"
        stroke={color}
        strokeWidth={4.2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Path
        d="M26 24 L32 34 L38 24"
        stroke={color}
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
        opacity={0.55}
      />
    </Svg>
  );
}

/**
 * Ultra-lightweight startup loading screen (pure Animated + vector SVG).
 * Adds zero extra dependencies or binary bloat.
 */
export function VaultLoadingScreen({ message = 'Opening Vault...' }: { message?: string }) {
  const { colors } = useTheme();
  const pulse = useRef(new Animated.Value(0.88)).current;
  const opacity = useRef(new Animated.Value(0.65)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.parallel([
        Animated.sequence([
          Animated.timing(pulse, {
            toValue: 1.04,
            duration: 680,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: true,
          }),
          Animated.timing(pulse, {
            toValue: 0.88,
            duration: 680,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: true,
          }),
        ]),
        Animated.sequence([
          Animated.timing(opacity, {
            toValue: 1,
            duration: 680,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: true,
          }),
          Animated.timing(opacity, {
            toValue: 0.65,
            duration: 680,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: true,
          }),
        ]),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [pulse, opacity]);

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <Animated.View style={{ transform: [{ scale: pulse }], opacity }}>
        <VaultLogoMark size={72} color={colors.accent} />
      </Animated.View>
      <Text style={[styles.brand, { color: colors.textPrimary }]}>Vault</Text>
      <Text style={[styles.message, { color: colors.textMuted }]}>{message}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.sm,
  },
  brand: {
    fontSize: FONT_SIZE.xxl,
    fontWeight: '800',
    letterSpacing: -0.5,
    marginTop: SPACING.xs,
  },
  message: {
    fontSize: FONT_SIZE.sm,
    fontWeight: '500',
  },
});
