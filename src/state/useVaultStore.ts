import { create } from 'zustand';
import { syncBillInstancesCommand } from '../application/commands';
import { selectBillsViewModel } from '../application/selectors';
import { SETTING_KEYS } from '../domain/constants';
import { ThemeMode, VaultStateData } from '../domain/types';
import { SqlDatabase } from '../persistence/db';
import { getVaultDb } from '../persistence/expoSqliteAdapter';
import { loadVaultState, upsertSetting } from '../persistence/repositories';
import { syncBillReminders } from '../services/notifications';
import { isPinSet } from '../services/security';

const EMPTY_DATA: VaultStateData = {
  pools: [],
  categories: [],
  transactions: [],
  audits: [],
  transfers: [],
  presets: [],
  billDefinitions: [],
  billInstances: [],
  monthReviews: [],
  debts: [],
  debtPayments: [],
  settings: {},
  backups: [],
};

interface VaultStore {
  db: SqlDatabase | null;
  data: VaultStateData;
  hydrated: boolean;
  loading: boolean;
  error: string | null;
  revision: number;
  isLocked: boolean;
  backgroundedAt: number | null;
  themeMode: ThemeMode;

  hydrate: () => Promise<void>;
  refresh: () => Promise<void>;
  setSetting: (key: string, value: string) => Promise<void>;
  unlock: () => void;
  lockNow: () => void;
  markBackgrounded: () => void;
  handleForegrounded: () => void;
}

export const useVaultStore = create<VaultStore>((set, get) => ({
  db: null,
  data: EMPTY_DATA,
  hydrated: false,
  loading: false,
  error: null,
  revision: 0,
  isLocked: false,
  backgroundedAt: null,
  themeMode: 'light',

  hydrate: async () => {
    if (get().loading) return;
    set({ loading: true, error: null });
    try {
      const db = await getVaultDb();
      await syncBillInstancesCommand(db);
      const data = await loadVaultState(db);
      const pinEnabled =
        data.settings[SETTING_KEYS.PIN_LOCK_ENABLED] === 'true' && (await isPinSet());
      const rawTheme = data.settings[SETTING_KEYS.THEME_MODE];
      const themeMode: ThemeMode =
        rawTheme === 'dark' || rawTheme === 'system' ? rawTheme : 'light';

      set({
        db,
        data,
        hydrated: true,
        loading: false,
        isLocked: pinEnabled,
        themeMode,
        revision: get().revision + 1,
      });

      const billRemindersEnabled =
        data.settings[SETTING_KEYS.BILL_REMINDERS_ENABLED] !== 'false';
      const hideSensitive =
        data.settings[SETTING_KEYS.HIDE_SENSITIVE_NOTIFICATIONS] !== 'false';
      const billVm = selectBillsViewModel(data);
      void syncBillReminders(billVm.upcoming, {
        enabled: billRemindersEnabled,
        hideSensitive,
      });
    } catch (err) {
      set({
        loading: false,
        hydrated: true,
        error: err instanceof Error ? err.message : 'Unable to open Vault database.',
      });
    }
  },

  refresh: async () => {
    const db = get().db;
    if (!db) return;
    const data = await loadVaultState(db);
    const rawTheme = data.settings[SETTING_KEYS.THEME_MODE];
    const themeMode: ThemeMode =
      rawTheme === 'dark' || rawTheme === 'system' ? rawTheme : 'light';

    set({ data, themeMode, revision: get().revision + 1 });

    const billRemindersEnabled =
      data.settings[SETTING_KEYS.BILL_REMINDERS_ENABLED] !== 'false';
    const hideSensitive =
      data.settings[SETTING_KEYS.HIDE_SENSITIVE_NOTIFICATIONS] !== 'false';
    const billVm = selectBillsViewModel(data);
    void syncBillReminders(billVm.upcoming, {
      enabled: billRemindersEnabled,
      hideSensitive,
    });
  },

  setSetting: async (key, value) => {
    const db = get().db;
    if (!db) return;
    await upsertSetting(db, key, value);
    await get().refresh();
  },

  unlock: () => set({ isLocked: false, backgroundedAt: null }),

  lockNow: () => {
    if (get().data.settings[SETTING_KEYS.PIN_LOCK_ENABLED] === 'true') {
      set({ isLocked: true });
    }
  },

  markBackgrounded: () => {
    if (!get().backgroundedAt) {
      set({ backgroundedAt: Date.now() });
    }
  },

  handleForegrounded: () => {
    const { backgroundedAt, data } = get();
    if (!backgroundedAt) return;
    const pinEnabled = data.settings[SETTING_KEYS.PIN_LOCK_ENABLED] === 'true';
    const lockAfterSec =
      Number.parseInt(data.settings[SETTING_KEYS.AUTO_LOCK_SECONDS] ?? '15', 10) || 15;
    const elapsedSec = (Date.now() - backgroundedAt) / 1000;
    if (pinEnabled && elapsedSec >= lockAfterSec) {
      set({ isLocked: true, backgroundedAt: null });
    } else {
      set({ backgroundedAt: null });
    }
  },
}));
