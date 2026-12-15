import type { UnifiedOverviewResponse } from "../api.js";
import type { FineRecord } from "../types.js";
import { formatWorkspaceAmount, getWorkspaceMetrics, type WorkspaceBreakdown } from "./workspaceAnalytics.js";

export function hasFineAmount(row: FineRecord) {
  return Number.isFinite(row.amount) && row.amount > 0 && !row.requires_amount_review
    && row.amount_disclosed !== false
    && (!row.monetary_penalty_status || row.monetary_penalty_status === "disclosed");
}

// The API can return a zero total and even a 'largest firm' when no figure is
// available. The count of actions is never a denominator for fine amounts.
export function regulatorFigures(rows: FineRecord[], overview?: UnifiedOverviewResponse | null) {
  const fines = rows.filter(hasFineAmount);
  const sample = getWorkspaceMetrics(fines);
  const exact = overview?.metrics;
  const total = exact?.total ?? sample.total;
  const count = exact?.count ?? rows.length;
  const unknown = overview?.distribution?.find(bucket => bucket.key === "unknown");
  const priced = total > 0 ? (unknown ? count - unknown.count : exact?.disclosedAmountCount ?? fines.length) : 0;
  const hasAmounts = total > 0 && Number.isFinite(total) && priced > 0;
  const largest = exact ? { amount: exact.largest, firm_individual: exact.largestFirm } : sample.largest;
  // SQL percentiles include explicit zeroes. If the complete set of positive
  // amounts is here, compute its median; otherwise avoid a contaminated median.
  const median = !exact || (rows.length === count && priced === fines.length)
    ? sample.median : exact.disclosedAmountCount === priced ? exact.median : 0;
  return {
    count, hasAmounts, priced, total: hasAmounts ? total : 0,
    median: hasAmounts ? median : 0,
    largest: hasAmounts && largest && largest.amount > 0 ? largest : null,
    top: hasAmounts ? fines.sort((a,b) => b.amount - a.amount) : [],
  };
}

export function fineLabel(amount: number, count: number) {
  if (!count) return "—";
  if (!Number.isFinite(amount) || amount <= 0) return "Not available";
  return amount < 1 ? "Under £1" : formatWorkspaceAmount(amount);
}

export function rankedBreakdown(items: WorkspaceBreakdown[], money: boolean) {
  if (money) return items.filter(item => item.amount > 0).sort((a,b) => b.amount - a.amount).slice(0,7);
  const ranked = items.filter(item => item.count > 0).sort((a,b) => b.count - a.count).slice(0,7);
  return ranked.map(item => ({ ...item, share: 100 * item.count / ranked[0].count }));
}
