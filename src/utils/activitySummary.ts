import type { UnifiedActivityResponse } from "../api.js";
import type { StackedColumn } from "../components/premium/Charts.js";
import { UNCLASSIFIED, UNKNOWN_SECTOR } from "../data/sectorGroups.js";
import { THEME_GROUPS, type ThemeGroup } from "../data/themeGroups.js";
import { formatWorkspaceActionCount, formatWorkspaceAmount } from "./workspaceAnalytics.js";

export type Measure = "amount" | "count";

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

export const formatMeasure = (measure: Measure) => (value: number) =>
  measure === "amount" ? formatWorkspaceAmount(value) : value.toLocaleString("en-GB");

/** Every month or year in the period, including quiet ones, so a gap reads as a gap. */
export function activityColumns(data: UnifiedActivityResponse, measure: Measure): StackedColumn[] {
  const { from, to, grain } = data.period;
  const keys: string[] = [];
  if (grain === "year") {
    // Only the chosen years come back, so years between them that were not chosen are not drawn as zero.
    keys.push(...[...new Set(data.buckets.map((bucket) => bucket.key))].sort());
  } else {
    let [year, month] = from.split("-").map(Number);
    const last = to.slice(0, 7);
    for (let key = from.slice(0, 7); key <= last;) {
      keys.push(key);
      month += 1;
      if (month > 12) { month = 1; year += 1; }
      key = `${year}-${String(month).padStart(2, "0")}`;
    }
  }
  const spansYears = from.slice(0, 4) !== to.slice(0, 4);
  return keys.map((key, index) => {
    const rows = data.buckets.filter((bucket) => bucket.key === key);
    const count = rows.reduce((sum, row) => sum + row.count, 0);
    const amount = rows.reduce((sum, row) => sum + row.amount, 0);
    const [year, month] = key.split("-").map(Number);
    const short = month ? MONTHS[month - 1].slice(0, 3) : key;
    return {
      key,
      label: month && spansYears && (month === 1 || index === 0) ? `${short} ${String(year).slice(2)}` : short,
      name: month ? `${MONTHS[month - 1]} ${year}` : key,
      values: Object.fromEntries(rows.map((row) => [row.group, row[measure]])),
      detail: measure === "amount" ? formatWorkspaceActionCount(count) : amount > 0 ? `${formatWorkspaceAmount(amount)} in fines` : undefined,
      partial: index === keys.length - 1 && !isPeriodFinished(key, to),
    };
  });
}

function isPeriodFinished(key: string, to: string) {
  const [year, month] = key.split("-").map(Number);
  const end = new Date(Date.UTC(year, month || 12, 0)).toISOString().slice(0, 10);
  return to >= end;
}

export interface GroupTotal extends ThemeGroup { count: number; amount: number }

export function groupTotals(data: UnifiedActivityResponse): GroupTotal[] {
  return THEME_GROUPS.map((group) => {
    const rows = data.buckets.filter((bucket) => bucket.group === group.key);
    return { ...group, count: rows.reduce((sum, row) => sum + row.count, 0), amount: rows.reduce((sum, row) => sum + row.amount, 0) };
  });
}

export function activityTotals(data: UnifiedActivityResponse) {
  return {
    count: data.buckets.reduce((sum, row) => sum + row.count, 0),
    priced: data.buckets.reduce((sum, row) => sum + row.priced, 0),
    amount: data.buckets.reduce((sum, row) => sum + row.amount, 0),
  };
}

/** Named sectors first by the chosen measure; cases with no sector are counted apart. */
export function sectorRanking(data: UnifiedActivityResponse, measure: Measure, limit = 6) {
  const unnamed = new Set([UNCLASSIFIED, UNKNOWN_SECTOR]);
  const named = data.sectors.filter((sector) => !unnamed.has(sector.label) && sector[measure] > 0).sort((a, b) => b[measure] - a[measure]);
  const total = data.sectors.reduce((sum, sector) => sum + sector[measure], 0);
  return {
    items: named.slice(0, limit),
    total,
    unnamed: data.sectors.filter((sector) => unnamed.has(sector.label)).reduce((sum, sector) => sum + sector[measure], 0),
  };
}

/** "14% more" in words, or null when there is nothing fair to compare with. */
export function describeChange(now: number, before: number): { text: string; direction: "up" | "down" | "flat" } | null {
  if (!(before > 0)) return null;
  const percent = Math.round(((now - before) / before) * 100);
  if (percent === 0) return { text: "About the same", direction: "flat" };
  if (percent >= 200) return { text: `${(now / before).toFixed(1).replace(/\.0$/, "")} times as much`, direction: "up" };
  return { text: `${Math.abs(percent)}% ${percent > 0 ? "more" : "less"}`, direction: percent > 0 ? "up" : "down" };
}

export const shareOf = (value: number, total: number) => {
  if (!(total > 0) || !(value > 0)) return "0%";
  const percent = (value / total) * 100;
  return percent < 1 ? "<1%" : `${Math.round(percent)}%`;
};

/** Every calendar year a period touches, for asking the search for a superset of it. */
export function yearsBetween(from: string, to: string) {
  const first = Number(from.slice(0, 4));
  return Array.from({ length: Number(to.slice(0, 4)) - first + 1 }, (_, index) => first + index);
}

/** Both ends count. Dates compare as YYYY-MM-DD, so the time of day never matters. */
export const inPeriod = (date: string, period: { from: string; to: string }) =>
  date.slice(0, 10) >= period.from.slice(0, 10) && date.slice(0, 10) <= period.to.slice(0, 10);
