import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { router, useLocalSearchParams } from 'expo-router';
import React, { useMemo, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { recordTransferCommand } from '../../application/commands';
import {
  Field,
  FilterChip,
  PrimaryButton,
  SectionLabel,
} from '../../design/components/Primitives';
import { useTheme } from '../../design/theme';
import { FONT, RADIUS, SPACE, TYPE } from '../../design/tokens';
import { getCurrentMonthKey } from '../../domain/dates';
import { computeLedgerSnapshot, getPoolBalancePaise } from '../../domain/ledger';
import { formatPaise, paiseToInputString, parseInrToPaise } from '../../domain/money';
import { useVaultStore } from '../../state/useVaultStore';

const UNALLOC = '__UNALLOCATED__';

export default function TransferScreen() {
  const { colors } = useTheme();
  const params = useLocalSearchParams<{ fromPoolId?: string; toPoolId?: string }>();
  const db = useVaultStore((s) => s.db);
  const data = useVaultStore((s) => s.data);
  const refresh = useVaultStore((s) => s.refresh);

  const activePools = useMemo(() => data.pools.filter((p) => !p.isArchived), [data.pools]);
  const snapshot = useMemo(
    () => computeLedgerSnapshot(data.pools, data.transactions, data.transfers),
    [data.pools, data.transactions, data.transfers]
  );

  const [fromId, setFromId] = useState<string>(params.fromPoolId ?? UNALLOC);
  const [toId, setToId] = useState<string>(
    params.toPoolId ?? activePools[0]?.id ?? UNALLOC
  );
  const [amountText, setAmountText] = useState('');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const options = useMemo(
    () => [
      { id: UNALLOC, name: 'Unallocated', balance: snapshot.unallocatedBalancePaise },
      ...activePools.map((p) => ({
        id: p.id,
        name: p.name,
        balance: getPoolBalancePaise(snapshot, p.id),
      })),
    ],
    [activePools, snapshot]
  );

  const fromOpt = options.find((o) => o.id === fromId) ?? options[0];
  const toOpt = options.find((o) => o.id === toId) ?? options[0];
  const parsedPaise = parseInrToPaise(amountText);
  const amount = parsedPaise && parsedPaise > 0 ? parsedPaise : 0;

  const canSubmit =
    fromId !== toId && amount > 0 && amount <= fromOpt.balance;

  function swap() {
    const prevFrom = fromId;
    setFromId(toId);
    setToId(prevFrom);
    setError(null);
    void Haptics.selectionAsync();
  }

  async function handleConfirm() {
    if (!db || !canSubmit) return;
    setSaving(true);
    setError(null);
    try {
      await recordTransferCommand(db, {
        fromPoolId: fromId === UNALLOC ? null : fromId,
        toPoolId: toId === UNALLOC ? null : toId,
        amountPaise: amount,
        note: note.trim() || null,
        monthKey: getCurrentMonthKey(),
      });
      await refresh();
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      router.back();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to complete transfer.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['bottom']}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={{ alignItems: 'center', gap: 6, paddingVertical: SPACE.sm }}>
          <Text style={[TYPE.eyebrow, { color: colors.textMuted }]}>TRANSFER AMOUNT</Text>
          <View style={styles.amountRow}>
            <Text style={[TYPE.display, { color: colors.textMuted, fontSize: 32 }]}>₹</Text>
            <TextInput
              value={amountText}
              onChangeText={(txt) => {
                setAmountText(txt.replace(/[^0-9.]/g, ''));
                setError(null);
              }}
              keyboardType="decimal-pad"
              placeholder="0"
              placeholderTextColor={colors.textMuted}
              autoFocus
              style={[styles.amountInput, { color: colors.textPrimary }]}
            />
          </View>
          {fromOpt.balance > 0 ? (
            <View style={{ flexDirection: 'row', gap: 8 }}>
              {[25, 50, 100].map((pct) => {
                const val = Math.floor((fromOpt.balance * pct) / 100);
                return (
                  <Pressable
                    key={pct}
                    onPress={() => setAmountText(paiseToInputString(val))}
                    style={[styles.pctPill, { backgroundColor: colors.surfaceTonal }]}
                  >
                    <Text style={[TYPE.caption, { color: colors.textSecondary, fontFamily: FONT.semibold }]}>
                      {pct === 100 ? 'Max' : `${pct}%`}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          ) : null}
        </View>

        <View>
          <SectionLabel title={`FROM (${formatPaise(fromOpt.balance)} available)`} />
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
            {options.map((o) => (
              <FilterChip
                key={o.id}
                label={`${o.name} · ${formatPaise(o.balance)}`}
                selected={fromId === o.id}
                onPress={() => {
                  setFromId(o.id);
                  setError(null);
                }}
              />
            ))}
          </ScrollView>
        </View>

        <View style={{ alignItems: 'center' }}>
          <Pressable
            onPress={swap}
            style={[styles.swapBtn, { backgroundColor: colors.transferSoft }]}
            accessibilityLabel="Swap source and destination"
          >
            <Ionicons name="swap-vertical" size={20} color={colors.transfer} />
          </Pressable>
        </View>

        <View>
          <SectionLabel title={`TO (${formatPaise(toOpt.balance)} currently)`} />
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
            {options.map((o) => (
              <FilterChip
                key={o.id}
                label={`${o.name} · ${formatPaise(o.balance)}`}
                selected={toId === o.id}
                onPress={() => {
                  setToId(o.id);
                  setError(null);
                }}
              />
            ))}
          </ScrollView>
        </View>

        {/* Live before -> after reconciliation preview */}
        {fromId !== toId && amount > 0 ? (
          <View style={[styles.previewCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Text style={[TYPE.eyebrow, { color: colors.textMuted }]}>PREVIEW</Text>
            <View style={styles.previewRow}>
              <Text style={[TYPE.body, { color: colors.textSecondary }]}>{fromOpt.name}</Text>
              <Text style={[TYPE.label, TYPE.tabular, { color: colors.textPrimary }]}>
                {formatPaise(fromOpt.balance)} → {formatPaise(fromOpt.balance - amount)}
              </Text>
            </View>
            <View style={styles.previewRow}>
              <Text style={[TYPE.body, { color: colors.textSecondary }]}>{toOpt.name}</Text>
              <Text style={[TYPE.label, TYPE.tabular, { color: colors.textPrimary }]}>
                {formatPaise(toOpt.balance)} → {formatPaise(toOpt.balance + amount)}
              </Text>
            </View>
            <Text style={[TYPE.caption, { color: colors.income }]}>
              Total balance stays {formatPaise(snapshot.totalBalancePaise)} · Not counted as income or expense.
            </Text>
          </View>
        ) : null}

        <Field
          label="Note (optional)"
          placeholder="Why are you moving this money?"
          value={note}
          onChangeText={setNote}
        />

        {fromId === toId ? (
          <Text style={[TYPE.label, { color: colors.warning, textAlign: 'center' }]}>
            Source and destination must be different.
          </Text>
        ) : amount > fromOpt.balance ? (
          <Text style={[TYPE.label, { color: colors.expense, textAlign: 'center' }]}>
            Insufficient balance in {fromOpt.name}.
          </Text>
        ) : error ? (
          <Text style={[TYPE.label, { color: colors.expense, textAlign: 'center' }]}>{error}</Text>
        ) : null}
      </ScrollView>

      <View style={[styles.footer, { backgroundColor: colors.bg, borderTopColor: colors.border }]}>
        <PrimaryButton
          label={amount > 0 ? `Confirm transfer ${formatPaise(amount)}` : 'Confirm transfer'}
          onPress={() => void handleConfirm()}
          disabled={!canSubmit}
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
    gap: SPACE.lg,
  },
  amountRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  amountInput: {
    fontFamily: FONT.extrabold,
    fontSize: 44,
    fontVariant: ['tabular-nums'],
    minWidth: 100,
    textAlign: 'center',
    paddingVertical: 0,
  },
  pctPill: {
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: RADIUS.pill,
  },
  swapBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  previewCard: {
    borderRadius: RADIUS.lg,
    borderWidth: StyleSheet.hairlineWidth,
    padding: SPACE.lg,
    gap: SPACE.sm,
  },
  previewRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 12,
  },
  footer: {
    paddingHorizontal: SPACE.xl,
    paddingTop: SPACE.md,
    paddingBottom: SPACE.md,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
});
