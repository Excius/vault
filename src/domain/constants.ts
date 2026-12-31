import { RolloverPolicy } from './types';

export const CURRENCY_SYMBOL = '₹';
export const PAISE_PER_RUPEE = 100;
export const BASIS_POINTS_FULL = 10000;

/** Curated accessible palette for pools & categories. */
export const POOL_COLORS = [
  { id: 'teal', label: 'Teal', hex: '#0D9488' },
  { id: 'amber', label: 'Amber', hex: '#D97706' },
  { id: 'indigo', label: 'Indigo', hex: '#4F46E5' },
  { id: 'emerald', label: 'Emerald', hex: '#059669' },
  { id: 'coral', label: 'Coral', hex: '#E11D48' },
  { id: 'sky', label: 'Sky', hex: '#0284C7' },
  { id: 'plum', label: 'Plum', hex: '#7C3AED' },
  { id: 'slate', label: 'Slate', hex: '#475569' },
] as const;

/** Curated Ionicons set for pool customization. */
export const POOL_ICONS = [
  'shield-checkmark-outline',
  'receipt-outline',
  'cafe-outline',
  'wallet-outline',
  'home-outline',
  'barbell-outline',
  'airplane-outline',
  'laptop-outline',
  'medical-outline',
  'book-outline',
  'car-outline',
  'gift-outline',
  'restaurant-outline',
  'bag-handle-outline',
  'leaf-outline',
  'sparkles-outline',
] as const;

export const ROLLOVER_POLICY_META: Record<
  RolloverPolicy,
  { label: string; shortLabel: string; description: string; icon: string }
> = {
  accumulate: {
    label: 'Accumulate everything',
    shortLabel: 'Accumulate',
    description: 'Keep the entire remaining balance in this pool across months.',
    icon: 'layers-outline',
  },
  maintain_target: {
    label: 'Maintain target',
    shortLabel: 'Maintain target',
    description: 'Keep up to the target balance and offer to move excess to unallocated.',
    icon: 'locate-outline',
  },
  return_remainder: {
    label: 'Return remainder',
    shortLabel: 'Return excess',
    description: 'Offer to move the remaining balance back to unallocated at month-end.',
    icon: 'return-up-back-outline',
  },
  custom: {
    label: 'Ask during review',
    shortLabel: 'Ask monthly',
    description: 'Decide whether to keep, return, or transfer during month-end review.',
    icon: 'help-circle-outline',
  },
};

export interface SeedCategory {
  id: string;
  name: string;
  kind: 'expense' | 'income' | 'refund';
  icon: string;
  color: string;
  sortOrder: number;
}

export const STARTER_CATEGORIES: SeedCategory[] = [
  // Expense categories
  { id: 'cat_food', name: 'Food & Dining', kind: 'expense', icon: 'restaurant-outline', color: '#D97706', sortOrder: 1 },
  { id: 'cat_groceries', name: 'Groceries', kind: 'expense', icon: 'basket-outline', color: '#059669', sortOrder: 2 },
  { id: 'cat_rent', name: 'Rent & Housing', kind: 'expense', icon: 'home-outline', color: '#4F46E5', sortOrder: 3 },
  { id: 'cat_utilities', name: 'Utilities', kind: 'expense', icon: 'flash-outline', color: '#0284C7', sortOrder: 4 },
  { id: 'cat_internet', name: 'Internet & Phone', kind: 'expense', icon: 'wifi-outline', color: '#0D9488', sortOrder: 5 },
  { id: 'cat_transport', name: 'Transport', kind: 'expense', icon: 'train-outline', color: '#0284C7', sortOrder: 6 },
  { id: 'cat_subscriptions', name: 'Subscriptions', kind: 'expense', icon: 'repeat-outline', color: '#7C3AED', sortOrder: 7 },
  { id: 'cat_shopping', name: 'Shopping', kind: 'expense', icon: 'bag-handle-outline', color: '#E11D48', sortOrder: 8 },
  { id: 'cat_fitness', name: 'Fitness & Health', kind: 'expense', icon: 'barbell-outline', color: '#059669', sortOrder: 9 },
  { id: 'cat_lifestyle', name: 'Fun & Outings', kind: 'expense', icon: 'cafe-outline', color: '#E11D48', sortOrder: 10 },
  { id: 'cat_travel', name: 'Travel', kind: 'expense', icon: 'airplane-outline', color: '#4F46E5', sortOrder: 11 },
  { id: 'cat_other_expense', name: 'Other Expense', kind: 'expense', icon: 'ellipsis-horizontal-circle-outline', color: '#475569', sortOrder: 99 },
  // Income categories
  { id: 'cat_salary', name: 'Salary', kind: 'income', icon: 'cash-outline', color: '#059669', sortOrder: 1 },
  { id: 'cat_stipend', name: 'Stipend', kind: 'income', icon: 'school-outline', color: '#0D9488', sortOrder: 2 },
  { id: 'cat_freelance', name: 'Freelance', kind: 'income', icon: 'laptop-outline', color: '#4F46E5', sortOrder: 3 },
  { id: 'cat_reimbursement', name: 'Reimbursement', kind: 'income', icon: 'refresh-circle-outline', color: '#0284C7', sortOrder: 4 },
  { id: 'cat_gift', name: 'Gift', kind: 'income', icon: 'gift-outline', color: '#7C3AED', sortOrder: 5 },
  { id: 'cat_other_income', name: 'Other Income', kind: 'income', icon: 'add-circle-outline', color: '#475569', sortOrder: 99 },
  // Refund categories
  { id: 'cat_refund', name: 'Refund', kind: 'refund', icon: 'arrow-undo-outline', color: '#0D9488', sortOrder: 1 },
];

export interface SeedPool {
  id: string;
  name: string;
  description: string;
  icon: string;
  color: string;
  targetBalancePaise: number | null;
  suggestedAllocationMode: 'none' | 'fixed' | 'percentage';
  suggestedAllocationValue: number;
  rolloverPolicy: RolloverPolicy;
  categoryIds: string[];
  sortOrder: number;
}

/**
 * Editable starter pools using the exact same domain model as user-created pools.
 * Never hard-coded as special cases in financial rules.
 */
export const STARTER_POOLS: SeedPool[] = [
  {
    id: 'pool_savings',
    name: 'Savings',
    description: 'Long-term cushion and future goals accumulating steadily.',
    icon: 'shield-checkmark-outline',
    color: '#0D9488',
    targetBalancePaise: null,
    suggestedAllocationMode: 'percentage',
    suggestedAllocationValue: 4000, // 40% suggestion only
    rolloverPolicy: 'accumulate',
    categoryIds: [],
    sortOrder: 0,
  },
  {
    id: 'pool_bills',
    name: 'Bills',
    description: 'Rent, utilities, phone, internet, and recurring obligations.',
    icon: 'receipt-outline',
    color: '#D97706',
    targetBalancePaise: null,
    suggestedAllocationMode: 'none',
    suggestedAllocationValue: 0,
    rolloverPolicy: 'accumulate',
    categoryIds: ['cat_rent', 'cat_utilities', 'cat_internet', 'cat_subscriptions'],
    sortOrder: 1,
  },
  {
    id: 'pool_lifestyle',
    name: 'Lifestyle',
    description: 'Food, outings, transport, shopping, and everyday spending.',
    icon: 'cafe-outline',
    color: '#4F46E5',
    targetBalancePaise: null,
    suggestedAllocationMode: 'percentage',
    suggestedAllocationValue: 2500, // 25% suggestion only
    rolloverPolicy: 'return_remainder',
    categoryIds: ['cat_food', 'cat_groceries', 'cat_transport', 'cat_shopping', 'cat_lifestyle'],
    sortOrder: 2,
  },
];

export const SETTING_KEYS = {
  THEME_MODE: 'theme_mode',
  HIDE_SENSITIVE_NOTIFICATIONS: 'hide_sensitive_notifications',
  BILL_REMINDERS_ENABLED: 'bill_reminders_enabled',
  BACKUP_REMINDER_ENABLED: 'backup_reminder_enabled',
  PIN_LOCK_ENABLED: 'pin_lock_enabled',
  BIOMETRICS_ENABLED: 'biometrics_enabled',
  AUTO_LOCK_SECONDS: 'auto_lock_seconds',
  DEFAULT_BILLS_POOL_ID: 'default_bills_pool_id',
  ONBOARDING_DISMISSED: 'onboarding_dismissed',
  LAST_BACKUP_AT: 'last_backup_at',
  PRIVACY_HIDDEN: 'privacy_hidden',
} as const;
