import { StatusBar } from 'expo-status-bar';
import React, { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, Text, View } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { FONT } from '../tokens';
import { VaultLogo } from './VaultLogo';

/**
 * Animated cold-launch loading screen matching Vault's Emerald Editorial UI.
 * Uses native-driver Animated API for smooth 60fps with zero extra dependencies.
 */
export function VaultSplash({
  ready,
  onFinished,
}: {
  /** Signals that fonts & SQLite database are ready so splash can fade out cleanly. */
  ready: boolean;
  onFinished: () => void;
}) {
  const logoScale = useRef(new Animated.Value(0.72)).current;
  const logoOpacity = useRef(new Animated.Value(0)).current;
  const titleY = useRef(new Animated.Value(16)).current;
  const titleOpacity = useRef(new Animated.Value(0)).current;
  const ringScale = useRef(new Animated.Value(0.9)).current;
  const ringOpacity = useRef(new Animated.Value(0.35)).current;
  const progressAnim = useRef(new Animated.Value(0)).current;
  const screenOpacity = useRef(new Animated.Value(1)).current;
  const minTimeDone = useRef(false);
  const exiting = useRef(false);

  const tryExit = useRef(() => {});
  tryExit.current = () => {
    if (exiting.current || !ready || !minTimeDone.current) return;
    exiting.current = true;
    Animated.timing(screenOpacity, {
      toValue: 0,
      duration: 320,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start(() => onFinished());
  };

  useEffect(() => {
    // 1. Hero emblem entrance
    Animated.parallel([
      Animated.spring(logoScale, {
        toValue: 1,
        tension: 65,
        friction: 8,
        useNativeDriver: true,
      }),
      Animated.timing(logoOpacity, {
        toValue: 1,
        duration: 360,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
    ]).start();

    // 2. Wordmark slide-up entrance
    Animated.sequence([
      Animated.delay(140),
      Animated.parallel([
        Animated.timing(titleOpacity, {
          toValue: 1,
          duration: 360,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(titleY, {
          toValue: 0,
          duration: 420,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
      ]),
    ]).start();

    // 3. Ambient breathing pulse ring
    const pulse = Animated.loop(
      Animated.sequence([
        Animated.parallel([
          Animated.timing(ringScale, {
            toValue: 1.48,
            duration: 1100,
            easing: Easing.out(Easing.quad),
            useNativeDriver: true,
          }),
          Animated.timing(ringOpacity, {
            toValue: 0,
            duration: 1100,
            easing: Easing.out(Easing.quad),
            useNativeDriver: true,
          }),
        ]),
        Animated.parallel([
          Animated.timing(ringScale, { toValue: 0.9, duration: 0, useNativeDriver: true }),
          Animated.timing(ringOpacity, { toValue: 0.32, duration: 0, useNativeDriver: true }),
        ]),
      ])
    );
    pulse.start();

    // 4. Smooth bottom progress bar + minimum reveal window
    Animated.timing(progressAnim, {
      toValue: 1,
      duration: 950,
      easing: Easing.inOut(Easing.cubic),
      useNativeDriver: true,
    }).start();

    const timer = setTimeout(() => {
      minTimeDone.current = true;
      tryExit.current();
    }, 1050);

    return () => {
      clearTimeout(timer);
      pulse.stop();
    };
  }, [logoOpacity, logoScale, progressAnim, ringOpacity, ringScale, titleOpacity, titleY]);

  useEffect(() => {
    if (ready) {
      tryExit.current();
    }
  }, [ready]);

  return (
    <Animated.View style={[styles.overlay, { opacity: screenOpacity }]}>
      <StatusBar style="light" />
      <Svg style={StyleSheet.absoluteFill} width="100%" height="100%" preserveAspectRatio="none" viewBox="0 0 100 100">
        <Defs>
          <LinearGradient id="vaultSplashGrad" x1="0" y1="0" x2="0.2" y2="1">
            <Stop offset="0%" stopColor="#042A27" />
            <Stop offset="52%" stopColor="#0B5A52" />
            <Stop offset="100%" stopColor="#18A08B" />
          </LinearGradient>
        </Defs>
        <Rect x="0" y="0" width="100" height="100" fill="url(#vaultSplashGrad)" />
      </Svg>

      <View style={styles.center}>
        <View style={styles.logoStage}>
          <Animated.View
            style={[
              styles.pulseRing,
              {
                opacity: ringOpacity,
                transform: [{ scale: ringScale }],
              },
            ]}
          />
          <Animated.View
            style={[
              styles.logoShadow,
              {
                opacity: logoOpacity,
                transform: [{ scale: logoScale }],
              },
            ]}
          >
            <VaultLogo size={96} variant="emblem" />
          </Animated.View>
        </View>

        <Animated.View
          style={{
            alignItems: 'center',
            opacity: titleOpacity,
            transform: [{ translateY: titleY }],
            marginTop: 22,
            gap: 6,
          }}
        >
          <Text style={styles.wordmark}>Vault</Text>
          <Text style={styles.tagline}>EVERY RUPEE, ASSIGNED</Text>
        </Animated.View>
      </View>

      {/* Minimal animated progress bar */}
      <View style={styles.footer}>
        <View style={styles.track}>
          <Animated.View
            style={[
              styles.bar,
              {
                transform: [
                  {
                    scaleX: progressAnim,
                  },
                ],
              },
            ]}
          />
        </View>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    ...StyleSheet.absoluteFill,
    zIndex: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  center: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoStage: {
    width: 140,
    height: 140,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pulseRing: {
    position: 'absolute',
    width: 112,
    height: 112,
    borderRadius: 34,
    borderWidth: 2,
    borderColor: '#DCF3B8',
  },
  logoShadow: {
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 14 },
    shadowOpacity: 0.3,
    shadowRadius: 24,
    elevation: 14,
  },
  wordmark: {
    fontFamily: FONT.extrabold,
    fontSize: 34,
    letterSpacing: -1.1,
    color: '#FFFFFF',
  },
  tagline: {
    fontFamily: FONT.semibold,
    fontSize: 11,
    letterSpacing: 2.2,
    color: 'rgba(220, 243, 184, 0.85)',
  },
  footer: {
    position: 'absolute',
    bottom: 64,
    alignItems: 'center',
    width: '100%',
  },
  track: {
    width: 112,
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(255,255,255,0.2)',
    overflow: 'hidden',
  },
  bar: {
    width: '100%',
    height: 4,
    borderRadius: 2,
    backgroundColor: '#DCF3B8',
    transformOrigin: 'left',
  },
});
