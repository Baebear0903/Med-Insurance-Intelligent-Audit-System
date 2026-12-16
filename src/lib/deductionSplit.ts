/** 药耗 / 其它默认拆分。显式填写的金额（含 0）保持原值。 */
export const DEDUCTION_SPLIT_RATIO = {
  MED_COM: 0.7,
  OTHER: 0.3,
} as const;

export function roundMoney(value: number): number {
  return Math.round(value * 100) / 100;
}

export function hasExplicitAmount(value: unknown): boolean {
  return value !== undefined && value !== null && value !== "";
}

export function resolveDeductionSplit(
  amount: number,
  medRaw: unknown,
  otherRaw: unknown,
): { med: number; other: number } {
  const safeAmount = Number.isFinite(amount) ? amount : 0;
  const medSet = hasExplicitAmount(medRaw);
  const otherSet = hasExplicitAmount(otherRaw);
  if (!medSet && !otherSet) {
    const med = roundMoney(safeAmount * DEDUCTION_SPLIT_RATIO.MED_COM);
    return { med, other: roundMoney(safeAmount - med) };
  }
  const med = medSet ? roundMoney(Number(medRaw) || 0) : roundMoney(safeAmount * DEDUCTION_SPLIT_RATIO.MED_COM);
  const other = otherSet ? roundMoney(Number(otherRaw) || 0) : roundMoney(safeAmount - med);
  return { med, other };
}
