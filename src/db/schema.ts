export const SCHEMA_VERSION = 7;

export const CREATE_TABLES_SQL = `
PRAGMA foreign_keys = ON;
PRAGMA journal_mode = WAL;

CREATE TABLE IF NOT EXISTS schema_migrations (
  version INTEGER PRIMARY KEY,
  applied_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS accounts (
  id TEXT PRIMARY KEY NOT NULL,
  name TEXT NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('savings', 'checking', 'cash', 'credit_card', 'investment', 'asset')),
  purpose TEXT NOT NULL DEFAULT 'general',
  description TEXT,
  opening_balance_paise INTEGER NOT NULL DEFAULT 0,
  currency TEXT NOT NULL DEFAULT 'INR',
  bank_name TEXT,
  credit_limit_paise INTEGER,
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS categories (
  id TEXT PRIMARY KEY NOT NULL,
  name TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('income', 'expense', 'investment', 'savings', 'transfer')),
  icon TEXT NOT NULL,
  color TEXT NOT NULL,
  is_essential INTEGER NOT NULL DEFAULT 0,
  is_system INTEGER NOT NULL DEFAULT 0,
  sort_order INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS subcategories (
  id TEXT PRIMARY KEY NOT NULL,
  category_id TEXT NOT NULL,
  name TEXT NOT NULL,
  FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS goals (
  id TEXT PRIMARY KEY NOT NULL,
  name TEXT NOT NULL,
  target_amount_paise INTEGER NOT NULL CHECK (target_amount_paise > 0),
  current_amount_paise INTEGER NOT NULL DEFAULT 0,
  linked_account_id TEXT,
  target_date TEXT,
  priority TEXT NOT NULL CHECK (priority IN ('critical', 'high', 'medium', 'low')),
  monthly_target_paise INTEGER NOT NULL DEFAULT 0,
  icon TEXT NOT NULL,
  color TEXT NOT NULL,
  is_completed INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (linked_account_id) REFERENCES accounts(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS transactions (
  id TEXT PRIMARY KEY NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('income', 'expense', 'transfer', 'investment', 'savings', 'refund', 'adjustment', 'lend', 'borrow', 'repayment')),
  amount_paise INTEGER NOT NULL,
  account_id TEXT NOT NULL,
  to_account_id TEXT,
  category_id TEXT,
  subcategory_id TEXT,
  goal_id TEXT,
  description TEXT NOT NULL,
  notes TEXT,
  tags_json TEXT NOT NULL DEFAULT '[]',
  occurred_at TEXT NOT NULL,
  is_recurring INTEGER NOT NULL DEFAULT 0,
  recurring_rule_id TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (account_id) REFERENCES accounts(id) ON DELETE RESTRICT,
  FOREIGN KEY (to_account_id) REFERENCES accounts(id) ON DELETE SET NULL,
  FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE SET NULL,
  FOREIGN KEY (subcategory_id) REFERENCES subcategories(id) ON DELETE SET NULL,
  FOREIGN KEY (goal_id) REFERENCES goals(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS financial_pools (
  id TEXT PRIMARY KEY NOT NULL,
  name TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('general', 'spending', 'investment_reserve', 'savings', 'emergency', 'goals', 'custom')),
  description TEXT,
  icon TEXT NOT NULL DEFAULT 'layers-outline',
  color TEXT NOT NULL DEFAULT '#0F766E',
  behavior TEXT NOT NULL CHECK (behavior IN ('accumulate', 'reset_to_general', 'reset_to_pool', 'flexible')) DEFAULT 'accumulate',
  allocation_mode TEXT NOT NULL CHECK (allocation_mode IN ('percentage', 'fixed', 'manual')) DEFAULT 'percentage',
  allocation_value INTEGER NOT NULL DEFAULT 0,
  withdrawal_priority INTEGER NOT NULL DEFAULT 10,
  is_protected INTEGER NOT NULL DEFAULT 0,
  min_balance_paise INTEGER NOT NULL DEFAULT 0,
  target_balance_paise INTEGER,
  rollover_target_pool_id TEXT,
  is_system INTEGER NOT NULL DEFAULT 0,
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS pool_movements (
  id TEXT PRIMARY KEY NOT NULL,
  pool_id TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('allocation', 'spend', 'withdrawal', 'rollover', 'transfer', 'adjustment', 'recovery')),
  amount_paise INTEGER NOT NULL,
  month TEXT NOT NULL,
  description TEXT NOT NULL,
  related_tx_id TEXT,
  occurred_at TEXT NOT NULL,
  FOREIGN KEY (pool_id) REFERENCES financial_pools(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS recovery_plans (
  id TEXT PRIMARY KEY NOT NULL,
  pool_id TEXT NOT NULL,
  original_withdrawal_paise INTEGER NOT NULL CHECK (original_withdrawal_paise > 0),
  recovered_paise INTEGER NOT NULL DEFAULT 0 CHECK (recovered_paise >= 0),
  suggested_monthly_paise INTEGER NOT NULL DEFAULT 0,
  reason TEXT NOT NULL,
  is_resolved INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (pool_id) REFERENCES financial_pools(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS assets (
  id TEXT PRIMARY KEY NOT NULL,
  name TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('mutual_fund', 'stock', 'etf', 'fd', 'gold', 'property', 'other')),
  account_id TEXT,
  contributed_paise INTEGER NOT NULL DEFAULT 0,
  current_value_paise INTEGER NOT NULL DEFAULT 0,
  last_valued_at TEXT,
  notes TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (account_id) REFERENCES accounts(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS income_sources (
  id TEXT PRIMARY KEY NOT NULL,
  name TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('salary', 'stipend', 'bonus', 'variable', 'additional')),
  expected_take_home_paise INTEGER NOT NULL CHECK (expected_take_home_paise >= 0),
  reported_ctc_annual_paise INTEGER,
  frequency TEXT NOT NULL CHECK (frequency IN ('daily', 'weekly', 'biweekly', 'monthly', 'quarterly', 'yearly', 'one_time')),
  credit_day_of_month INTEGER NOT NULL CHECK (credit_day_of_month BETWEEN 1 AND 31),
  effective_from_month TEXT NOT NULL,
  effective_to_month TEXT,
  account_id TEXT,
  is_active INTEGER NOT NULL DEFAULT 1,
  notes TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (account_id) REFERENCES accounts(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS recurring_expenses (
  id TEXT PRIMARY KEY NOT NULL,
  name TEXT NOT NULL,
  category_id TEXT NOT NULL,
  amount_paise INTEGER NOT NULL CHECK (amount_paise >= 0),
  is_fixed INTEGER NOT NULL DEFAULT 1,
  frequency TEXT NOT NULL CHECK (frequency IN ('daily', 'weekly', 'biweekly', 'monthly', 'quarterly', 'yearly', 'one_time')),
  due_day_of_month INTEGER NOT NULL CHECK (due_day_of_month BETWEEN 1 AND 31),
  account_id TEXT,
  is_essential INTEGER NOT NULL DEFAULT 1,
  is_active INTEGER NOT NULL DEFAULT 1,
  notes TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE RESTRICT,
  FOREIGN KEY (account_id) REFERENCES accounts(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS budget_policies (
  id TEXT PRIMARY KEY NOT NULL,
  name TEXT NOT NULL,
  effective_from_month TEXT NOT NULL,
  buckets_json TEXT NOT NULL,
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS monthly_budgets (
  id TEXT PRIMARY KEY NOT NULL,
  month TEXT UNIQUE NOT NULL,
  policy_id TEXT,
  planned_income_paise INTEGER NOT NULL DEFAULT 0,
  actual_income_paise INTEGER NOT NULL DEFAULT 0,
  mandatory_reserved_paise INTEGER NOT NULL DEFAULT 0,
  available_to_allocate_paise INTEGER NOT NULL DEFAULT 0,
  is_locked INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (policy_id) REFERENCES budget_policies(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS budget_allocations (
  id TEXT PRIMARY KEY NOT NULL,
  monthly_budget_id TEXT NOT NULL,
  bucket_key TEXT NOT NULL,
  label TEXT NOT NULL,
  basis_points INTEGER NOT NULL,
  allocated_paise INTEGER NOT NULL,
  minimum_protected_paise INTEGER NOT NULL DEFAULT 0,
  shortfall_paise INTEGER NOT NULL DEFAULT 0,
  FOREIGN KEY (monthly_budget_id) REFERENCES monthly_budgets(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS investments (
  id TEXT PRIMARY KEY NOT NULL,
  name TEXT NOT NULL,
  kind TEXT NOT NULL,
  account_id TEXT,
  contributed_paise INTEGER NOT NULL DEFAULT 0,
  units REAL,
  notes TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (account_id) REFERENCES accounts(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS debts (
  id TEXT PRIMARY KEY NOT NULL,
  person_name TEXT NOT NULL,
  direction TEXT NOT NULL CHECK (direction IN ('i_owe', 'owed_to_me')) DEFAULT 'i_owe',
  total_amount_paise INTEGER NOT NULL CHECK (total_amount_paise > 0),
  paid_amount_paise INTEGER NOT NULL DEFAULT 0 CHECK (paid_amount_paise >= 0),
  due_date TEXT,
  notes TEXT,
  is_settled INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS debt_repayments (
  id TEXT PRIMARY KEY NOT NULL,
  debt_id TEXT NOT NULL,
  amount_paise INTEGER NOT NULL CHECK (amount_paise > 0),
  account_id TEXT,
  occurred_at TEXT NOT NULL,
  notes TEXT,
  FOREIGN KEY (debt_id) REFERENCES debts(id) ON DELETE CASCADE,
  FOREIGN KEY (account_id) REFERENCES accounts(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS quick_add_presets (
  id TEXT PRIMARY KEY NOT NULL,
  label TEXT NOT NULL,
  amount_paise INTEGER NOT NULL,
  category_id TEXT NOT NULL,
  account_id TEXT,
  type TEXT NOT NULL,
  icon TEXT NOT NULL,
  FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE CASCADE,
  FOREIGN KEY (account_id) REFERENCES accounts(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS app_settings (
  key TEXT PRIMARY KEY NOT NULL,
  value TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS backup_metadata (
  id TEXT PRIMARY KEY NOT NULL,
  drive_file_id TEXT,
  created_at TEXT NOT NULL,
  schema_version INTEGER NOT NULL,
  record_count INTEGER NOT NULL,
  checksum_sha256 TEXT NOT NULL,
  encrypted_size_bytes INTEGER NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('local_only', 'uploaded', 'failed'))
);

CREATE INDEX IF NOT EXISTS idx_transactions_occurred_at ON transactions(occurred_at DESC);
CREATE INDEX IF NOT EXISTS idx_transactions_account_id ON transactions(account_id);
CREATE INDEX IF NOT EXISTS idx_transactions_type ON transactions(type);
CREATE INDEX IF NOT EXISTS idx_transactions_category_id ON transactions(category_id);
CREATE INDEX IF NOT EXISTS idx_pool_movements_pool_id ON pool_movements(pool_id);
CREATE INDEX IF NOT EXISTS idx_pool_movements_month ON pool_movements(month);
CREATE INDEX IF NOT EXISTS idx_budget_allocations_budget_id ON budget_allocations(monthly_budget_id);
CREATE INDEX IF NOT EXISTS idx_income_sources_effective ON income_sources(effective_from_month);
CREATE INDEX IF NOT EXISTS idx_debts_settled ON debts(is_settled);
`;

export const DEFAULT_CATEGORIES = [
  // Expense - Essential
  { id: 'cat_rent', name: 'Rent', kind: 'expense', icon: 'home-outline', color: '#6366F1', isEssential: 1, sortOrder: 1 },
  { id: 'cat_groceries', name: 'Groceries', kind: 'expense', icon: 'basket-outline', color: '#10B981', isEssential: 1, sortOrder: 2 },
  { id: 'cat_food', name: 'Food & Dining', kind: 'expense', icon: 'restaurant-outline', color: '#F59E0B', isEssential: 1, sortOrder: 3 },
  { id: 'cat_electricity', name: 'Electricity', kind: 'expense', icon: 'flash-outline', color: '#EAB308', isEssential: 1, sortOrder: 4 },
  { id: 'cat_internet', name: 'Internet', kind: 'expense', icon: 'wifi-outline', color: '#3B82F6', isEssential: 1, sortOrder: 5 },
  { id: 'cat_mobile', name: 'Mobile Recharge', kind: 'expense', icon: 'phone-portrait-outline', color: '#06B6D4', isEssential: 1, sortOrder: 6 },
  { id: 'cat_transport', name: 'Transportation', kind: 'expense', icon: 'train-outline', color: '#0EA5E9', isEssential: 1, sortOrder: 7 },
  { id: 'cat_insurance', name: 'Insurance', kind: 'expense', icon: 'shield-checkmark-outline', color: '#14B8A6', isEssential: 1, sortOrder: 8 },
  { id: 'cat_family', name: 'Family', kind: 'expense', icon: 'people-outline', color: '#8B5CF6', isEssential: 1, sortOrder: 9 },
  { id: 'cat_emi', name: 'Loan EMI', kind: 'expense', icon: 'card-outline', color: '#EF4444', isEssential: 1, sortOrder: 10 },
  // Expense - Lifestyle / Optional
  { id: 'cat_lifestyle', name: 'Lifestyle', kind: 'expense', icon: 'cafe-outline', color: '#EC4899', isEssential: 0, sortOrder: 11 },
  { id: 'cat_subscriptions', name: 'Subscriptions', kind: 'expense', icon: 'repeat-outline', color: '#A855F7', isEssential: 0, sortOrder: 12 },
  { id: 'cat_shopping', name: 'Shopping', kind: 'expense', icon: 'bag-handle-outline', color: '#F97316', isEssential: 0, sortOrder: 13 },
  { id: 'cat_future_purchase', name: 'Future Purchase', kind: 'expense', icon: 'bag-check-outline', color: '#8B5CF6', isEssential: 0, sortOrder: 14 },
  { id: 'cat_health', name: 'Health', kind: 'expense', icon: 'medkit-outline', color: '#EF4444', isEssential: 1, sortOrder: 15 },
  { id: 'cat_other_expense', name: 'Other Expense', kind: 'expense', icon: 'ellipsis-horizontal-circle-outline', color: '#6B7280', isEssential: 0, sortOrder: 16 },
  // Income
  { id: 'cat_salary', name: 'Salary', kind: 'income', icon: 'cash-outline', color: '#059669', isEssential: 0, sortOrder: 20 },
  { id: 'cat_stipend', name: 'Stipend', kind: 'income', icon: 'school-outline', color: '#0D9488', isEssential: 0, sortOrder: 21 },
  { id: 'cat_bonus', name: 'Bonus', kind: 'income', icon: 'sparkles-outline', color: '#10B981', isEssential: 0, sortOrder: 22 },
  { id: 'cat_cashback', name: 'Cashback', kind: 'income', icon: 'gift-outline', color: '#14B8A6', isEssential: 0, sortOrder: 23 },
  { id: 'cat_other_income', name: 'Other Income', kind: 'income', icon: 'add-circle-outline', color: '#22C55E', isEssential: 0, sortOrder: 24 },
  // Investment & Savings
  { id: 'cat_investment', name: 'Investment', kind: 'investment', icon: 'trending-up-outline', color: '#2563EB', isEssential: 0, sortOrder: 30 },
  { id: 'cat_emergency', name: 'Emergency Fund', kind: 'savings', icon: 'shield-outline', color: '#0F766E', isEssential: 0, sortOrder: 31 },
  // Transfer
  { id: 'cat_transfer', name: 'Transfer', kind: 'transfer', icon: 'swap-horizontal-outline', color: '#64748B', isEssential: 0, sortOrder: 40 },
] as const;

export const DEFAULT_FINANCIAL_POOLS = [
  {
    id: 'pool_general',
    name: 'General Available',
    kind: 'general',
    description: 'Flexible unassigned money ready for any purpose.',
    icon: 'wallet-outline',
    color: '#64748B',
    behavior: 'accumulate',
    allocationMode: 'manual',
    allocationValue: 0,
    withdrawalPriority: 2,
    isProtected: 0,
    minBalancePaise: 0,
    targetBalancePaise: null,
    rolloverTargetPoolId: null,
  },
  {
    id: 'pool_spending',
    name: 'Monthly Spending',
    kind: 'spending',
    description: 'Everyday spending allowance (food, transport, shopping, fun).',
    icon: 'cart-outline',
    color: '#F59E0B',
    behavior: 'reset_to_general',
    allocationMode: 'percentage',
    allocationValue: 2500, // 25%
    withdrawalPriority: 1,
    isProtected: 0,
    minBalancePaise: 0,
    targetBalancePaise: null,
    rolloverTargetPoolId: 'pool_general',
  },
  {
    id: 'pool_goals',
    name: 'Future Goals',
    kind: 'goals',
    description: 'Flexible reserve for laptop, trips, upgrades, and planned buys.',
    icon: 'flag-outline',
    color: '#8B5CF6',
    behavior: 'flexible',
    allocationMode: 'percentage',
    allocationValue: 1000, // 10%
    withdrawalPriority: 3,
    isProtected: 0,
    minBalancePaise: 0,
    targetBalancePaise: null,
    rolloverTargetPoolId: null,
  },
  {
    id: 'pool_invest_reserve',
    name: 'Investment Reserve',
    kind: 'investment_reserve',
    description: 'Uninvested money waiting to be deployed into real investments.',
    icon: 'trending-up-outline',
    color: '#2563EB',
    behavior: 'accumulate',
    allocationMode: 'percentage',
    allocationValue: 2500, // 25%
    withdrawalPriority: 4,
    isProtected: 0,
    minBalancePaise: 0,
    targetBalancePaise: null,
    rolloverTargetPoolId: null,
  },
  {
    id: 'pool_savings',
    name: 'Long-Term Savings',
    kind: 'savings',
    description: 'Protected money accumulating steadily for future stability.',
    icon: 'lock-closed-outline',
    color: '#0D9488',
    behavior: 'accumulate',
    allocationMode: 'percentage',
    allocationValue: 2000, // 20%
    withdrawalPriority: 5,
    isProtected: 1,
    minBalancePaise: 0,
    targetBalancePaise: null,
    rolloverTargetPoolId: null,
  },
  {
    id: 'pool_emergency',
    name: 'Emergency Fund',
    kind: 'emergency',
    description: 'Last-resort safety net covering essential living expenses.',
    icon: 'shield-checkmark-outline',
    color: '#05966E',
    behavior: 'accumulate',
    allocationMode: 'percentage',
    allocationValue: 2000, // 20%
    withdrawalPriority: 6,
    isProtected: 1,
    minBalancePaise: 0,
    targetBalancePaise: 18000000, // ₹1.8L suggested default target (editable)
    rolloverTargetPoolId: null,
  },
  {
    id: 'pool_bills',
    name: 'Bills Reserve',
    kind: 'custom',
    description: 'Essential recurring bills reserved from income before splitting into other pools.',
    icon: 'repeat-outline',
    color: '#D97706',
    behavior: 'accumulate',
    allocationMode: 'manual',
    allocationValue: 0,
    withdrawalPriority: 7,
    isProtected: 1,
    minBalancePaise: 0,
    targetBalancePaise: null,
    rolloverTargetPoolId: null,
  },
] as const;

export const DEFAULT_POLICY_BUCKETS = [
  { key: 'emergency', label: 'Emergency Savings', basisPoints: 3333, priority: 1, protected: true, minimumPaise: 500000 },
  { key: 'investments', label: 'Investments', basisPoints: 3333, priority: 2, protected: true, minimumPaise: 500000 },
  { key: 'lifestyle', label: 'Lifestyle', basisPoints: 2222, priority: 3, protected: false, minimumPaise: 0 },
  { key: 'future_purchases', label: 'Future Purchases', basisPoints: 1112, priority: 4, protected: false, minimumPaise: 0 },
] as const;

export const DEFAULT_QUICK_PRESETS = [
  { id: 'preset_lunch', label: 'Lunch', amountPaise: 15000, categoryId: 'cat_food', type: 'expense', icon: 'restaurant-outline' },
  { id: 'preset_metro', label: 'Metro', amountPaise: 5000, categoryId: 'cat_transport', type: 'expense', icon: 'train-outline' },
  { id: 'preset_coffee', label: 'Coffee', amountPaise: 10000, categoryId: 'cat_lifestyle', type: 'expense', icon: 'cafe-outline' },
] as const;
