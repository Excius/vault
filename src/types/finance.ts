/**
 * Vault 3-Layer Financial Domain Types.
 *
 * Layer A (Actual Position): Accounts, Transactions, Assets/Investments, Debts/Receivables.
 * Layer B (Money Management): Financial Pools, Pool Movements, Allocation & Rollover, Recovery Plans.
 * Layer C (Financial Intelligence): Net Worth, Health Metrics, Recommendations, Withdrawal Proposals.
 *
 * ALL monetary values are integer paise (1 INR = 100 paise). Never floating-point.
 */

export type Paise = number;
export type ISODate = string; // YYYY-MM-DD
export type ISODateTime = string; // ISO 8601
export type MonthKey = string; // YYYY-MM

export type AccountType = 'savings' | 'checking' | 'cash' | 'credit_card' | 'investment' | 'asset';
export type AccountPurpose =
  | 'everyday'
  | 'salary'
  | 'emergency'
  | 'savings'
  | 'investment'
  | 'credit'
  | 'general';

export type TransactionType =
  | 'income'
  | 'expense'
  | 'transfer'
  | 'investment'
  | 'savings'
  | 'refund'
  | 'adjustment'
  | 'lend'
  | 'borrow'
  | 'repayment';

export type Frequency = 'daily' | 'weekly' | 'biweekly' | 'monthly' | 'quarterly' | 'yearly' | 'one_time';
export type CategoryKind = 'income' | 'expense' | 'investment' | 'savings' | 'transfer';
export type BudgetBucketKey = 'investments' | 'emergency' | 'lifestyle' | 'future_purchases' | 'goals' | 'buffer';
export type GoalPriority = 'critical' | 'high' | 'medium' | 'low';
export type ThemeMode = 'system' | 'light' | 'dark';

// ─── Layer A: Actual Position ────────────────────────────────────────────────

export interface Account {
  id: string;
  name: string;
  type: AccountType;
  purpose: AccountPurpose;
  description: string | null;
  openingBalancePaise: Paise;
  currency: string;
  bankName: string | null;
  creditLimitPaise: Paise | null;
  isActive: boolean;
  createdAt: ISODateTime;
  updatedAt: ISODateTime;
}

export interface Category {
  id: string;
  name: string;
  kind: CategoryKind;
  icon: string;
  color: string;
  isEssential: boolean;
  isSystem: boolean;
  sortOrder: number;
}

export interface Subcategory {
  id: string;
  categoryId: string;
  name: string;
}

export interface Transaction {
  id: string;
  type: TransactionType;
  amountPaise: Paise;
  accountId: string;
  toAccountId: string | null;
  categoryId: string | null;
  subcategoryId: string | null;
  goalId: string | null;
  description: string;
  notes: string | null;
  tags: string[];
  occurredAt: ISODateTime;
  isRecurring: boolean;
  recurringRuleId: string | null;
  createdAt: ISODateTime;
  updatedAt: ISODateTime;
}

export type AssetKind = 'mutual_fund' | 'stock' | 'etf' | 'fd' | 'gold' | 'property' | 'other';

export interface Asset {
  id: string;
  name: string;
  kind: AssetKind;
  accountId: string | null;
  contributedPaise: Paise;
  currentValuePaise: Paise;
  lastValuedAt: ISODateTime | null;
  notes: string | null;
  createdAt: ISODateTime;
  updatedAt: ISODateTime;
}

export type DebtDirection = 'i_owe' | 'owed_to_me';

export interface Debt {
  id: string;
  personName: string;
  direction: DebtDirection;
  totalAmountPaise: Paise;
  paidAmountPaise: Paise;
  dueDate: ISODate | null;
  notes: string | null;
  isSettled: boolean;
  createdAt: ISODateTime;
  updatedAt: ISODateTime;
}

export interface DebtRepayment {
  id: string;
  debtId: string;
  amountPaise: Paise;
  accountId: string | null;
  occurredAt: ISODateTime;
  notes: string | null;
}

// ─── Layer B: Money Management (Pools, Income, Obligations, Goals) ───────────

export type PoolKind =
  | 'general'
  | 'spending'
  | 'investment_reserve'
  | 'savings'
  | 'emergency'
  | 'goals'
  | 'custom';

export type PoolBehavior =
  | 'accumulate'
  | 'reset_to_general'
  | 'reset_to_pool'
  | 'flexible';

export type PoolAllocationMode = 'percentage' | 'fixed' | 'manual';

export interface FinancialPool {
  id: string;
  name: string;
  kind: PoolKind;
  description: string | null;
  icon: string;
  color: string;
  behavior: PoolBehavior;
  allocationMode: PoolAllocationMode;
  /** Basis points (0-10000) when percentage, or integer paise when fixed. */
  allocationValue: number;
  withdrawalPriority: number; // Lower withdraws FIRST
  isProtected: boolean; // Requires explicit confirmation before withdrawal
  minBalancePaise: Paise;
  targetBalancePaise: Paise | null;
  rolloverTargetPoolId: string | null;
  isSystem: boolean;
  isActive: boolean;
  createdAt: ISODateTime;
  updatedAt: ISODateTime;
}

export type PoolMovementKind =
  | 'allocation'
  | 'spend'
  | 'withdrawal'
  | 'rollover'
  | 'transfer'
  | 'adjustment'
  | 'recovery';

export interface PoolMovement {
  id: string;
  poolId: string;
  kind: PoolMovementKind;
  /** Signed paise: positive adds to pool, negative removes from pool. */
  amountPaise: Paise;
  month: MonthKey;
  description: string;
  relatedTxId: string | null;
  occurredAt: ISODateTime;
}

export interface RecoveryPlan {
  id: string;
  poolId: string;
  originalWithdrawalPaise: Paise;
  recoveredPaise: Paise;
  suggestedMonthlyPaise: Paise;
  reason: string;
  isResolved: boolean;
  createdAt: ISODateTime;
  updatedAt: ISODateTime;
}

export interface IncomeSource {
  id: string;
  name: string;
  kind: 'salary' | 'stipend' | 'bonus' | 'variable' | 'additional';
  expectedTakeHomePaise: Paise;
  reportedCtcAnnualPaise: Paise | null;
  frequency: Frequency;
  creditDayOfMonth: number;
  effectiveFromMonth: MonthKey;
  effectiveToMonth: MonthKey | null;
  accountId: string | null;
  isActive: boolean;
  notes: string | null;
  createdAt: ISODateTime;
  updatedAt: ISODateTime;
}

export interface RecurringExpense {
  id: string;
  name: string;
  categoryId: string;
  amountPaise: Paise;
  isFixed: boolean;
  frequency: Frequency;
  dueDayOfMonth: number;
  accountId: string | null;
  isEssential: boolean;
  isActive: boolean;
  notes: string | null;
  createdAt: ISODateTime;
  updatedAt: ISODateTime;
}

export interface BudgetPolicyBucket {
  key: BudgetBucketKey;
  label: string;
  basisPoints: number;
  priority: number;
  protected: boolean;
  minimumPaise: Paise;
}

export interface BudgetPolicy {
  id: string;
  name: string;
  effectiveFromMonth: MonthKey;
  buckets: BudgetPolicyBucket[];
  isActive: boolean;
  createdAt: ISODateTime;
}

export interface MonthlyBudget {
  id: string;
  month: MonthKey;
  policyId: string | null;
  plannedIncomePaise: Paise;
  actualIncomePaise: Paise;
  mandatoryReservedPaise: Paise;
  availableToAllocatePaise: Paise;
  isLocked: boolean;
  createdAt: ISODateTime;
  updatedAt: ISODateTime;
}

export interface BudgetAllocation {
  id: string;
  monthlyBudgetId: string;
  bucketKey: BudgetBucketKey;
  label: string;
  basisPoints: number;
  allocatedPaise: Paise;
  minimumProtectedPaise: Paise;
  shortfallPaise: Paise;
}

export interface Goal {
  id: string;
  name: string;
  targetAmountPaise: Paise;
  currentAmountPaise: Paise;
  linkedAccountId: string | null;
  targetDate: ISODate | null;
  priority: GoalPriority;
  monthlyTargetPaise: Paise;
  icon: string;
  color: string;
  isCompleted: boolean;
  createdAt: ISODateTime;
  updatedAt: ISODateTime;
}

export interface QuickAddPreset {
  id: string;
  label: string;
  amountPaise: Paise;
  categoryId: string;
  accountId: string | null;
  type: TransactionType;
  icon: string;
}

export interface BackupMetadata {
  id: string;
  driveFileId: string | null;
  createdAt: ISODateTime;
  schemaVersion: number;
  recordCount: number;
  checksumSha256: string;
  encryptedSizeBytes: number;
  status: 'local_only' | 'uploaded' | 'failed';
}

// ─── Layer C: Financial Intelligence ─────────────────────────────────────────

export interface AccountBalanceSummary {
  account: Account;
  currentBalancePaise: Paise;
  outstandingLiabilityPaise: Paise;
  inflowPaise: Paise;
  outflowPaise: Paise;
}

export interface AdaptiveBudgetInsight {
  label: string;
  bucketKey: BudgetBucketKey | 'mandatory' | 'category';
  budgetPaise: Paise;
  spentPaise: Paise;
  remainingPaise: Paise;
  percentUsed: number;
  daysElapsed: number;
  daysRemaining: number;
  dailyAllowancePaise: Paise;
  dailySpendRatePaise: Paise;
  projectedMonthEndPaise: Paise;
  risk: 'on_track' | 'caution' | 'overspending' | 'exceeded';
  recommendation: string;
}

export interface PoolBalanceView {
  pool: FinancialPool;
  balancePaise: Paise;
}

export interface WithdrawalSlice {
  pool: FinancialPool;
  availablePaise: Paise;
  withdrawPaise: Paise;
  requiresConfirmation: boolean;
  remainingAfterPaise: Paise;
}

export interface WithdrawalProposal {
  requestedPaise: Paise;
  coveredPaise: Paise;
  uncoveredPaise: Paise;
  slices: WithdrawalSlice[];
  requiresProtectedConfirmation: boolean;
}

export interface FinancialInsight {
  id: string;
  severity: 'positive' | 'info' | 'warning';
  title: string;
  detail: string;
  icon: string;
  route?: '/money' | '/goals' | '/debts' | '/assets' | '/expenses' | '/income';
}
