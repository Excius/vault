import { create } from 'zustand';
import {
  clearAllFinancialData,
  deleteAccountById,
  deleteAssetById,
  deleteDebtById,
  deleteGoalById,
  deleteIncomeSourceById,
  deleteRecurringExpenseById,
  deleteTransactionById,
  insertAccount,
  insertAsset,
  insertDebt,
  insertFinancialPool,
  insertGoal,
  insertIncomeSource,
  insertRecurringExpense,
  insertTransaction,
  loadAllData,
  recordDebtPayment,
  recordPoolMovementsBatch,
  resolveRecoveryPlan,
  saveBudgetPolicy,
  saveMonthlyBudgetSnapshot,
  setAppSetting,
  toggleRecurringExpenseActive,
  updateAccount,
  updateAsset,
  updateDebt,
  updateFinancialPool,
  updateGoal,
  updateGoalProgress,
  updateIncomeSource,
  updateRecurringExpense,
  updateTransaction,
} from '../db/database';
import {
  calculateAccountBalances,
  calculateMandatoryExpenses,
  calculateMonthlyCashflow,
  calculateNetWorth,
  calculatePlannedMonthlyIncome,
  generateBudgetAllocations,
} from '../engine/calculations';
import { toMonthKey } from '../engine/date';
import {
  calculatePoolBalances,
  calculateRolloverInstructions,
  proposeWithdrawal,
  suggestMonthlyPoolAllocations,
  summarizePoolTotals,
} from '../engine/pools';
import { isPinConfigured } from '../services/security';
import {
  Account,
  Asset,
  BackupMetadata,
  BudgetAllocation,
  BudgetPolicy,
  BudgetPolicyBucket,
  Category,
  Debt,
  DebtRepayment,
  FinancialPool,
  Goal,
  IncomeSource,
  MonthKey,
  MonthlyBudget,
  PoolMovement,
  QuickAddPreset,
  RecoveryPlan,
  RecurringExpense,
  ThemeMode,
  Transaction,
} from '../types/finance';

interface FinanceStoreState {
  isHydrated: boolean;
  isLoading: boolean;
  error: string | null;

  selectedMonth: MonthKey;
  themeMode: ThemeMode;

  pinEnabled: boolean;
  biometricEnabled: boolean;
  lockTimeoutSeconds: number;
  hideSensitiveNotifications: boolean;
  isLocked: boolean;
  lastBackgroundedAt: number | null;

  // Layer A
  accounts: Account[];
  categories: Category[];
  transactions: Transaction[];
  assets: Asset[];
  debts: Debt[];
  debtRepayments: DebtRepayment[];

  // Layer B
  pools: FinancialPool[];
  poolMovements: PoolMovement[];
  recoveryPlans: RecoveryPlan[];
  incomeSources: IncomeSource[];
  recurringExpenses: RecurringExpense[];
  budgetPolicies: BudgetPolicy[];
  monthlyBudgets: MonthlyBudget[];
  budgetAllocations: BudgetAllocation[];
  goals: Goal[];

  // Utility
  quickPresets: QuickAddPreset[];
  backups: BackupMetadata[];
  settings: Record<string, string>;

  // Core Actions
  hydrate: () => Promise<void>;
  refresh: () => Promise<void>;
  setSelectedMonth: (month: MonthKey) => void;
  setThemeMode: (mode: ThemeMode) => Promise<void>;

  // Security
  setUnlocked: () => void;
  lockApp: () => void;
  markBackgrounded: () => void;
  handleForegrounded: () => void;
  updateSecuritySetting: (
    key: 'biometric_enabled' | 'lock_timeout_seconds' | 'hide_sensitive_notifications',
    value: string
  ) => Promise<void>;
  refreshPinStatus: () => Promise<void>;

  // Accounts
  addAccount: (input: Omit<Account, 'id' | 'createdAt' | 'updatedAt' | 'currency'>) => Promise<Account>;
  editAccount: (account: Account) => Promise<void>;
  removeAccount: (id: string) => Promise<{ deleted: boolean; transactionCount: number }>;

  // Transactions
  addTransaction: (
    input: Omit<Transaction, 'id' | 'createdAt' | 'updatedAt'>,
    options?: { overflowPoolId?: string | null }
  ) => Promise<Transaction>;
  editTransaction: (tx: Transaction) => Promise<void>;
  removeTransaction: (id: string) => Promise<void>;

  // Pools
  addPool: (input: Omit<FinancialPool, 'id' | 'createdAt' | 'updatedAt' | 'isSystem'>) => Promise<void>;
  editPool: (pool: FinancialPool) => Promise<void>;
  applyPoolMovements: (
    movements: Omit<PoolMovement, 'id'>[],
    recoveryEntries?: { poolId: string; amountPaise: number; reason: string }[]
  ) => Promise<void>;
  markRecoveryProgress: (id: string, addPaise: number) => Promise<void>;

  // Assets & Investments
  addAsset: (input: Omit<Asset, 'id' | 'createdAt' | 'updatedAt'>) => Promise<void>;
  editAsset: (asset: Asset) => Promise<void>;
  removeAsset: (id: string) => Promise<void>;

  // Income & Obligations
  addIncomeSource: (input: Omit<IncomeSource, 'id' | 'createdAt' | 'updatedAt'>) => Promise<void>;
  editIncomeSource: (src: IncomeSource) => Promise<void>;
  removeIncomeSource: (id: string) => Promise<void>;
  addRecurringExpense: (input: Omit<RecurringExpense, 'id' | 'createdAt' | 'updatedAt'>) => Promise<void>;
  editRecurringExpense: (item: RecurringExpense) => Promise<void>;
  toggleRecurringExpense: (id: string, isActive: boolean) => Promise<void>;
  removeRecurringExpense: (id: string) => Promise<void>;

  // Budgets
  createBudgetPolicy: (name: string, effectiveFromMonth: MonthKey, buckets: BudgetPolicyBucket[]) => Promise<void>;
  generateAndSaveBudgetForMonth: (month: MonthKey) => Promise<void>;

  // Goals
  addGoal: (input: Omit<Goal, 'id' | 'createdAt' | 'updatedAt' | 'isCompleted'>) => Promise<void>;
  editGoal: (goal: Goal) => Promise<void>;
  setGoalCurrentAmount: (goal: Goal, amountPaise: number) => Promise<void>;
  removeGoal: (id: string) => Promise<void>;

  // Debts
  addDebt: (input: Omit<Debt, 'id' | 'createdAt' | 'updatedAt' | 'isSettled'>) => Promise<void>;
  editDebt: (debt: Debt) => Promise<void>;
  payDebt: (debtId: string, amountPaise: number, accountId: string | null) => Promise<void>;
  removeDebt: (id: string) => Promise<void>;

  recordSetting: (key: string, value: string) => Promise<void>;
  resetAllData: () => Promise<void>;
}

export const useFinanceStore = create<FinanceStoreState>((set, get) => ({
  isHydrated: false,
  isLoading: false,
  error: null,

  selectedMonth: toMonthKey(new Date()),
  themeMode: 'system',

  pinEnabled: false,
  biometricEnabled: false,
  lockTimeoutSeconds: 0,
  hideSensitiveNotifications: true,
  isLocked: false,
  lastBackgroundedAt: null,

  accounts: [],
  categories: [],
  transactions: [],
  assets: [],
  debts: [],
  debtRepayments: [],
  pools: [],
  poolMovements: [],
  recoveryPlans: [],
  incomeSources: [],
  recurringExpenses: [],
  budgetPolicies: [],
  monthlyBudgets: [],
  budgetAllocations: [],
  goals: [],
  quickPresets: [],
  backups: [],
  settings: {},

  hydrate: async () => {
    set({ isLoading: true, error: null });
    try {
      const [data, pinConfigured] = await Promise.all([loadAllData(), isPinConfigured()]);
      const currentMonth = toMonthKey(new Date());
      const lastRollover = data.settings.last_rollover_month;

      // Auto-run non-destructive month-end rollover when entering a new month
      if (lastRollover && lastRollover < currentMonth) {
        const views = calculatePoolBalances(data.pools, data.poolMovements);
        const instructions = calculateRolloverInstructions(views);
        if (instructions.length > 0) {
          const now = new Date().toISOString();
          const moves = instructions.flatMap((r) => [
            { poolId: r.fromPoolId, kind: 'rollover' as const, amountPaise: -r.amountPaise, month: lastRollover, description: r.description, relatedTxId: null, occurredAt: now },
            { poolId: r.toPoolId, kind: 'rollover' as const, amountPaise: r.amountPaise, month: currentMonth, description: r.description, relatedTxId: null, occurredAt: now },
          ]);
          await recordPoolMovementsBatch(moves);
        }
        await setAppSetting('last_rollover_month', currentMonth);
      } else if (!lastRollover) {
        await setAppSetting('last_rollover_month', currentMonth);
      }

      const freshData = lastRollover && lastRollover < currentMonth ? await loadAllData() : data;
      const themeMode =
        freshData.settings.theme_mode === 'light' || freshData.settings.theme_mode === 'dark'
          ? freshData.settings.theme_mode
          : 'system';
      const biometricEnabled = freshData.settings.biometric_enabled === 'true';
      const lockTimeoutSeconds = Number.parseInt(freshData.settings.lock_timeout_seconds ?? '0', 10) || 0;
      const hideSensitiveNotifications = freshData.settings.hide_sensitive_notifications !== 'false';

      set({
        ...freshData,
        themeMode,
        pinEnabled: pinConfigured,
        biometricEnabled,
        lockTimeoutSeconds,
        hideSensitiveNotifications,
        isLocked: pinConfigured,
        isHydrated: true,
        isLoading: false,
      });
    } catch (err) {
      set({
        error: err instanceof Error ? err.message : 'Failed to initialize database.',
        isLoading: false,
        isHydrated: true,
      });
    }
  },

  refresh: async () => {
    const data = await loadAllData();
    set({ ...data });
  },

  setSelectedMonth: (month) => set({ selectedMonth: month }),
  setThemeMode: async (mode) => {
    set({ themeMode: mode });
    await setAppSetting('theme_mode', mode);
  },

  setUnlocked: () => set({ isLocked: false, lastBackgroundedAt: null }),
  lockApp: () => {
    if (get().pinEnabled) set({ isLocked: true });
  },
  markBackgrounded: () => set({ lastBackgroundedAt: Date.now() }),
  handleForegrounded: () => {
    const { pinEnabled, lastBackgroundedAt, lockTimeoutSeconds } = get();
    if (!pinEnabled || lastBackgroundedAt === null) return;
    const elapsedSeconds = (Date.now() - lastBackgroundedAt) / 1000;
    if (elapsedSeconds >= lockTimeoutSeconds) set({ isLocked: true });
    set({ lastBackgroundedAt: null });
  },
  updateSecuritySetting: async (key, value) => {
    await setAppSetting(key, value);
    if (key === 'biometric_enabled') set({ biometricEnabled: value === 'true' });
    if (key === 'lock_timeout_seconds') set({ lockTimeoutSeconds: Number.parseInt(value, 10) || 0 });
    if (key === 'hide_sensitive_notifications') set({ hideSensitiveNotifications: value !== 'false' });
  },
  refreshPinStatus: async () => {
    const pinConfigured = await isPinConfigured();
    set({ pinEnabled: pinConfigured, ...(pinConfigured ? {} : { isLocked: false }) });
  },

  addAccount: async (input) => {
    const created = await insertAccount(input);
    await get().refresh();
    return created;
  },
  editAccount: async (account) => {
    await updateAccount(account);
    await get().refresh();
  },
  removeAccount: async (id) => {
    const result = await deleteAccountById(id);
    if (result.deleted) await get().refresh();
    return result;
  },

  addTransaction: async (input, options) => {
    const created = await insertTransaction(input);
    const state = await loadAllData();
    const poolViews = calculatePoolBalances(state.pools, state.poolMovements);
    const poolTotals = summarizePoolTotals(poolViews);
    const now = new Date().toISOString();
    const month = created.occurredAt.slice(0, 7);

    const AUTO_ALLOC_CATEGORIES = new Set(['cat_salary', 'cat_stipend', 'cat_bonus']);
    const ESSENTIAL_BILL_CATEGORIES = new Set([
      'cat_rent', 'cat_groceries', 'cat_electricity', 'cat_internet',
      'cat_mobile', 'cat_insurance', 'cat_family', 'cat_emi',
    ]);

    // 1. Income (Salary / Stipend / Bonus): reserve Essential Bills FIRST, then split leftover!
    if (created.type === 'income' && created.categoryId && AUTO_ALLOC_CATEGORIES.has(created.categoryId)) {
      const nw = calculateNetWorth(calculateAccountBalances(state.accounts, state.transactions), {
        assets: state.assets,
        debts: state.debts,
      });
      const unassigned = Math.max(0, nw.liquidAssetsPaise - poolTotals.totalAllocatedPaise);
      let allocatable = Math.min(created.amountPaise, unassigned);

      const moves: Omit<PoolMovement, 'id'>[] = [];
      const billsPool = state.pools.find((p) => p.id === 'pool_bills');
      const monthlyMandatory = calculateMandatoryExpenses(state.recurringExpenses);

      if (billsPool && monthlyMandatory > 0 && allocatable > 0) {
        // Dynamic top-up: only top up Bills Reserve to the target monthly essential bills
        // so skipped bills (e.g. an unpaid recharge) don't hoard money forever.
        const currentBillsBalance = Math.max(
          0,
          poolViews.find((v) => v.pool.id === billsPool.id)?.balancePaise ?? 0
        );
        const neededTopUp = Math.max(0, monthlyMandatory - currentBillsBalance);
        const reserveForBills = Math.min(allocatable, neededTopUp);
        if (reserveForBills > 0) {
          moves.push({
            poolId: billsPool.id,
            kind: 'allocation',
            amountPaise: reserveForBills,
            month,
            description: `Bills reserve topped up from ${created.description}`,
            relatedTxId: created.id,
            occurredAt: now,
          });
          allocatable -= reserveForBills;
        }
      }

      if (allocatable > 0) {
        const plan = suggestMonthlyPoolAllocations(allocatable, state.pools);
        for (const item of plan.items) {
          if (item.suggestedPaise > 0) {
            moves.push({
              poolId: item.pool.id,
              kind: 'allocation',
              amountPaise: item.suggestedPaise,
              month,
              description: `Auto-allocated from ${created.description}`,
              relatedTxId: created.id,
              occurredAt: now,
            });
          }
        }
      }

      if (moves.length > 0) {
        await recordPoolMovementsBatch(moves);
      }
    }

    // 2. Expense / Bill: deduct from matching pool (Bills Reserve for bills, Monthly Spending -> waterfall otherwise)
    if (created.type === 'expense' && created.amountPaise > 0) {
      const descLower = created.description.trim().toLowerCase();
      const matchesBillRule = state.recurringExpenses.some(
        (r) => r.isActive && r.name.trim().toLowerCase() === descLower
      );
      const isBill =
        matchesBillRule ||
        (created.categoryId !== null && ESSENTIAL_BILL_CATEGORIES.has(created.categoryId));

      const preferredPoolId = isBill ? 'pool_bills' : 'pool_spending';
      const preferredView = poolViews.find((v) => v.pool.id === preferredPoolId);
      let remaining = Math.trunc(created.amountPaise);
      const moves: Omit<PoolMovement, 'id'>[] = [];

      if (preferredView && preferredView.balancePaise > 0) {
        const take = Math.min(remaining, preferredView.balancePaise);
        moves.push({
          poolId: preferredView.pool.id,
          kind: 'spend',
          amountPaise: -take,
          month,
          description: created.description,
          relatedTxId: created.id,
          occurredAt: now,
        });
        remaining -= take;
      }

      // Waterfall any remainder across other pools so pool balances stay aligned with liquid cash
      if (remaining > 0) {
        const otherViews = poolViews.filter((v) => v.pool.id !== preferredPoolId);
        const proposal = proposeWithdrawal(remaining, otherViews);
        for (const slice of proposal.slices) {
          moves.push({
            poolId: slice.pool.id,
            kind: 'spend',
            amountPaise: -slice.withdrawPaise,
            month,
            description: `${created.description} (overflow)`,
            relatedTxId: created.id,
            occurredAt: now,
          });
        }
      }

      if (moves.length > 0) {
        await recordPoolMovementsBatch(moves);
      }
    }

    // 3. Real investment:
    //    (a) Deduct from Investment Reserve pool first, then cascade via withdrawal priority
    //        so Unassigned NEVER goes negative (e.g. -₹800).
    //    (b) Automatically create/top-up a real holding in `assets` so Net Worth stays intact!
    if (created.type === 'investment' && created.amountPaise > 0) {
      const invView = poolViews.find((v) => v.pool.id === 'pool_invest_reserve');
      let remaining = Math.trunc(created.amountPaise);
      const moves: Omit<PoolMovement, 'id'>[] = [];

      if (invView && invView.balancePaise > 0) {
        const take = Math.min(remaining, invView.balancePaise);
        moves.push({
          poolId: invView.pool.id,
          kind: 'withdrawal',
          amountPaise: -take,
          month,
          description: `Invested: ${created.description}`,
          relatedTxId: created.id,
          occurredAt: now,
        });
        remaining -= take;
      }

      if (remaining > 0) {
        const otherViews = poolViews.filter((v) => v.pool.id !== 'pool_invest_reserve');
        if (options?.overflowPoolId) {
          const picked = otherViews.find((v) => v.pool.id === options.overflowPoolId);
          if (picked && picked.balancePaise > 0) {
            const take = Math.min(remaining, picked.balancePaise);
            moves.push({
              poolId: picked.pool.id,
              kind: 'withdrawal',
              amountPaise: -take,
              month,
              description: `Invested: ${created.description} (from ${picked.pool.name})`,
              relatedTxId: created.id,
              occurredAt: now,
            });
            remaining -= take;
          }
        }
        if (remaining > 0) {
          const fallbackViews = otherViews.filter((v) => v.pool.id !== options?.overflowPoolId);
          const proposal = proposeWithdrawal(remaining, fallbackViews);
          for (const slice of proposal.slices) {
            moves.push({
              poolId: slice.pool.id,
              kind: 'withdrawal',
              amountPaise: -slice.withdrawPaise,
              month,
              description: `Invested: ${created.description} (from ${slice.pool.name})`,
              relatedTxId: created.id,
              occurredAt: now,
            });
          }
        }
      }

      if (moves.length > 0) {
        await recordPoolMovementsBatch(moves);
      }

      // Only create/update a holding in `assets` if NOT already transferring into an investment account
      const destAcc = created.toAccountId
        ? state.accounts.find((a) => a.id === created.toAccountId)
        : null;
      if (!destAcc || destAcc.type !== 'investment') {
        const descLower = created.description.trim().toLowerCase();
        const existingAsset = state.assets.find(
          (a) => !a.accountId && a.name.trim().toLowerCase() === descLower
        );
        if (existingAsset) {
          await updateAsset({
            ...existingAsset,
            contributedPaise: existingAsset.contributedPaise + created.amountPaise,
            currentValuePaise: existingAsset.currentValuePaise + created.amountPaise,
            lastValuedAt: now,
          });
        } else {
          await insertAsset({
            name: created.description.trim() || 'Investment Holding',
            kind: 'mutual_fund',
            accountId: null,
            contributedPaise: created.amountPaise,
            currentValuePaise: created.amountPaise,
            lastValuedAt: now,
            notes: 'Created from Invest transaction',
          });
        }
      }
    }

    // 3b. Transfer from liquid account -> credit card (bill payment):
    //     Reduce pools via withdrawal priority so Total Pools + Unassigned === Liquid Cash stays exact!
    if (created.type === 'transfer' && created.toAccountId && created.amountPaise > 0) {
      const destAcc = state.accounts.find((a) => a.id === created.toAccountId);
      const srcAcc = state.accounts.find((a) => a.id === created.accountId);
      if (destAcc?.type === 'credit_card' && srcAcc && srcAcc.type !== 'credit_card') {
        const proposal = proposeWithdrawal(created.amountPaise, poolViews);
        if (proposal.slices.length > 0) {
          await recordPoolMovementsBatch(
            proposal.slices.map((slice) => ({
              poolId: slice.pool.id,
              kind: 'spend' as const,
              amountPaise: -slice.withdrawPaise,
              month,
              description: `Card bill: ${created.description}`,
              relatedTxId: created.id,
              occurredAt: now,
            }))
          );
        }
      }
    }

    // 4. Save transaction (Future Purchase -> Future Goals pool, else Emergency Fund pool)
    // Pulls from Unassigned first, then cascades from lower-priority pools so totals NEVER disappear or drift.
    if (created.type === 'savings' && created.amountPaise > 0) {
      const targetPoolId =
        created.categoryId === 'cat_future_purchase' ? 'pool_goals' : 'pool_emergency';
      const targetPool = state.pools.find((p) => p.id === targetPoolId);
      if (targetPool) {
        const nw = calculateNetWorth(calculateAccountBalances(state.accounts, state.transactions), {
          assets: state.assets,
          debts: state.debts,
        });
        const unassigned = Math.max(0, nw.liquidAssetsPaise - poolTotals.totalAllocatedPaise);
        const moves: Omit<PoolMovement, 'id'>[] = [];

        moves.push({
          poolId: targetPool.id,
          kind: 'allocation',
          amountPaise: created.amountPaise,
          month,
          description: `Saved: ${created.description}`,
          relatedTxId: created.id,
          occurredAt: now,
        });

        const shortfall = Math.max(0, created.amountPaise - unassigned);
        if (shortfall > 0) {
          const otherViews = poolViews.filter((v) => v.pool.id !== targetPool.id);
          const proposal = proposeWithdrawal(shortfall, otherViews);
          for (const slice of proposal.slices) {
            moves.push({
              poolId: slice.pool.id,
              kind: 'transfer',
              amountPaise: -slice.withdrawPaise,
              month,
              description: `Moved to ${targetPool.name}`,
              relatedTxId: created.id,
              occurredAt: now,
            });
          }
        }

        await recordPoolMovementsBatch(moves);
      }
    }

    await get().refresh();
    return created;
  },
  editTransaction: async (tx) => {
    await updateTransaction(tx);
    await get().refresh();
  },
  removeTransaction: async (id) => {
    await deleteTransactionById(id);
    await get().refresh();
  },

  addPool: async (input) => {
    await insertFinancialPool(input);
    await get().refresh();
  },
  editPool: async (pool) => {
    await updateFinancialPool(pool);
    await get().refresh();
  },
  applyPoolMovements: async (movements, recoveryEntries = []) => {
    await recordPoolMovementsBatch(movements, recoveryEntries);
    await get().refresh();
  },
  markRecoveryProgress: async (id, addPaise) => {
    await resolveRecoveryPlan(id, addPaise);
    await get().refresh();
  },

  addAsset: async (input) => {
    await insertAsset(input);
    await get().refresh();
  },
  editAsset: async (asset) => {
    await updateAsset(asset);
    await get().refresh();
  },
  removeAsset: async (id) => {
    await deleteAssetById(id);
    await get().refresh();
  },

  addIncomeSource: async (input) => {
    await insertIncomeSource(input);
    await get().refresh();
  },
  editIncomeSource: async (src) => {
    await updateIncomeSource(src);
    await get().refresh();
  },
  removeIncomeSource: async (id) => {
    await deleteIncomeSourceById(id);
    await get().refresh();
  },

  addRecurringExpense: async (input) => {
    await insertRecurringExpense(input);
    await get().refresh();
  },
  editRecurringExpense: async (item) => {
    await updateRecurringExpense(item);
    await get().refresh();
  },
  toggleRecurringExpense: async (id, isActive) => {
    await toggleRecurringExpenseActive(id, isActive);
    await get().refresh();
  },
  removeRecurringExpense: async (id) => {
    await deleteRecurringExpenseById(id);
    await get().refresh();
  },

  createBudgetPolicy: async (name, effectiveFromMonth, buckets) => {
    await saveBudgetPolicy({ name, effectiveFromMonth, buckets });
    await get().refresh();
  },
  generateAndSaveBudgetForMonth: async (month) => {
    const { incomeSources, recurringExpenses, budgetPolicies, transactions } = get();
    const policy =
      budgetPolicies.find((p) => p.isActive && p.effectiveFromMonth <= month) ?? budgetPolicies[0];
    if (!policy) return;
    const plannedIncome = calculatePlannedMonthlyIncome(incomeSources, month);
    const cashflow = calculateMonthlyCashflow(transactions, month);
    const incomeBasis = cashflow.actualIncomePaise > 0 ? cashflow.actualIncomePaise : plannedIncome;
    const mandatory = calculateMandatoryExpenses(recurringExpenses);
    const plan = generateBudgetAllocations(incomeBasis, mandatory, policy);
    await saveMonthlyBudgetSnapshot(
      {
        month,
        policyId: policy.id,
        plannedIncomePaise: plannedIncome,
        actualIncomePaise: cashflow.actualIncomePaise,
        mandatoryReservedPaise: plan.mandatoryReservedPaise,
        availableToAllocatePaise: plan.availableToAllocatePaise,
        isLocked: false,
      },
      plan.allocations
    );
    await get().refresh();
  },

  addGoal: async (input) => {
    await insertGoal(input);
    await get().refresh();
  },
  editGoal: async (goal) => {
    await updateGoal(goal);
    await get().refresh();
  },
  setGoalCurrentAmount: async (goal, amountPaise) => {
    await updateGoalProgress(goal.id, amountPaise, goal.targetAmountPaise);
    await get().refresh();
  },
  removeGoal: async (id) => {
    await deleteGoalById(id);
    await get().refresh();
  },

  addDebt: async (input) => {
    await insertDebt(input);
    await get().refresh();
  },
  editDebt: async (debt) => {
    await updateDebt(debt);
    await get().refresh();
  },
  payDebt: async (debtId, amountPaise, accountId) => {
    await recordDebtPayment({ debtId, amountPaise, accountId });
    await get().refresh();
  },
  removeDebt: async (id) => {
    await deleteDebtById(id);
    await get().refresh();
  },

  recordSetting: async (key, value) => {
    await setAppSetting(key, value);
    await get().refresh();
  },
  resetAllData: async () => {
    await clearAllFinancialData();
    await get().refresh();
  },
}));
