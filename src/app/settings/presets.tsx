import { Ionicons } from '@expo/vector-icons';
import React, { useMemo, useState } from 'react';
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { deletePresetCommand, savePresetCommand } from '../../application/commands';
import {
  Divider,
  EmptyState,
  Field,
  PrimaryButton,
  SectionLabel,
  SurfaceGroup,
} from '../../design/components/Primitives';
import { useTheme } from '../../design/theme';
import { FONT, RADIUS, SPACE, TYPE } from '../../design/tokens';
import {
  formatBasisPoints,
  formatPaise,
  parseInrToPaise,
  parsePercentToBasisPoints,
} from '../../domain/money';
import { AllocationPresetItem } from '../../domain/types';
import { useVaultStore } from '../../state/useVaultStore';

export default function PresetsScreen() {
  const { colors } = useTheme();
  const db = useVaultStore((s) => s.db);
  const data = useVaultStore((s) => s.data);
  const refresh = useVaultStore((s) => s.refresh);

  const activePools = useMemo(() => data.pools.filter((p) => !p.isArchived), [data.pools]);
  const poolMap = useMemo(() => new Map(data.pools.map((p) => [p.id, p])), [data.pools]);

  const [creating, setCreating] = useState(false);
  const [name, setName] = useState('');
  const [entries, setEntries] = useState<Record<string, { mode: 'fixed' | 'percentage'; raw: string }>>({});
  const [error, setError] = useState<string | null>(null);

  function updateEntry(poolId: string, patch: Partial<{ mode: 'fixed' | 'percentage'; raw: string }>) {
    setEntries((prev) => ({
      ...prev,
      [poolId]: { ...(prev[poolId] ?? { mode: 'percentage', raw: '' }), ...patch },
    }));
  }

  async function handleSave() {
    if (!db) return;
    setError(null);
    const items: AllocationPresetItem[] = [];
    for (const p of activePools) {
      const e = entries[p.id];
      if (!e || !e.raw.trim()) continue;
      if (e.mode === 'fixed') {
        const paise = parseInrToPaise(e.raw);
        if (paise && paise > 0) items.push({ poolId: p.id, mode: 'fixed', value: paise });
      } else {
        const bps = parsePercentToBasisPoints(e.raw);
        if (bps && bps > 0) items.push({ poolId: p.id, mode: 'percentage', value: bps });
      }
    }
    try {
      await savePresetCommand(db, { name, description: null, items, isDefault: false });
      await refresh();
      setName('');
      setEntries({});
      setCreating(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save preset.');
    }
  }

  function confirmDelete(id: string, label: string) {
    Alert.alert(`Delete "${label}"?`, 'Existing allocations are not affected.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          if (!db) return;
          await deletePresetCommand(db, id);
          await refresh();
        },
      },
    ]);
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['bottom']}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Text style={[TYPE.body, { color: colors.textSecondary }]}>
          Save reusable combinations of fixed amounts and percentages. Presets are editable suggestions — they never run automatically.
        </Text>

        {creating ? (
          <SurfaceGroup style={{ padding: SPACE.lg, gap: SPACE.md }}>
            <Field label="Preset name" placeholder="e.g. Salary split" value={name} onChangeText={setName} />
            {activePools.map((p) => {
              const e = entries[p.id] ?? { mode: 'percentage', raw: '' };
              return (
                <View key={p.id} style={styles.poolLine}>
                  <Text style={[TYPE.label, { color: colors.textPrimary, flex: 1 }]}>{p.name}</Text>
                  <Pressable
                    onPress={() => updateEntry(p.id, { mode: e.mode === 'percentage' ? 'fixed' : 'percentage', raw: '' })}
                    style={[styles.modePill, { backgroundColor: colors.surfaceTonal }]}
                  >
                    <Text style={[TYPE.caption, { color: colors.accent, fontFamily: FONT.bold }]}>
                      {e.mode === 'percentage' ? '%' : '₹'}
                    </Text>
                  </Pressable>
                  <TextInput
                    value={e.raw}
                    onChangeText={(t) => updateEntry(p.id, { raw: t.replace(/[^0-9.]/g, '') })}
                    keyboardType="decimal-pad"
                    placeholder="0"
                    placeholderTextColor={colors.textMuted}
                    style={[
                      styles.numInput,
                      TYPE.tabular,
                      { backgroundColor: colors.surfaceTonal, color: colors.textPrimary },
                    ]}
                  />
                </View>
              );
            })}
            {error ? <Text style={[TYPE.caption, { color: colors.expense }]}>{error}</Text> : null}
            <View style={{ flexDirection: 'row', gap: SPACE.sm }}>
              <PrimaryButton label="Cancel" variant="secondary" onPress={() => setCreating(false)} style={{ flex: 1 }} />
              <PrimaryButton label="Save preset" onPress={() => void handleSave()} style={{ flex: 1 }} />
            </View>
          </SurfaceGroup>
        ) : (
          <PrimaryButton label="New allocation preset" icon="add" onPress={() => setCreating(true)} />
        )}

        <View>
          <SectionLabel title="SAVED PRESETS" />
          {data.presets.length === 0 ? (
            <EmptyState
              icon="sparkles-outline"
              title="No presets yet"
              message="Create a preset like 40% Savings, 21.33% Bills, 25% Lifestyle to speed up manual allocation."
            />
          ) : (
            <SurfaceGroup>
              {data.presets.map((pr, idx) => (
                <React.Fragment key={pr.id}>
                  {idx > 0 ? <Divider inset={16} /> : null}
                  <View style={styles.presetRow}>
                    <View style={{ flex: 1, gap: 4 }}>
                      <Text style={[TYPE.headline, { color: colors.textPrimary, fontSize: 15 }]}>
                        {pr.name}
                      </Text>
                      <Text style={[TYPE.caption, TYPE.tabular, { color: colors.textSecondary }]}>
                        {pr.items
                          .map((it) => {
                            const pname = poolMap.get(it.poolId)?.name ?? 'Pool';
                            const val =
                              it.mode === 'percentage'
                                ? formatBasisPoints(it.value)
                                : formatPaise(it.value);
                            return `${pname} ${val}`;
                          })
                          .join(' · ')}
                      </Text>
                    </View>
                    <Pressable onPress={() => confirmDelete(pr.id, pr.name)} hitSlop={8}>
                      <Ionicons name="trash-outline" size={18} color={colors.expense} />
                    </Pressable>
                  </View>
                </React.Fragment>
              ))}
            </SurfaceGroup>
          )}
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
  poolLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  modePill: {
    width: 34,
    height: 36,
    borderRadius: RADIUS.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  numInput: {
    fontFamily: FONT.semibold,
    width: 96,
    height: 36,
    borderRadius: RADIUS.sm,
    paddingHorizontal: 10,
    fontSize: 15,
    textAlign: 'right',
  },
  presetRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: SPACE.lg,
    paddingVertical: 14,
    gap: 12,
  },
});
