import type { UnifiedOverviewResponse } from "../api.js";
import { formatBreachCategory, isActionTypeCategory } from "./labelConversion.js";

const MONTH_NAMES = Array.from({ length: 12 }, (_, index) =>
  new Date(Date.UTC(2024, index, 1)).toLocaleDateString("en-GB", { month: "long", timeZone: "UTC" }));

export const monthName = (month: number) => MONTH_NAMES[month - 1] ?? "";

export interface MonthPoint { month: number; count: number; amount: number }

/** Every month of the year up to today. A month with nothing published is a real zero; a future month is left out. */
export function monthsOfYear(monthly: UnifiedOverviewResponse["monthly"], year: number, today = new Date()): MonthPoint[] {
  const last = year === today.getUTCFullYear() ? today.getUTCMonth() + 1 : 12;
  return Array.from({ length: last }, (_, index) => {
    const match = monthly.find((row) => row.year === year && row.month === index + 1);
    return { month: index + 1, count: match?.count ?? 0, amount: match?.amount ?? 0 };
  });
}

/** What firms got wrong. Leaves out values that only name the kind of notice, such as "monetary penalty". */
export function subjectThemes(themes: UnifiedOverviewResponse["themes"], limit = 5) {
  return themes
    .filter((theme) => theme.label && !isActionTypeCategory(theme.label) && !/^other|not classified/i.test(theme.label))
    .sort((a, b) => b.count - a.count || b.amount - a.amount)
    .slice(0, limit)
    .map((theme) => ({ ...theme, name: formatBreachCategory(theme.label) }));
}

/** How many of the actions carry a published amount above zero. */
export function withAmountCount(overview: UnifiedOverviewResponse): number {
  const without = overview.distribution.find((bucket) => bucket.key === "unknown")?.count ?? 0;
  return Math.max(0, overview.metrics.count - without);
}

export function explorerPath(params: { regulator?: string | null; year: number; month?: number | null; finesOnly?: boolean }) {
  const query = new URLSearchParams();
  if (params.regulator) query.set("regulator", params.regulator);
  query.set("year", String(params.year));
  if (params.month) query.set("month", String(params.month));
  if (params.finesOnly) query.set("minAmount", "1");
  query.set("sort", params.finesOnly ? "amount_gbp" : "date_issued");
  query.set("order", "desc");
  return `/search?${query}`;
}
