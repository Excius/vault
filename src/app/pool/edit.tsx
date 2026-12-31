import { Ionicons } from '@expo/vector-icons';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import React, { useMemo, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { savePoolCommand } from '../../application/commands';
import {
  Field,
  FilterChip,
  PrimaryButton,
  SectionLabel,
} from '../../design/components/Primitives';
import { useTheme } from '../../design/theme';
import { RADIUS, SPACE, TYPE } from '../../design/tokens';
import { POOL_COLORS, POOL_ICONS, ROLLOVER_POLICY_META } from '../../domain/constants';
import {
  basisPointsToInputString,
  paiseToInputString,
  parseInrToPaise,
  parsePercentToBasisPoints,
} from '../../domain/money';
import { RolloverPolicy, SuggestedAllocationMode } from '../../domain/types';
import { useVaultStore } from '../../state/useVaultStore';

export default function PoolEditScreen() {
  const { colors } = useTheme();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const db = useVaultStore((s) => s.db);
  const data = useVaultStore((s) => s.data);
  const refresh = useVaultStore((s) => s.refresh);

  const existing = useMemo(() => (id ? data.pools.find((p) => p.id === id) ?? null : null), [id, data.pools]);
  const expenseCategories = useMemo(
    () => data.categories.filter((c) => c.kind === 'expense'),
    [data.categories]
  );

  const [name, setName] = useState(existing?.name ?? '');
  const [description, setDescription] = useState(existing?.description ?? '');
  const [icon, setIcon] = useState<string>(existing?.icon ?? POOL_ICONS[0]);
  const [color, setColor] = useState<string>(existing?.color ?? POOL_COLORS[0].hex);
  const [targetText, setTargetText] = useState(
    existing?.targetBalancePaise ? paiseToInputString(existing.targetBalancePaise) : ''
  );
  const [allocMode, setAllocMode] = useState<SuggestedAllocationMode>(
    existing?.suggestedAllocationMode ?? 'none'
  );
  const [allocRaw, setAllocRaw] = useState(
    existing && existing.suggestedAllocationMode === 'fixed' && existing.suggestedAllocationValue > 0
      ? paiseToInputString(existing.suggestedAllocationValue)
      : existing && existing.suggestedAllocationMode === 'percentage' && existing.suggestedAllocationValue > 0
        ? basisPointsToInputString(existing.suggestedAllocationValue)
        : ''
  );
  const [rolloverPolicy, setRolloverPolicy] = useState<RolloverPolicy>(
    existing?.rolloverPolicy ?? 'accumulate'
  );
  const [categoryIds, setCategoryIds] = useState<string[]>(existing?.categoryIds ?? []);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [policyNotice, setPolicyNotice] = useState<string | null>(null);

  const parsedTargetPaise = targetText.trim() ? parseInrToPaise(targetText) : null;
  const hasValidTarget = parsedTargetPaise !== null && parsedTargetPaise > 0;

  function toggleCategory(catId: string) {
    setCategoryIds((prev) =>
      prev.includes(catId) ? prev.filter((c) => c !== catId) : [...prev, catId]
    );
  }

  async function handleSave() {
    if (!db) return;
    setError(null);
    const targetPaise = targetText.trim() ? parseInrToPaise(targetText) : null;
    if (targetText.trim() && (!targetPaise || targetPaise <= 0)) {
      setError('Enter a valid positive target balance or leave empty.');
      return;
    }

    let resolvedAllocMode = allocMode;
    let suggestedAllocationValue = 0;
    if (allocMode === 'fixed') {
      if (!allocRaw.trim()) {
        resolvedAllocMode = 'none';
      } else {
        const p = parseInrToPaise(allocRaw);
        if (p === null || p < 0) {
          setError('Enter a valid suggested fixed amount.');
          return;
        }
        if (p === 0) resolvedAllocMode = 'none';
        else suggestedAllocationValue = p;
      }
    } else if (allocMode === 'percentage') {
      if (!allocRaw.trim()) {
        resolvedAllocMode = 'none';
      } else {
        const bps = parsePercentToBasisPoints(allocRaw);
        if (bps === null) {
          setError('Suggested percentage must be between 0% and 100%.');
          return;
        }
        if (bps === 0) resolvedAllocMode = 'none';
        else suggestedAllocationValue = bps;
      }
    }

    setSaving(true);
    try {
      await savePoolCommand(db, {
        id: existing?.id,
        name,
        description: description.trim() || null,
        icon,
        color,
        targetBalancePaise: targetPaise,
        suggestedAllocationMode: resolvedAllocMode,
        suggestedAllocationValue,
        rolloverPolicy,
        categoryIds,
      });
      await refresh();
      router.back();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save pool.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['bottom']}>
      <Stack.Screen options={{ title: existing ? 'Edit Pool' : 'New Pool' }} />
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Field
          label="Pool name"
          placeholder="e.g. Fitness, Emergency, Travel"
          value={name}
          onChangeText={setName}
        />
        <Field
          label="Description (optional)"
          placeholder="What is this money intended for?"
          value={description}
          onChangeText={setDescription}
        />

        {/* Color palette */}
        <View>
          <SectionLabel title="COLOR" />
          <View style={styles.colorRow}>
            {POOL_COLORS.map((c) => {
              const selected = color === c.hex;
              return (
                <Pressable
                  key={c.id}
                  onPress={() => setColor(c.hex)}
                  style={[
                    styles.swatch,
                    {
                      backgroundColor: c.hex,
                      borderWidth: selected ? 3 : 0,
                      borderColor: colors.textPrimary,
                    },
                  ]}
                  accessibilityLabel={c.label}
                >
                  {selected ? <Ionicons name="checkmark" size={16} color="#FFFFFF" /> : null}
                </Pressable>
              );
            })}
          </View>
        </View>

        {/* Curated Icons */}
        <View>
          <SectionLabel title="ICON" />
          <View style={styles.iconGrid}>
            {POOL_ICONS.map((ic) => {
              const selected = icon === ic;
              return (
                <Pressable
                  key={ic}
                  onPress={() => setIcon(ic)}
                  style={[
                    styles.iconTile,
                    {
                      backgroundColor: selected ? colors.accentSoft : colors.surfaceTonal,
                      borderColor: selected ? colors.accent : 'transparent',
                    },
                  ]}
                >
                  <Ionicons
                    name={ic as keyof typeof Ionicons.glyphMap}
                    size={22}
                    color={selected ? colors.accent : colors.textPrimary}
                  />
                </Pressable>
              );
            })}
          </View>
        </View>

        {/* Target Balance */}
        <Field
          label="Target balance (optional, ₹)"
          placeholder="e.g. 8000"
          value={targetText}
          onChangeText={(t) => {
            const clean = t.replace(/[^0-9.]/g, '');
            setTargetText(clean);
            const nextParsed = clean.trim() ? parseInrToPaise(clean) : null;
            if ((!nextParsed || nextParsed <= 0) && rolloverPolicy === 'maintain_target') {
              setRolloverPolicy('accumulate');
              setPolicyNotice('Target removed — rollover switched to Accumulate.');
            } else if (nextParsed && nextParsed > 0) {
              setPolicyNotice(null);
            }
          }}
          keyboardType="decimal-pad"
        />

        {/* Suggested Allocation Rule (never auto-runs) */}
        <View style={{ gap: SPACE.sm }}>
          <SectionLabel title="SUGGESTED ALLOCATION (OPTIONAL)" />
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <FilterChip
              label="None"
              selected={allocMode === 'none'}
              onPress={() => {
                setAllocMode('none');
                setAllocRaw('');
                setError(null);
              }}
            />
            <FilterChip
              label="Fixed ₹"
              selected={allocMode === 'fixed'}
              onPress={() => {
                if (allocMode !== 'fixed') setAllocRaw('');
                setAllocMode('fixed');
                setError(null);
              }}
            />
            <FilterChip
              label="Percent %"
              selected={allocMode === 'percentage'}
              onPress={() => {
                if (allocMode !== 'percentage') setAllocRaw('');
                setAllocMode('percentage');
                setError(null);
              }}
            />
          </View>
          {allocMode !== 'none' ? (
            <Field
              placeholder={allocMode === 'fixed' ? 'e.g. 5000' : 'e.g. 21.33'}
              value={allocRaw}
              onChangeText={(t) => setAllocRaw(t.replace(/[^0-9.]/g, ''))}
              keyboardType="decimal-pad"
            />
          ) : null}
          <Text style={[TYPE.caption, { color: colors.textMuted }]}>
            Used only as an editable suggestion during income allocation.
          </Text>
        </View>

        {/* Rollover policy */}
        <View style={{ gap: SPACE.sm }}>
          <SectionLabel title="MONTH-END ROLLOVER POLICY" />
          {policyNotice ? (
            <Text style={[TYPE.caption, { color: colors.accent }]}>{policyNotice}</Text>
          ) : null}
          {(Object.keys(ROLLOVER_POLICY_META) as RolloverPolicy[]).map((key) => {
            const meta = ROLLOVER_POLICY_META[key];
            const selected = rolloverPolicy === key;
            const needsTarget = key === 'maintain_target' && !hasValidTarget;
            return (
              <Pressable
                key={key}
                disabled={needsTarget}
                onPress={() => {
                  setRolloverPolicy(key);
                  setPolicyNotice(null);
                }}
                style={[
                  styles.policyRow,
                  {
                    backgroundColor: selected ? colors.accentSoft : colors.surface,
                    borderColor: selected ? colors.accent : colors.border,
                    opacity: needsTarget ? 0.48 : 1,
                  },
                ]}
              >
                <Ionicons
                  name={meta.icon as keyof typeof Ionicons.glyphMap}
                  size={20}
                  color={selected ? colors.accent : colors.textSecondary}
                />
                <View style={{ flex: 1 }}>
                  <Text style={[TYPE.headline, { color: colors.textPrimary, fontSize: 15 }]}>
                    {meta.label}
                  </Text>
                  <Text style={[TYPE.caption, { color: colors.textSecondary }]}>
                    {needsTarget
                      ? 'Set a target balance above to use this policy.'
                      : meta.description}
                  </Text>
                </View>
              </Pressable>
            );
          })}
        </View>

        {/* Category associations */}
        <View style={{ gap: SPACE.sm }}>
          <SectionLabel title="LINKED CATEGORIES (OPTIONAL)" />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {expenseCategories.map((c) => (
              <FilterChip
                key={c.id}
                label={c.name}
                selected={categoryIds.includes(c.id)}
                onPress={() => toggleCategory(c.id)}
              />
            ))}
          </View>
        </View>

        {error ? (
          <Text style={[TYPE.label, { color: colors.expense, textAlign: 'center' }]}>{error}</Text>
        ) : null}
      </ScrollView>

      <View style={[styles.footer, { backgroundColor: colors.bg, borderTopColor: colors.border }]}>
        <PrimaryButton
          label={existing ? 'Save pool' : 'Create pool'}
          onPress={() => void handleSave()}
          loading={saving}
        />
      </View>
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
  colorRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  swatch: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  iconTile: {
    width: 48,
    height: 48,
    borderRadius: 14,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  policyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderWidth: 1,
    borderRadius: RADIUS.md,
    padding: SPACE.md,
  },
  footer: {
    paddingHorizontal: SPACE.xl,
    paddingTop: SPACE.md,
    paddingBottom: SPACE.md,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
});
