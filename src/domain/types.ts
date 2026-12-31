/**
 * Vault Canonical Financial Domain Model
 *
 * Invariant (must hold after every committed operation):
 *   totalBalancePaise = unallocatedBalancePaise + sum(pool.availableBalancePaise)
 *
 * ALL monetary values are integer paise (1 INR = 100 paise). Never floating-point.
 */

export type Paise = number;
/** Basis points: 10000 bps = 100.00%, 2133 bps = 21.33%. */
export type BasisPoints = number;
export type ISODate = string; // YYYY-MM-DD (local date)
export type TimeHHMM = string; // HH:MM (optional local time)
export type ISODateTime = string; // ISO 8601 UTC timestamp
export type MonthKey = string; // YYYY-MM

export type ThemeMode = 'system' | 'light' | 'dark';

export type SuggestedAllocationMode = 'none' | 'fixed' | 'percentage';

export type RolloverPolicy =
  | 'accumulate'
  | 'maintain_target'
  | 'return_remainder'
  | 'custom';

export interface Pool {
  id: string;
  name: string;
  description: string | null;
  icon: string;
  color: string;
  targetBalancePaise: Paise | null;
  suggestedAllocationMode: SuggestedAllocationMode;
  /** Integer paise when mode='fixed', integer basis points (0..10000) when mode='percentage', else 0. */
  suggestedAllocationValue: number;
  rolloverPolicy: RolloverPolicy;
  categoryIds: string[];
  sortOrder: number;
  isArchived: boolean;
  createdAt: ISODateTime;
  updatedAt: ISODateTime;
}

export type CategoryKind = 'expense' | 'income' | 'refund';

export interface Category {
  id: string;
  name: string;
  kind: CategoryKind;
  icon: string;
  color: string;
  isSystem: boolean;
  sortOrder: number;
}

export type TransactionType =
  | 'opening_balance'
  | 'income'
  | 'expense'
  | 'refund'
  | 'correction';

export interface Transaction {
  id: string;
  type: TransactionType;
  /**
   * Integer paise.
   * Positive for opening_balance, income, expense, refund.
   * Signed non-zero delta for correction (+ adds money, - removes money).
   */
  amountPaise: Paise;
  /**
   * Required for expense & refund.
   * Null for opening_balance & income (they enter unallocated balance first).
   * Nullable for correction (null = adjusts unallocated, poolId = adjusts pool).
   */
  poolId: string | null;
  categoryId: string | null;
  billInstanceId: string | null;
  payee: string | null;
  note: string | null;
  occurredDate: ISODate;
  occurredTime: TimeHHMM | null;
  isOverride: boolean;
  overrideReason: string | null;
  isDeleted: boolean;
  idempotencyKey: string;
  createdAt: ISODateTime;
  updatedAt: ISODateTime;
}

export interface TransactionAudit {
  id: string;
  transactionId: string;
  action: 'created' | 'edited' | 'deleted' | 'restored';
  previousJson: string | null;
  nextJson: string | null;
  createdAt: ISODateTime;
}

export type TransferKind =
  | 'allocation'
  | 'deallocation'
  | 'pool_transfer'
  | 'rollover';

export interface PoolTransfer {
  id: string;
  kind: TransferKind;
  /** NULL represents unallocated money. */
  fromPoolId: string | null;
  /** NULL represents unallocated money. */
  toPoolId: string | null;
  /** Always strictly positive integer paise. */
  amountPaise: Paise;
  note: string | null;
  monthKey: MonthKey;
  /** Unique key used to keep month-end rollover actions strictly idempotent. */
  rolloverActionKey: string | null;
  idempotencyKey: string;
  occurredAt: ISODateTime;
  createdAt: ISODateTime;
}

export type PresetLineMode = 'fixed' | 'percentage';

export interface AllocationPresetItem {
  poolId: string;
  mode: PresetLineMode;
  /** Integer paise when mode='fixed', integer basis points (0..10000) when mode='percentage'. */
  value: number;
}

export interface AllocationPreset {
  id: string;
  name: string;
  description: string | null;
  items: AllocationPresetItem[];
  isDefault: boolean;
  createdAt: ISODateTime;
  updatedAt: ISODateTime;
}

export type BillRecurrence =
  | 'one_time'
  | 'weekly'
  | 'monthly'
  | 'quarterly'
  | 'yearly';

export interface BillDefinition {
  id: string;
  name: string;
  categoryId: string | null;
  defaultPoolId: string | null;
  expectedAmountPaise: Paise;
  recurrence: BillRecurrence;
  /** Day of month (1..31) for monthly/quarterly/yearly rules; optional otherwise. */
  dueDay: number | null;
  startDate: ISODate;
  endDate: ISODate | null;
  payee: string | null;
  note: string | null;
  reminderEnabled: boolean;
  reminderDaysBefore: number;
  isActive: boolean;
  createdAt: ISODateTime;
  updatedAt: ISODateTime;
}

export type BillStoredStatus = 'unpaid' | 'paid' | 'skipped';
export type BillDisplayStatus = 'upcoming' | 'overdue' | 'paid' | 'skipped';

export interface BillInstance {
  id: string;
  billDefinitionId: string;
  dueDate: ISODate;
  expectedAmountPaise: Paise;
  status: BillStoredStatus;
  linkedTransactionId: string | null;
  paidFromPoolId: string | null;
  paidAt: ISODateTime | null;
  createdAt: ISODateTime;
  updatedAt: ISODateTime;
}

export interface BillInstanceView {
  instance: BillInstance;
  definition: BillDefinition;
  displayStatus: BillDisplayStatus;
  daysUntilDue: number;
  linkedTransaction: Transaction | null;
}

export interface MonthReview {
  monthKey: MonthKey;
  status: 'skipped' | 'completed';
  snapshotJson: string;
  completedAt: ISODateTime | null;
  updatedAt: ISODateTime;
}

export interface PoolBalance {
  pool: Pool;
  availableBalancePaise: Paise;
}

export interface LedgerSnapshot {
  totalBalancePaise: Paise;
  unallocatedBalancePaise: Paise;
  totalAllocatedPaise: Paise;
  poolBalances: PoolBalance[];
  invariantHolds: boolean;
}

export interface BillsRecommendationLine {
  instanceId: string;
  billName: string;
  dueDate: ISODate;
  expectedAmountPaise: Paise;
  included: boolean;
  reason: string;
}

export interface BillsRecommendation {
  windowStart: ISODate;
  windowEnd: ISODate;
  billsPoolId: string | null;
  billsPoolBalancePaise: Paise;
  totalDueInWindowPaise: Paise;
  alreadyFundedPaise: Paise;
  recommendedTopUpPaise: Paise;
  includedBills: BillsRecommendationLine[];
  excludedBills: BillsRecommendationLine[];
}

export type RolloverProposedActionKind =
  | 'keep'
  | 'move_excess_to_unallocated'
  | 'return_all_to_unallocated'
  | 'custom_decide';

export interface PoolMonthSummary {
  pool: Pool;
  openingBalancePaise: Paise;
  allocatedInPaise: Paise;
  transfersInPaise: Paise;
  transfersOutPaise: Paise;
  refundsPaise: Paise;
  expensesPaise: Paise;
  correctionsPaise: Paise;
  closingBalancePaise: Paise;
  proposedAction: RolloverProposedActionKind;
  proposedAmountPaise: Paise;
  proposedNote: string;
  actionKey: string;
  isCompleted: boolean;
}

export interface BackupMetadata {
  id: string;
  createdAt: ISODateTime;
  schemaVersion: number;
  recordCount: number;
  checksumSha256: string;
  sizeBytes: number;
  status: 'verified' | 'failed';
  destination: string;
}

export type DebtDirection = 'owed_to_me' | 'i_owe';

export interface Debt {
  id: string;
  personName: string;
  direction: DebtDirection;
  totalAmountPaise: Paise;
  paidAmountPaise: Paise;
  dueDate: ISODate | null;
  note: string | null;
  isSettled: boolean;
  createdAt: ISODateTime;
  updatedAt: ISODateTime;
}

export interface DebtPayment {
  id: string;
  debtId: string;
  amountPaise: Paise;
  paidDate: ISODate;
  note: string | null;
  createdAt: ISODateTime;
}

export interface VaultStateData {
  pools: Pool[];
  categories: Category[];
  transactions: Transaction[];
  audits: TransactionAudit[];
  transfers: PoolTransfer[];
  presets: AllocationPreset[];
  billDefinitions: BillDefinition[];
  billInstances: BillInstance[];
  monthReviews: MonthReview[];
  debts: Debt[];
  debtPayments: DebtPayment[];
  settings: Record<string, string>;
  backups: BackupMetadata[];
}

/** Unified chronological activity item for ledger & pool detail screens. */
export type ActivityItem =
  | {
      kind: 'transaction';
      id: string;
      sortKey: string;
      date: ISODate;
      transaction: Transaction;
    }
  | {
      kind: 'transfer';
      id: string;
      sortKey: string;
      date: ISODate;
      transfer: PoolTransfer;
    };
