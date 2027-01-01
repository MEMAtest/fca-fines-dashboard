import type { SqlClient } from "../db.js";
import { loadViewsBetween, splitViews } from "./visitorSplit.js";
import { loadVisitEvents } from "./visitStories.js";

/** Page views in one month. Each is judged with the 30 days before it: a later month would make its browsers look old, and a month two days in shows too little of a robot's habits. */
export interface MonthViews { month: string; people: number; robots: number; ours: number; pages: Array<{ path: string; views: number }>; /** The month had ended when this was counted. */ final: boolean }
/** Raise this after changing how robots are told apart, so that past months are counted again. */
export const YEAR_VERSION = 1;
const MONTHS = 13, MOST_PAGES = 60;

const startOfMonth = (now: Date, back: number) => new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - back, 1));

async function countMonth(sql: SqlClient, from: Date, to: Date, now: Date): Promise<MonthViews> {
  const earlier = new Date(from.getTime() - 30 * 86_400_000);
  const [views, events] = await Promise.all([loadViewsBetween(sql, earlier, to), loadVisitEvents(sql, earlier)]);
  const month: MonthViews = { month: from.toISOString().slice(0, 7), people: 0, robots: 0, ours: 0, pages: [], final: to.getTime() <= now.getTime() };
  const pages = new Map<string, number>();
  for (const view of splitViews(views, new Set(events.map((event) => event.visitor)))) {
    if (view.at < from.getTime()) continue;
    month[view.kind] += 1;
    // Until the summer an address could carry filters. They are the same page.
    const path = view.path.split("?")[0] || "/";
    if (view.kind === "people") pages.set(path, (pages.get(path) ?? 0) + 1);
  }
  month.pages = [...pages].map(([path, count]) => ({ path, views: count })).sort((a, b) => b.views - a.views || a.path.localeCompare(b.path)).slice(0, MOST_PAGES);
  return month;
}

/** This month and the twelve before it, oldest first. Months already counted after they ended are not counted again. */
export async function loadMonths(sql: SqlClient, now: Date, counted: MonthViews[] = []): Promise<MonthViews[]> {
  const kept = new Map(counted.filter((month) => month.final).map((month) => [month.month, month])), months: MonthViews[] = [];
  for (let back = MONTHS - 1; back >= 0; back -= 1) {
    const from = startOfMonth(now, back);
    months.push(kept.get(from.toISOString().slice(0, 7)) ?? await countMonth(sql, from, startOfMonth(now, back - 1), now));
  }
  return months;
}
