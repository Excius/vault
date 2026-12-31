import { computePercentagePaise } from './money';
import {
  AllocationPreset,
  AllocationPresetItem,
  BillDefinition,
  BillInstance,
  BillsRecommendation,
  BillsRecommendationLine,
  ISODate,
  Paise,
  Pool,
  PoolBalance,
} from './types';

export interface AllocationLineInput {
  poolId: string;
  mode: 'fixed' | 'percentage';
  /** Integer paise when mode='fixed', integer basis points (0..10000) when mode='percentage'. */
  value: number;
}

export interface AllocationLineResult {
  poolId: string;
  mode: 'fixed' | 'percentage';
  value: number;
  computedPaise: Paise;
  /** Non-zero when a percentage produces a fractional paise remainder (left unallocated). */
  fractionalRemainderNote: boolean;
}

export interface AllocationPreview {
  baseAmountPaise: Paise;
  availableUnallocatedPaise: Paise;
  lines: AllocationLineResult[];
  totalAssignedPaise: Paise;
  remainingFromBasePaise: Paise;
  remainingUnallocatedPaise: Paise;
  roundingRemainderKeptUnallocatedPaise: Paise;
  totalPercentageBps: number;
  exceedsBase: boolean;
  exceedsUnallocated: boolean;
  isValid: boolean;
  errors: string[];
}

/**
 * Evaluates a mixed fixed-amount and percentage allocation preview.
 *
 * Rules:
 * - Percentages apply against `baseAmountPaise` using floor(base * bps / 10000).
 * - Any fractional paise remainder stays in unallocated balance (never silently invented or shifted).
 * - Never allows assigning more than `availableUnallocatedPaise`.
 * - User is always allowed to finish with some money left unallocated.
 */
export function evaluateAllocation(
  baseAmountPaise: Paise,
  availableUnallocatedPaise: Paise,
  inputs: AllocationLineInput[]
): AllocationPreview {
  const safeBase = Math.max(0, Math.trunc(baseAmountPaise));
  const safeAvail = Math.max(0, Math.trunc(availableUnallocatedPaise));

  let totalAssignedPaise = 0;
  let totalPercentageBps = 0;
  let exactPctTotalScaled = BigInt(0);
  let flooredPctTotal = 0;
  const seenPools = new Set<string>();
  const errors: string[] = [];

  const lines: AllocationLineResult[] = inputs.map((line) => {
    if (seenPools.has(line.poolId)) {
      errors.push('A pool can only appear once in an allocation.');
    }
    seenPools.add(line.poolId);

    const val = Math.max(0, Math.trunc(line.value));
    let computedPaise = 0;
    let fractionalRemainderNote = false;

    if (line.mode === 'fixed') {
      computedPaise = val;
    } else {
      totalPercentageBps += val;
      const exactScaled = BigInt(safeBase) * BigInt(val);
      exactPctTotalScaled += exactScaled;
      computedPaise = computePercentagePaise(safeBase, val);
      flooredPctTotal += computedPaise;
      fractionalRemainderNote = exactScaled % BigInt(10000) !== BigInt(0);
    }

    totalAssignedPaise += computedPaise;
    return {
      poolId: line.poolId,
      mode: line.mode,
      value: val,
      computedPaise,
      fractionalRemainderNote,
    };
  });

  // Total paise lost to flooring across percentage lines (stays unallocated)
  const expectedPctFloorSum = Number(exactPctTotalScaled / BigInt(10000));
  const roundingRemainderKeptUnallocatedPaise = Math.max(0, expectedPctFloorSum - flooredPctTotal);

  const exceedsBase = totalAssignedPaise > safeBase;
  const exceedsUnallocated = totalAssignedPaise > safeAvail;
  if (totalPercentageBps > 10000) {
    errors.push('Combined percentages exceed 100%.');
  }
  if (exceedsBase) {
    errors.push('Allocated total exceeds the selected income / base amount.');
  }
  if (exceedsUnallocated) {
    errors.push('Allocated total exceeds your current unallocated balance.');
  }

  return {
    baseAmountPaise: safeBase,
    availableUnallocatedPaise: safeAvail,
    lines,
    totalAssignedPaise,
    remainingFromBasePaise: safeBase - totalAssignedPaise,
    remainingUnallocatedPaise: safeAvail - totalAssignedPaise,
    roundingRemainderKeptUnallocatedPaise,
    totalPercentageBps,
    exceedsBase,
    exceedsUnallocated,
    isValid: errors.length === 0,
    errors,
  };
}

/**
 * Converts a saved preset's items into editable allocation lines, skipping archived pools.
 */
export function applyPresetToLines(
  preset: AllocationPreset,
  activePools: Pool[]
): AllocationLineInput[] {
  const activeIds = new Set(activePools.filter((p) => !p.isArchived).map((p) => p.id));
  return preset.items
    .filter((item: AllocationPresetItem) => activeIds.has(item.poolId))
    .map((item) => ({
      poolId: item.poolId,
      mode: item.mode,
      value: item.value,
    }));
}

/**
 * Builds editable starter lines from each pool's optional suggested allocation rule.
 */
export function buildSuggestedLinesFromPools(activePools: Pool[]): AllocationLineInput[] {
  return activePools
    .filter((p) => !p.isArchived && p.suggestedAllocationMode !== 'none' && p.suggestedAllocationValue > 0)
    .map((p) => ({
      poolId: p.id,
      mode: p.suggestedAllocationMode === 'fixed' ? 'fixed' : 'percentage',
      value: p.suggestedAllocationValue,
    }));
}

/**
 * Computes a transparent, editable Bills pool allocation recommendation for
 * unpaid bill instances falling inside `[windowStart, windowEnd]` (plus overdue).
 */
export function computeBillsRecommendation(params: {
  definitions: BillDefinition[];
  instances: BillInstance[];
  poolBalances: PoolBalance[];
  billsPoolId: string | null;
  windowStart: ISODate;
  windowEnd: ISODate;
  includeOverdue?: boolean;
}): BillsRecommendation {
  const {
    definitions,
    instances,
    poolBalances,
    billsPoolId,
    windowStart,
    windowEnd,
    includeOverdue = true,
  } = params;

  const defMap = new Map(definitions.map((d) => [d.id, d]));
  const billsPoolBalancePaise = billsPoolId
    ? Math.max(0, poolBalances.find((pb) => pb.pool.id === billsPoolId)?.availableBalancePaise ?? 0)
    : 0;

  const includedBills: BillsRecommendationLine[] = [];
  const excludedBills: BillsRecommendationLine[] = [];

  const sorted = [...instances].sort((a, b) => a.dueDate.localeCompare(b.dueDate));

  for (const inst of sorted) {
    const def = defMap.get(inst.billDefinitionId);
    if (!def || !def.isActive) continue;

    // Exclude bills explicitly assigned to a different default pool when a Bills pool is known
    const targetsOtherPool =
      billsPoolId !== null &&
      def.defaultPoolId !== null &&
      def.defaultPoolId !== billsPoolId;

    if (inst.status === 'paid') {
      if (inst.dueDate >= windowStart && inst.dueDate <= windowEnd) {
        excludedBills.push({
          instanceId: inst.id,
          billName: def.name,
          dueDate: inst.dueDate,
          expectedAmountPaise: inst.expectedAmountPaise,
          included: false,
          reason: 'Already paid',
        });
      }
      continue;
    }

    if (inst.status === 'skipped') {
      if (inst.dueDate >= windowStart && inst.dueDate <= windowEnd) {
        excludedBills.push({
          instanceId: inst.id,
          billName: def.name,
          dueDate: inst.dueDate,
          expectedAmountPaise: inst.expectedAmountPaise,
          included: false,
          reason: 'Skipped',
        });
      }
      continue;
    }

    if (targetsOtherPool) {
      if (inst.dueDate >= windowStart && inst.dueDate <= windowEnd) {
        excludedBills.push({
          instanceId: inst.id,
          billName: def.name,
          dueDate: inst.dueDate,
          expectedAmountPaise: inst.expectedAmountPaise,
          included: false,
          reason: 'Assigned to another pool',
        });
      }
      continue;
    }

    const inWindow = inst.dueDate >= windowStart && inst.dueDate <= windowEnd;
    const isOverdue = inst.dueDate < windowStart;

    if (inWindow) {
      includedBills.push({
        instanceId: inst.id,
        billName: def.name,
        dueDate: inst.dueDate,
        expectedAmountPaise: inst.expectedAmountPaise,
        included: true,
        reason: 'Due in selected period',
      });
    } else if (includeOverdue && isOverdue) {
      includedBills.push({
        instanceId: inst.id,
        billName: def.name,
        dueDate: inst.dueDate,
        expectedAmountPaise: inst.expectedAmountPaise,
        included: true,
        reason: 'Overdue & unpaid',
      });
    } else if (inst.dueDate > windowEnd) {
      excludedBills.push({
        instanceId: inst.id,
        billName: def.name,
        dueDate: inst.dueDate,
        expectedAmountPaise: inst.expectedAmountPaise,
        included: false,
        reason: 'Due after selected period',
      });
    }
  }

  const totalDueInWindowPaise = includedBills.reduce((s, b) => s + b.expectedAmountPaise, 0);
  const alreadyFundedPaise = Math.min(totalDueInWindowPaise, billsPoolBalancePaise);
  const recommendedTopUpPaise = Math.max(0, totalDueInWindowPaise - billsPoolBalancePaise);

  return {
    windowStart,
    windowEnd,
    billsPoolId,
    billsPoolBalancePaise,
    totalDueInWindowPaise,
    alreadyFundedPaise,
    recommendedTopUpPaise,
    includedBills,
    excludedBills,
  };
}
