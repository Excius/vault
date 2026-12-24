import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Pressable, StyleSheet, Text, View, ViewStyle } from 'react-native';
import { useTheme } from '../../hooks/useTheme';
import { FONT_SIZE, SPACING } from '../../theme/tokens';
import { Card } from './Primitives';

export interface EditableItemAction {
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  onPress: () => void;
  color?: string;
}

/**
 * Shared tap-to-edit card used across Vault modules (Accounts, Income Sources,
 * Compulsory Expenses, Financial Goals, Debts & IOUs).
 * Tapping the card itself opens the edit modal — no redundant "Edit" button needed.
 */
export function EditableItemCard({
  onEdit,
  children,
  actions = [],
  style,
}: {
  onEdit: () => void;
  children: React.ReactNode;
  actions?: EditableItemAction[];
  style?: ViewStyle;
}) {
  const { colors } = useTheme();

  return (
    <Card onPress={onEdit} style={style}>
      {children}
      {actions.length > 0 ? (
        <View style={[styles.footer, { borderTopColor: colors.border }]}>
          {actions.map((action) => {
            const color = action.color ?? colors.textMuted;
            return (
              <Pressable
                key={action.label}
                onPress={action.onPress}
                style={styles.actionBtn}
                hitSlop={8}
              >
                <Ionicons name={action.icon} size={15} color={color} />
                <Text style={[styles.actionText, { color }]}>{action.label}</Text>
              </Pressable>
            );
          })}
        </View>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  footer: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: SPACING.xl,
    borderTopWidth: 1,
    marginTop: SPACING.sm,
    paddingTop: SPACING.sm,
  },
  actionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  actionText: {
    fontSize: FONT_SIZE.xs,
    fontWeight: '600',
  },
});
