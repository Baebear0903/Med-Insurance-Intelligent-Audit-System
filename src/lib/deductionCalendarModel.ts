import { INITIAL_INSURANCE_CATEGORIES } from "./insuranceCategoryStore";

export const CALENDAR_BASE_YEARS = ["2026", "2025", "2024", "2023"];

/** 台历固定 19 个内置医保业务分类，不随配置增删，也不纳入「其他分类」。 */
export function builtinCalendarCategoryNames(): string[] {
  return INITIAL_INSURANCE_CATEGORIES
    .map((item) => item.categoryName)
    .filter((name) => name !== "其他分类");
}

export function buildCalendarYearOptions(dataYears: Iterable<string | undefined | null>): string[] {
  const years = new Set<string>(CALENDAR_BASE_YEARS);
  for (const value of dataYears) {
    const year = String(value ?? "").slice(0, 4);
    if (/^\d{4}$/.test(year)) years.add(year);
  }
  return [...years].sort((left, right) => Number(right) - Number(left));
}
