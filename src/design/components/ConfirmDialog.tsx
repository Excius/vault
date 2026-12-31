import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import React, { useEffect, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useTheme } from '../theme';
import { FONT, RADIUS, SHADOW, SPACE, TYPE } from '../tokens';

export interface DialogConfig {
  title: string;
  message: string;
  tone?: 'danger' | 'warning' | 'accent' | 'income';
  icon?: keyof typeof Ionicons.glyphMap;
  confirmLabel?: string;
  /** Pass null for single-button info/error dialogs. */
  cancelLabel?: string | null;
  onConfirm?: () => void | Promise<void>;
}

type Listener = (config: DialogConfig | null) => void;
let listener: Listener | null = null;

/**
 * Shows a themed Vault confirmation or notice dialog anywhere in the app.
 * Replaces stock Android Alert.alert popups with a consistent Emerald Editorial UI.
 */
export function showDialog(config: DialogConfig): void {
  if (listener) {
    listener(config);
  }
}

export function DialogHost() {
  const { colors } = useTheme();
  const [config, setConfig] = useState<DialogConfig | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    listener = (next) => {
      setBusy(false);
      setConfig(next);
    };
    return () => {
      listener = null;
    };
  }, []);

  if (!config) return null;

  const tone = config.tone ?? 'accent';
  const iconName =
    config.icon ??
    (tone === 'danger'
      ? 'trash-outline'
      : tone === 'warning'
        ? 'alert-circle-outline'
        : tone === 'income'
          ? 'checkmark-circle-outline'
          : 'information-circle-outline');

  const accentBg =
    tone === 'danger'
      ? colors.expenseSoft
      : tone === 'warning'
        ? colors.warningSoft
        : tone === 'income'
          ? colors.incomeSoft
          : colors.accentSoft;

  const accentFg =
    tone === 'danger'
      ? colors.expense
      : tone === 'warning'
        ? colors.warning
        : tone === 'income'
          ? colors.income
          : colors.accent;

  const btnBg =
    tone === 'danger'
      ? colors.expense
      : tone === 'warning'
        ? colors.warning
        : colors.accent;

  const hasCancel = config.cancelLabel !== null;
  const confirmText = config.confirmLabel ?? (hasCancel ? 'Confirm' : 'OK');
  const cancelText = config.cancelLabel ?? 'Cancel';

  async function handleConfirm() {
    if (!config || busy) return;
    void Haptics.impactAsync(
      tone === 'danger' ? Haptics.ImpactFeedbackStyle.Medium : Haptics.ImpactFeedbackStyle.Light
    );
    const fn = config.onConfirm;
    if (!fn) {
      setConfig(null);
      return;
    }
    setBusy(true);
    try {
      await fn();
    } finally {
      setBusy(false);
      setConfig(null);
    }
  }

  return (
    <Modal
      visible
      transparent
      animationType="fade"
      onRequestClose={() => {
        if (!busy) setConfig(null);
      }}
    >
      <Pressable
        style={[styles.backdrop, { backgroundColor: colors.overlay }]}
        onPress={() => {
          if (!busy) setConfig(null);
        }}
      >
        <Pressable
          style={[
            styles.card,
            SHADOW.floating,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
          onPress={() => {}}
        >
          <View style={[styles.iconWrap, { backgroundColor: accentBg }]}>
            <Ionicons name={iconName} size={26} color={accentFg} />
          </View>

          <View style={styles.textBlock}>
            <Text style={[TYPE.titleMedium, { color: colors.textPrimary, textAlign: 'center' }]}>
              {config.title}
            </Text>
            <Text style={[TYPE.body, { color: colors.textSecondary, textAlign: 'center' }]}>
              {config.message}
            </Text>
          </View>

          <View style={styles.actions}>
            {hasCancel ? (
              <Pressable
                disabled={busy}
                onPress={() => setConfig(null)}
                style={({ pressed }) => [
                  styles.btn,
                  {
                    backgroundColor: colors.surfaceTonal,
                    opacity: pressed ? 0.78 : 1,
                  },
                ]}
              >
                <Text style={[styles.btnText, { color: colors.textPrimary }]}>{cancelText}</Text>
              </Pressable>
            ) : null}
            <Pressable
              disabled={busy}
              onPress={() => void handleConfirm()}
              style={({ pressed }) => [
                styles.btn,
                {
                  backgroundColor: btnBg,
                  opacity: busy ? 0.6 : pressed ? 0.85 : 1,
                },
              ]}
            >
              <Text style={[styles.btnText, { color: '#FFFFFF' }]}>{confirmText}</Text>
            </Pressable>
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: SPACE.xxl,
  },
  card: {
    width: '100%',
    maxWidth: 340,
    borderRadius: 28,
    borderWidth: StyleSheet.hairlineWidth,
    padding: SPACE.xl,
    alignItems: 'center',
    gap: SPACE.lg,
  },
  iconWrap: {
    width: 56,
    height: 56,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  textBlock: {
    gap: 8,
    paddingHorizontal: 4,
  },
  actions: {
    flexDirection: 'row',
    gap: 10,
    width: '100%',
  },
  btn: {
    flex: 1,
    height: 48,
    borderRadius: RADIUS.pill,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: SPACE.md,
  },
  btnText: {
    fontFamily: FONT.semibold,
    fontSize: 15,
  },
});
