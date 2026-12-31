import { Ionicons } from '@expo/vector-icons';
import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { deleteCategoryCommand, saveCategoryCommand } from '../../application/commands';
import { showDialog } from '../../design/components/ConfirmDialog';
import {
  Divider,
  Field,
  FilterChip,
  PoolBadge,
  PrimaryButton,
  SectionLabel,
  SurfaceGroup,
} from '../../design/components/Primitives';
import { useTheme } from '../../design/theme';
import { SPACE, TYPE } from '../../design/tokens';
import { POOL_COLORS } from '../../domain/constants';
import { CategoryKind } from '../../domain/types';
import { useVaultStore } from '../../state/useVaultStore';

export default function CategoriesScreen() {
  const { colors } = useTheme();
  const db = useVaultStore((s) => s.db);
  const data = useVaultStore((s) => s.data);
  const refresh = useVaultStore((s) => s.refresh);

  const [kind, setKind] = useState<CategoryKind>('expense');
  const [name, setName] = useState('');
  const [color, setColor] = useState<string>(POOL_COLORS[0].hex);

  const visible = data.categories.filter((c) => c.kind === kind);

  async function handleAdd() {
    if (!db || !name.trim()) return;
    await saveCategoryCommand(db, {
      name: name.trim(),
      kind,
      icon: kind === 'income' ? 'cash-outline' : kind === 'refund' ? 'arrow-undo-outline' : 'pricetag-outline',
      color,
    });
    setName('');
    await refresh();
  }

  function handleDelete(id: string, label: string) {
    showDialog({
      title: `Delete "${label}"?`,
      message: 'Transactions using this category remain untouched.',
      tone: 'danger',
      icon: 'trash-outline',
      confirmLabel: 'Delete',
      onConfirm: async () => {
        if (!db) return;
        await deleteCategoryCommand(db, id);
        await refresh();
      },
    });
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['bottom']}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {(['expense', 'income', 'refund'] as CategoryKind[]).map((k) => (
            <FilterChip
              key={k}
              label={k.charAt(0).toUpperCase() + k.slice(1)}
              selected={kind === k}
              onPress={() => setKind(k)}
            />
          ))}
        </View>

        <SurfaceGroup style={{ padding: SPACE.lg, gap: SPACE.md }}>
          <Field
            label={`Add ${kind} category`}
            placeholder="e.g. Pets, Side project"
            value={name}
            onChangeText={setName}
          />
          <View style={{ flexDirection: 'row', gap: 10 }}>
            {POOL_COLORS.slice(0, 6).map((c) => (
              <Pressable
                key={c.id}
                onPress={() => setColor(c.hex)}
                style={[
                  styles.swatch,
                  {
                    backgroundColor: c.hex,
                    borderWidth: color === c.hex ? 2.5 : 0,
                    borderColor: colors.textPrimary,
                  },
                ]}
              />
            ))}
          </View>
          <PrimaryButton label="Add category" onPress={() => void handleAdd()} disabled={!name.trim()} />
        </SurfaceGroup>

        <View>
          <SectionLabel title={`${kind.toUpperCase()} (${visible.length})`} />
          <SurfaceGroup>
            {visible.map((c, idx) => (
              <React.Fragment key={c.id}>
                {idx > 0 ? <Divider inset={60} /> : null}
                <View style={styles.row}>
                  <PoolBadge icon={c.icon} color={c.color} size={34} />
                  <Text style={[TYPE.headline, { color: colors.textPrimary, fontSize: 15, flex: 1 }]}>
                    {c.name}
                  </Text>
                  {c.isSystem ? (
                    <Text style={[TYPE.caption, { color: colors.textMuted }]}>Default</Text>
                  ) : (
                    <Pressable onPress={() => handleDelete(c.id, c.name)} hitSlop={8}>
                      <Ionicons name="trash-outline" size={18} color={colors.expense} />
                    </Pressable>
                  )}
                </View>
              </React.Fragment>
            ))}
          </SurfaceGroup>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingHorizontal: SPACE.xl,
    paddingTop: SPACE.md,
    paddingBottom: SPACE.xxxl,
    gap: SPACE.xl,
  },
  swatch: {
    width: 28,
    height: 28,
    borderRadius: 14,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: SPACE.lg,
    paddingVertical: 12,
    gap: 12,
  },
});
