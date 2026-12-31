import { z } from 'zod';
import { BASIS_POINTS_FULL } from './constants';

export const isoDateSchema = z
  .string()
  .regex(/^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/, 'Enter a valid date (YYYY-MM-DD)');

export const timeSchema = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Enter a valid time (HH:MM)');

export const monthKeySchema = z
  .string()
  .regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Enter a valid month (YYYY-MM)');

export const paisePositiveSchema = z
  .number()
  .int('Amount must be integer paise')
  .positive('Amount must be greater than zero')
  .finite();

export const paiseNonNegativeSchema = z
  .number()
  .int('Amount must be integer paise')
  .nonnegative('Amount cannot be negative')
  .finite();

export const paiseSignedNonZeroSchema = z
  .number()
  .int('Amount must be integer paise')
  .finite()
  .refine((v) => v !== 0, 'Amount must be non-zero');

export const poolInputSchema = z.object({
  id: z.string().min(1).optional(),
  name: z.string().trim().min(1, 'Pool name is required').max(40, 'Pool name is too long'),
  description: z.string().trim().max(160).nullable().optional(),
  icon: z.string().trim().min(1).max(60),
  color: z.string().regex(/^#[0-9A-Fa-f]{6}$/, 'Pick a valid color'),
  targetBalancePaise: paisePositiveSchema.nullable().optional(),
  suggestedAllocationMode: z.enum(['none', 'fixed', 'percentage']).default('none'),
  suggestedAllocationValue: z.number().int().nonnegative().default(0),
  rolloverPolicy: z.enum(['accumulate', 'maintain_target', 'return_remainder', 'custom']).default('accumulate'),
  categoryIds: z.array(z.string().min(1)).default([]),
}).superRefine((val, ctx) => {
  if (val.suggestedAllocationMode === 'percentage' && val.suggestedAllocationValue > BASIS_POINTS_FULL) {
    ctx.addIssue({
      code: 'custom',
      path: ['suggestedAllocationValue'],
      message: 'Suggested percentage cannot exceed 100%',
    });
  }
  if (val.rolloverPolicy === 'maintain_target' && (!val.targetBalancePaise || val.targetBalancePaise <= 0)) {
    ctx.addIssue({
      code: 'custom',
      path: ['targetBalancePaise'],
      message: 'Set a target balance to use Maintain target rollover',
    });
  }
});

export const categoryInputSchema = z.object({
  id: z.string().min(1).optional(),
  name: z.string().trim().min(1, 'Category name is required').max(40),
  kind: z.enum(['expense', 'income', 'refund']),
  icon: z.string().trim().min(1).max(60),
  color: z.string().regex(/^#[0-9A-Fa-f]{6}$/),
});

export const transactionInputSchema = z.object({
  type: z.enum(['opening_balance', 'income', 'expense', 'refund', 'correction']),
  amountPaise: z.number().int().finite(),
  poolId: z.string().min(1).nullable().optional(),
  categoryId: z.string().min(1).nullable().optional(),
  billInstanceId: z.string().min(1).nullable().optional(),
  payee: z.string().trim().max(80).nullable().optional(),
  note: z.string().trim().max(240).nullable().optional(),
  occurredDate: isoDateSchema,
  occurredTime: timeSchema.nullable().optional(),
  allowOverride: z.boolean().default(false),
  overrideReason: z.string().trim().max(160).nullable().optional(),
  idempotencyKey: z.string().min(1).optional(),
}).superRefine((val, ctx) => {
  if (val.type === 'correction') {
    if (val.amountPaise === 0) {
      ctx.addIssue({ code: 'custom', path: ['amountPaise'], message: 'Correction amount cannot be zero' });
    }
  } else if (val.amountPaise <= 0) {
    ctx.addIssue({ code: 'custom', path: ['amountPaise'], message: 'Amount must be greater than zero' });
  }

  if ((val.type === 'expense' || val.type === 'refund') && !val.poolId) {
    ctx.addIssue({
      code: 'custom',
      path: ['poolId'],
      message: val.type === 'expense' ? 'Choose a pool to spend from' : 'Choose a destination pool',
    });
  }
});

export const allocationLineSchema = z.object({
  poolId: z.string().min(1),
  mode: z.enum(['fixed', 'percentage']),
  value: z.number().int().nonnegative(),
});

export const allocationCommitSchema = z.object({
  baseAmountPaise: paisePositiveSchema,
  lines: z.array(allocationLineSchema).min(1, 'Add at least one pool allocation'),
  note: z.string().trim().max(200).nullable().optional(),
  monthKey: monthKeySchema,
  idempotencyKey: z.string().min(1).optional(),
});

export const transferInputSchema = z.object({
  fromPoolId: z.string().min(1).nullable(),
  toPoolId: z.string().min(1).nullable(),
  amountPaise: paisePositiveSchema,
  note: z.string().trim().max(200).nullable().optional(),
  monthKey: monthKeySchema,
  idempotencyKey: z.string().min(1).optional(),
}).superRefine((val, ctx) => {
  if (val.fromPoolId === val.toPoolId) {
    ctx.addIssue({
      code: 'custom',
      path: ['toPoolId'],
      message: 'Source and destination must be different',
    });
  }
});

export const presetInputSchema = z.object({
  id: z.string().min(1).optional(),
  name: z.string().trim().min(1, 'Preset name is required').max(40),
  description: z.string().trim().max(160).nullable().optional(),
  items: z.array(allocationLineSchema).min(1, 'Add at least one rule to the preset'),
  isDefault: z.boolean().default(false),
});

export const billDefinitionInputSchema = z.object({
  id: z.string().min(1).optional(),
  name: z.string().trim().min(1, 'Bill name is required').max(60),
  categoryId: z.string().min(1).nullable().optional(),
  defaultPoolId: z.string().min(1).nullable().optional(),
  expectedAmountPaise: paisePositiveSchema,
  recurrence: z.enum(['one_time', 'weekly', 'monthly', 'quarterly', 'yearly']),
  dueDay: z.number().int().min(1).max(31).nullable().optional(),
  startDate: isoDateSchema,
  endDate: isoDateSchema.nullable().optional(),
  payee: z.string().trim().max(80).nullable().optional(),
  note: z.string().trim().max(240).nullable().optional(),
  reminderEnabled: z.boolean().default(true),
  reminderDaysBefore: z.number().int().min(0).max(30).default(2),
  isActive: z.boolean().default(true),
});

export const backupEnvelopeSchema = z.object({
  format: z.literal('vault-backup-v2'),
  schemaVersion: z.number().int().positive(),
  createdAt: z.string().min(10),
  recordCount: z.number().int().nonnegative(),
  checksumSha256: z.string().min(16),
  encrypted: z.boolean(),
  saltHex: z.string().nullable().optional(),
  payload: z.string().min(1),
});

export const debtInputSchema = z.object({
  id: z.string().min(1).optional(),
  personName: z.string().trim().min(1, 'Person name is required').max(60),
  direction: z.enum(['owed_to_me', 'i_owe']),
  totalAmountPaise: paisePositiveSchema,
  dueDate: isoDateSchema.nullable().optional(),
  note: z.string().trim().max(240).nullable().optional(),
});

export const debtPaymentInputSchema = z.object({
  debtId: z.string().min(1),
  amountPaise: paisePositiveSchema,
  paidDate: isoDateSchema,
  note: z.string().trim().max(200).nullable().optional(),
});

export const backupPayloadSchema = z.object({
  pools: z.array(z.any()),
  categories: z.array(z.any()),
  transactions: z.array(z.any()),
  audits: z.array(z.any()),
  transfers: z.array(z.any()),
  presets: z.array(z.any()),
  billDefinitions: z.array(z.any()),
  billInstances: z.array(z.any()),
  monthReviews: z.array(z.any()),
  debts: z.array(z.any()).optional().default([]),
  debtPayments: z.array(z.any()).optional().default([]),
  settings: z.record(z.string(), z.string()),
});
