import { router, Stack, useLocalSearchParams } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { saveBillDefinitionCommand } from '../../application/commands';
import { resolveBillsPoolId } from '../../application/selectors';
import { DateStepperField } from '../../design/components/DateStepperField';
import {
  Field,
  FilterChip,
  PrimaryButton,
  SectionLabel,
} from '../../design/components/Primitives';
import { useTheme } from '../../design/theme';
import { SPACE, TYPE } from '../../design/tokens';
import { getTodayDate, parseISODate } from '../../domain/dates';
import { paiseToInputString, parseInrToPaise } from '../../domain/money';
import { BillRecurrence } from '../../domain/types';
import { useVaultStore } from '../../state/useVaultStore';

const RECURRENCES: { key: BillRecurrence; label: string }[] = [
  { key: 'monthly', label: 'Monthly' },
  { key: 'weekly', label: 'Weekly' },
  { key: 'quarterly', label: 'Quarterly' },
  { key: 'yearly', label: 'Yearly' },
  { key: 'one_time', label: 'One-time' },
];

export default function BillEditScreen() {
  const { colors } = useTheme();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const db = useVaultStore((s) => s.db);
  const data = useVaultStore((s) => s.data);
  const refresh = useVaultStore((s) => s.refresh);

  const existing = useMemo(
    () => (id ? data.billDefinitions.find((d) => d.id === id) ?? null : null),
    [id, data.billDefinitions]
  );
  const activePools = useMemo(() => data.pools.filter((p) => !p.isArchived), [data.pools]);
  const expenseCategories = useMemo(
    () => data.categories.filter((c) => c.kind === 'expense'),
    [data.categories]
  );

  const [name, setName] = useState(existing?.name ?? '');
  const [amountText, setAmountText] = useState(
    existing ? paiseToInputString(existing.expectedAmountPaise) : ''
  );
  const [recurrence, setRecurrence] = useState<BillRecurrence>(existing?.recurrence ?? 'monthly');
  const [startDate, setStartDate] = useState(existing?.startDate ?? getTodayDate());
  const [defaultPoolId, setDefaultPoolId] = useState<string | null>(
    existing?.defaultPoolId ?? resolveBillsPoolId(data) ?? activePools[0]?.id ?? null
  );
  const [categoryId, setCategoryId] = useState<string | null>(existing?.categoryId ?? null);
  const [payee, setPayee] = useState(existing?.payee ?? '');
  const [note, setNote] = useState(existing?.note ?? '');
  const [reminderEnabled, setReminderEnabled] = useState(existing?.reminderEnabled ?? true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSave() {
    if (!db) return;
    setError(null);
    const amountPaise = parseInrToPaise(amountText);
    if (!amountPaise || amountPaise <= 0) {
      setError('Enter an expected amount greater than ₹0.');
      return;
    }

    setSaving(true);
    try {
      await saveBillDefinitionCommand(db, {
        id: existing?.id,
        name,
        categoryId,
        defaultPoolId,
        expectedAmountPaise: amountPaise,
        recurrence,
        dueDay:
          recurrence === 'monthly' || recurrence === 'quarterly' || recurrence === 'yearly'
            ? parseISODate(startDate).day
            : null,
        startDate,
        endDate: null,
        payee: payee.trim() || null,
        note: note.trim() || null,
        reminderEnabled,
        reminderDaysBefore: 2,
        isActive: true,
      });
      await refresh();
      router.back();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save bill.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['bottom']}>
      <Stack.Screen options={{ title: existing ? 'Edit Bill' : 'New Bill' }} />
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Field label="Bill name" placeholder="e.g. Rent, Fiber Internet, Electricity" value={name} onChangeText={setName} />
        <Field
          label="Expected amount (₹)"
          placeholder="e.g. 12000"
          value={amountText}
          onChangeText={(t) => setAmountText(t.replace(/[^0-9.]/g, ''))}
          keyboardType="decimal-pad"
        />

        <View style={{ gap: SPACE.sm }}>
          <SectionLabel title="RECURRENCE" />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {RECURRENCES.map((r) => (
              <FilterChip
                key={r.key}
                label={r.label}
                selected={recurrence === r.key}
                onPress={() => setRecurrence(r.key)}
              />
            ))}
          </View>
        </View>

        <DateStepperField label="First / next due date" value={startDate} onChange={setStartDate} />

        <View style={{ gap: SPACE.sm }}>
          <SectionLabel title="DEFAULT POOL" />
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
            {activePools.map((p) => (
              <FilterChip
                key={p.id}
                label={p.name}
                selected={defaultPoolId === p.id}
                onPress={() => setDefaultPoolId(p.id)}
              />
            ))}
          </ScrollView>
        </View>

        <View style={{ gap: SPACE.sm }}>
          <SectionLabel title="CATEGORY (OPTIONAL)" />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {expenseCategories.map((c) => (
              <FilterChip
                key={c.id}
                label={c.name}
                selected={categoryId === c.id}
                onPress={() => setCategoryId(categoryId === c.id ? null : c.id)}
              />
            ))}
          </View>
        </View>

        <Field label="Payee (optional)" placeholder="e.g. Landlord, Airtel" value={payee} onChangeText={setPayee} />
        <Field label="Note (optional)" placeholder="Account or policy details" value={note} onChangeText={setNote} />

        <View style={styles.toggleRow}>
          <View style={{ flex: 1 }}>
            <Text style={[TYPE.headline, { color: colors.textPrimary, fontSize: 15 }]}>
              Local reminder
            </Text>
            <Text style={[TYPE.caption, { color: colors.textSecondary }]}>
              Notify 2 days before the due date. Never creates an expense.
            </Text>
          </View>
          <Switch
            value={reminderEnabled}
            onValueChange={setReminderEnabled}
            trackColor={{ true: colors.accent, false: colors.borderStrong }}
          />
        </View>

        {error ? (
          <Text style={[TYPE.label, { color: colors.expense, textAlign: 'center' }]}>{error}</Text>
        ) : null}
      </ScrollView>

      <View style={[styles.footer, { backgroundColor: colors.bg, borderTopColor: colors.border }]}>
        <PrimaryButton
          label={existing ? 'Save bill' : 'Create bill'}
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
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  footer: {
    paddingHorizontal: SPACE.xl,
    paddingTop: SPACE.md,
    paddingBottom: SPACE.md,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
});
