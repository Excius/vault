import { Ionicons } from '@expo/vector-icons';
import { Tabs, usePathname } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../../design/theme';
import { RADIUS, SHADOW } from '../../design/tokens';

function FloatingTabIcon({
  name,
  focused,
  activeBg,
  activeFg,
  inactiveFg,
}: {
  name: keyof typeof Ionicons.glyphMap;
  focused: boolean;
  activeBg: string;
  activeFg: string;
  inactiveFg: string;
}) {
  return (
    <View
      style={[
        styles.circle,
        focused ? { backgroundColor: activeBg } : null,
      ]}
    >
      <Ionicons
        name={name}
        size={21}
        color={focused ? activeFg : inactiveFg}
      />
    </View>
  );
}

export default function TabsLayout() {
  const { colors, isDark } = useTheme();
  const pathname = usePathname();
  const insets = useSafeAreaInsets();
  const bottomOffset = Math.max(14, insets.bottom + 8);
  const isLightHeader = pathname.includes('transactions');

  return (
    <>
      <StatusBar style={isLightHeader && !isDark ? 'dark' : 'light'} />
      <Tabs
      screenOptions={{
        headerShown: false,
        sceneStyle: { backgroundColor: colors.bg },
        tabBarShowLabel: false,
        tabBarStyle: [
          styles.floatingBar,
          SHADOW.floating,
          {
            backgroundColor: colors.tabBar,
            borderColor: colors.border,
            bottom: bottomOffset,
          },
        ],
        tabBarItemStyle: {
          height: 58,
          justifyContent: 'center',
          alignItems: 'center',
        },
        tabBarButton: ({ children, onPress, onLongPress, style, accessibilityState, accessibilityLabel, testID }) => (
          <Pressable
            onPress={onPress}
            onLongPress={onLongPress}
            accessibilityState={accessibilityState}
            accessibilityLabel={accessibilityLabel}
            testID={testID}
            style={({ pressed }) => [
              style,
              {
                flex: 1,
                alignItems: 'center',
                justifyContent: 'center',
                opacity: pressed ? 0.72 : 1,
              },
            ]}
          >
            {children}
          </Pressable>
        ),
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Home',
          tabBarAccessibilityLabel: 'Home',
          tabBarIcon: ({ focused }) => (
            <FloatingTabIcon
              name={focused ? 'home' : 'home-outline'}
              focused={focused}
              activeBg={colors.ink}
              activeFg={colors.onInk}
              inactiveFg={colors.textSecondary}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="pools"
        options={{
          title: 'Pools',
          tabBarAccessibilityLabel: 'Pools',
          tabBarIcon: ({ focused }) => (
            <FloatingTabIcon
              name={focused ? 'layers' : 'layers-outline'}
              focused={focused}
              activeBg={colors.ink}
              activeFg={colors.onInk}
              inactiveFg={colors.textSecondary}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="insights"
        options={{
          title: 'Insights',
          tabBarAccessibilityLabel: 'Insights',
          tabBarIcon: ({ focused }) => (
            <FloatingTabIcon
              name={focused ? 'pie-chart' : 'pie-chart-outline'}
              focused={focused}
              activeBg={colors.ink}
              activeFg={colors.onInk}
              inactiveFg={colors.textSecondary}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="bills"
        options={{
          title: 'Bills',
          tabBarAccessibilityLabel: 'Bills',
          tabBarIcon: ({ focused }) => (
            <FloatingTabIcon
              name={focused ? 'calendar' : 'calendar-outline'}
              focused={focused}
              activeBg={colors.ink}
              activeFg={colors.onInk}
              inactiveFg={colors.textSecondary}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="transactions"
        options={{
          title: 'Ledger',
          tabBarAccessibilityLabel: 'Ledger',
          tabBarIcon: ({ focused }) => (
            <FloatingTabIcon
              name={focused ? 'grid' : 'grid-outline'}
              focused={focused}
              activeBg={colors.ink}
              activeFg={colors.onInk}
              inactiveFg={colors.textSecondary}
            />
          ),
        }}
      />
    </Tabs>
    </>
  );
}

const styles = StyleSheet.create({
  floatingBar: {
    position: 'absolute',
    left: 24,
    right: 24,
    height: 62,
    borderRadius: RADIUS.pill,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 6,
    paddingBottom: 0,
    elevation: 10,
  },
  circle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
