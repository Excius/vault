import { z } from 'zod';

export const monthKeySchema = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Use YYYY-MM format');

export const accountSchema = z.object({
  name: z.string().trim().min(1, 'Account name is required').max(60),
  type: z.enum(['savings', 'checking', 'cash', 'credit_card', 'investment']),
  openingBalancePaise: z.number().int().finite(),
  bankName: z.string().trim().max(60).nullable().optional(),
  creditLimitPaise: z.number().int().nonnegative().nullable().optional(),
  isActive: z.boolean().default(true),
});

export const transactionSchema = z.object({
  type: z.enum(['income', 'expense', 'transfer', 'investment', 'savings', 'refund', 'adjustment']),
  amountPaise: z.number().int().refine((v) => v !== 0, 'Amount must be non-zero'),
  accountId: z.string().min(1, 'Select an account'),
  toAccountId: z.string().nullable().optional(),
  categoryId: z.string().nullable().optional(),
  goalId: z.string().nullable().optional(),
  description: z.string().trim().min(1, 'Description is required').max(120),
  notes: z.string().trim().max(500).nullable().optional(),
  tags: z.array(z.string().trim().min(1).max(24)).default([]),
  occurredAt: z.string().min(10),
});

export const incomeSourceSchema = z.object({
  name: z.string().trim().min(1, 'Name is required').max(60),
  kind: z.enum(['salary', 'stipend', 'bonus', 'variable', 'additional']),
  expectedTakeHomePaise: z.number().int().nonnegative(),
  reportedCtcAnnualPaise: z.number().int().nonnegative().nullable().optional(),
  frequency: z.enum(['daily', 'weekly', 'biweekly', 'monthly', 'quarterly', 'yearly', 'one_time']),
  creditDayOfMonth: z.number().int().min(1).max(31),
  effectiveFromMonth: monthKeySchema,
  effectiveToMonth: monthKeySchema.nullable().optional(),
  accountId: z.string().nullable().optional(),
  notes: z.string().trim().max(300).nullable().optional(),
});

export const recurringExpenseSchema = z.object({
  name: z.string().trim().min(1, 'Name is required').max(60),
  categoryId: z.string().min(1, 'Select a category'),
  amountPaise: z.number().int().nonnegative(),
  isFixed: z.boolean().default(true),
  frequency: z.enum(['daily', 'weekly', 'biweekly', 'monthly', 'quarterly', 'yearly', 'one_time']),
  dueDayOfMonth: z.number().int().min(1).max(31),
  accountId: z.string().nullable().optional(),
  isEssential: z.boolean().default(true),
  notes: z.string().trim().max(300).nullable().optional(),
});

export const goalSchema = z.object({
  name: z.string().trim().min(1, 'Goal name is required').max(60),
  targetAmountPaise: z.number().int().positive('Target must be greater than zero'),
  currentAmountPaise: z.number().int().nonnegative().default(0),
  targetDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  priority: z.enum(['critical', 'high', 'medium', 'low']).default('medium'),
  monthlyTargetPaise: z.number().int().nonnegative().default(0),
  icon: z.string().default('flag-outline'),
  color: z.string().default('#0F766E'),
});
