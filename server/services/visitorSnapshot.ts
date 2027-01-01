import type { SqlClient } from "../db.js";
import { pageName } from "../../src/utils/pageName.js";
import { loadVisitorReport, type VisitorReport } from "./visitorSplit.js";
import { loadMonths, YEAR_VERSION, type MonthViews } from "./visitorYear.js";

/** The visitor report RUNway shows. RUNway reads the saved copy, so it needs no key to this site and the rules stay in one place. */
export interface VisitorSnapshot { version: 1; yearVersion: number; report: VisitorReport; months: MonthViews[]; /** What each page is called, by its address. */ names: Record<string, string> }
export const SNAPSHOT = "visitors";

function pathsIn(report: VisitorReport, months: MonthViews[]): Set<string> {
  return new Set([
    ...report.pages.map((page) => page.path), ...months.flatMap((month) => month.pages.map((page) => page.path)),
    ...(report.origins?.first ?? []).map((page) => page.name), ...(report.origins?.countries ?? []).flatMap((country) => country.pages.map((page) => page.name)),
    ...(report.stories?.visits ?? []).flatMap((visit) => visit.steps.map((step) => step.page)),
  ].filter(Boolean));
}

export async function saveVisitorSnapshot(sql: SqlClient, now = new Date()): Promise<{ visits: number; months: number }> {
  const [saved] = await sql("SELECT report->'months' AS months, report->>'yearVersion' AS version FROM public.visitor_reports WHERE name = $1", [SNAPSHOT]);
  const counted = Number(saved?.version) === YEAR_VERSION && Array.isArray(saved?.months) ? (saved.months as MonthViews[]) : [];
  const report = await loadVisitorReport(sql, 30, now), months = await loadMonths(sql, now, counted);
  const snapshot: VisitorSnapshot = { version: 1, yearVersion: YEAR_VERSION, report, months, names: Object.fromEntries([...pathsIn(report, months)].map((path) => [path, pageName(path)])) };
  await sql(
    `INSERT INTO public.visitor_reports (name, made_at, report) VALUES ($1, $2::timestamptz, $3::text::jsonb)
     ON CONFLICT (name) DO UPDATE SET made_at = EXCLUDED.made_at, report = EXCLUDED.report WHERE visitor_reports.made_at <= EXCLUDED.made_at`,
    [SNAPSHOT, now.toISOString(), JSON.stringify(snapshot)],
  );
  return { visits: report.origins?.visits ?? 0, months: months.length };
}
