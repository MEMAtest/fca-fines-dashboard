#!/usr/bin/env npx tsx
/**
 * Real numbers for the pictures on the Analysis page (/blog): small, compact arrays so the listing stays light.
 * Read-only. Without a database (or with a near-empty one, as in tests) the committed file stays.
 *
 *   npx tsx scripts/generate-analysis-series.ts [--write]
 */
import { readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import postgres from "postgres";
import "dotenv/config";
import { resolveConnectionString } from "../server/db.js";
import { BLOG_REGULATOR_CODES, PUBLIC_REGULATOR_CODES } from "../src/data/regulatorCoverage.js";
import { CYBER_OPERATIONAL_RESILIENCE_ALIASES } from "../src/data/enforcementConcepts.js";
import { THEME_GROUPS } from "../src/data/themeGroups.js";
import { buildFcaChartData, loadRows, type FineRow } from "./generate-fca-chart-data.js";

const OUT = join(dirname(fileURLToPath(import.meta.url)), "..", "src", "data", "analysisSeries.ts");
const FIRST_YEAR = 2019;
const MIN_ACTIONS = 10_000;
export const SUBJECT_CODES = ["AML", "DISCLOSURE", "MARKETS_SUPERVISION", "SYSTEMS_AND_CONTROLS", "CAPITAL_LIQUIDITY", "CONDUCT", "LICENSING", "GOVERNANCE", "MARKET_ABUSE", "CRYPTO", "FRAUD"];

/** One count of actions for a regulator (or a subject) in one month, "2026-03". */
export interface MonthCount { key: string; month: string; count: number; fca?: number }

export interface SeriesInput {
  today: string;
  regulators: MonthCount[];
  subjects: MonthCount[];
  fines: FineRow[];
}

const shiftMonth = (month: string, by: number) => {
  const [year, value] = month.split("-").map(Number);
  return new Date(Date.UTC(year, value - 1 + by, 1)).toISOString().slice(0, 7);
};
/** The year the charts show. A new year has nothing to draw at first, so the old one stays until the end of March. */
export const shownYear = (today: string) => Number(shiftMonth(today.slice(0, 7), -3).slice(0, 4));
/** Articles about a past year keep its months, so these are saved for every year from here on. */
const FIRST_MONTHLY_YEAR = 2025;
const monthsFrom = (first: string, length: number) => Array.from({ length }, (_, index) => shiftMonth(first, index));

export function buildAnalysisSeries({ today, regulators, subjects, fines }: SeriesInput) {
  const thisMonth = today.slice(0, 7);
  const calendarYear = Number(today.slice(0, 4));
  const thisYear = shownYear(today);
  const years = Array.from({ length: thisYear - FIRST_YEAR + 1 }, (_, index) => FIRST_YEAR + index);
  const monthlyYears = Array.from({ length: calendarYear - FIRST_MONTHLY_YEAR + 1 }, (_, index) => FIRST_MONTHLY_YEAR + index);

  const tally = (rows: MonthCount[], value: (row: MonthCount) => number = (row) => row.count) => {
    const map = new Map<string, number>();
    for (const row of rows) map.set(`${row.key}|${row.month}`, (map.get(`${row.key}|${row.month}`) ?? 0) + value(row));
    return (key: string, month: string) => map.get(`${key}|${month}`) ?? 0;
  };
  const byRegulator = tally(regulators);
  const bySubject = tally(subjects);
  const byFcaSubject = tally(subjects, (row) => row.fca ?? 0);
  const allByMonth = tally(regulators.map((row) => ({ ...row, key: "all" })));

  const monthsOf = (read: (month: string) => number, year: number) => monthsFrom(`${year}-01`, 12).map(read);
  const yearsOf = (read: (month: string) => number) => years.map((year) => monthsOf(read, year).reduce((a, b) => a + b, 0));
  const byYear = (read: (month: string) => number) => Object.fromEntries(monthlyYears.map((year) => [year, monthsOf(read, year)])) as Record<string, number[]>;

  // The last six full months against the six before them.
  const movementMonths = monthsFrom(shiftMonth(thisMonth, -12), 12);
  const movement = SUBJECT_CODES.map((code) => {
    const months = movementMonths.map((month) => bySubject(code, month));
    const total = (values: number[]) => values.reduce((a, b) => a + b, 0);
    return { code, recent: total(months.slice(6)), prior: total(months.slice(0, 6)), months };
  });

  const topByMonth = Object.fromEntries(monthlyYears.map((year) => [year, monthsFrom(`${year}-01`, 12).map((month) => PUBLIC_REGULATOR_CODES
    .map((code) => [code, byRegulator(code, month)] as const)
    .filter(([, count]) => count > 0)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, 5))])) as Record<string, Array<Array<readonly [string, number]>>>;

  const totals = PUBLIC_REGULATOR_CODES
    .map((code) => [code, yearsOf((month) => byRegulator(code, month)).slice(-1)[0]] as const)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, 6);

  const fca = buildFcaChartData(fines);
  const fineYears = Object.values(fca.yearly) as Array<{ year: number; totalFines: number; totalAmount: number; monthlyData: Array<{ amount: number; count: number }> }>;

  return {
    updated: today,
    thisYear,
    years,
    movement: {
      recent: [movementMonths[6], movementMonths[11]],
      prior: [movementMonths[0], movementMonths[5]],
      subjects: movement,
    },
    fcaMonths: byYear((month) => byRegulator("FCA", month)),
    allMonths: byYear((month) => allByMonth("all", month)),
    regulatorYears: Object.fromEntries(BLOG_REGULATOR_CODES.map((code) => [code, yearsOf((month) => byRegulator(code, month))])),
    regulatorMonths: Object.fromEntries(BLOG_REGULATOR_CODES.map((code) => [code, monthsOf((month) => byRegulator(code, month), thisYear)])),
    subjectYears: Object.fromEntries([...SUBJECT_CODES, "CYBER", "CUSTOMERS"].map((code) => [code, yearsOf((month) => bySubject(code, month))])),
    fcaCustomerYears: yearsOf((month) => byFcaSubject("CUSTOMERS", month)),
    fcaCustomerMonths: monthsOf((month) => byFcaSubject("CUSTOMERS", month), thisYear),
    amlMonths: byYear((month) => bySubject("AML", month)),
    topByMonth,
    busiest: totals,
    fcaFines: {
      years: fineYears.map((row) => row.year),
      counts: fineYears.map((row) => row.totalFines),
      amounts: fineYears.map((row) => row.totalAmount),
      monthCounts: fineYears.map((row) => row.monthlyData.map((month) => month.count)),
      largest: fca.largest.slice(0, 5).map((row) => [row.firm, row.amount, row.year] as const),
      banks: fca.banks.slice(0, 5).map((row) => [row.bank, row.amount] as const),
      aml: fca.amlByYear.map((row) => row.amount),
      insurance: fca.insuranceByYear.map((row) => row.amount),
      people: fca.peopleAndFirms.map((row) => row.individuals),
      firms: fca.peopleAndFirms.map((row) => row.firms),
    },
  };
}

export type AnalysisSeries = ReturnType<typeof buildAnalysisSeries>;

/** One line per top-level entry: readable in a diff, small in the bundle. */
export function renderAnalysisSeries(series: AnalysisSeries) {
  const body = Object.entries(series).map(([key, value]) => ` ${JSON.stringify(key)}: ${JSON.stringify(value)},`).join("\n");
  return `/** GENERATED from the enforcement record by scripts/generate-analysis-series.ts. Do not edit by hand. */\nimport type { AnalysisSeries } from "../../scripts/generate-analysis-series.js";\n\nexport const analysisSeries: AnalysisSeries = {\n${body}\n};\n`;
}

async function loadCounts(today: string): Promise<Omit<SeriesInput, "today" | "fines">> {
  const url = resolveConnectionString();
  if (!url) return { regulators: [], subjects: [] };
  const sql = postgres(url, { ssl: url.includes("sslmode=") ? { rejectUnauthorized: false } : undefined, max: 1, connect_timeout: 15 });
  const categories = `COALESCE(CASE WHEN jsonb_typeof(breach_categories) = 'string' THEN (breach_categories #>> '{}')::jsonb ELSE breach_categories END, jsonb_build_array(COALESCE(breach_type, '')))`;
  const scope = `FROM all_regulatory_fines_trusted WHERE regulator = ANY($1) AND date_issued >= '${FIRST_YEAR}-01-01' AND date_issued <= $2::date`;
  const month = `to_char(date_issued, 'YYYY-MM') AS month`;
  const counts = `COUNT(*)::int AS count, COUNT(*) FILTER (WHERE regulator = 'FCA')::int AS fca`;
  try {
    const params = [PUBLIC_REGULATOR_CODES, today];
    const regulators = await sql.unsafe<MonthCount[]>(`SELECT regulator AS key, ${month}, COUNT(*)::int AS count ${scope} GROUP BY 1, 2`, params);
    const single = await sql.unsafe<MonthCount[]>(
      `SELECT theme.value AS key, ${month}, ${counts} ${scope.replace("WHERE", `CROSS JOIN LATERAL (SELECT DISTINCT value FROM jsonb_array_elements_text(${categories})) AS theme WHERE`)} AND theme.value = ANY($3::text[]) GROUP BY 1, 2`,
      [...params, SUBJECT_CODES],
    );
    const customers = await sql.unsafe<MonthCount[]>(
      `SELECT 'CUSTOMERS' AS key, ${month}, ${counts} ${scope} AND ${categories} ?| $3::text[] GROUP BY 1, 2`,
      [...params, [...THEME_GROUPS.find((group) => group.key === "customers")!.categories]],
    );
    const cyber = await sql.unsafe<MonthCount[]>(
      `SELECT 'CYBER' AS key, ${month}, ${counts} ${scope} AND (summary ILIKE ANY($3::text[]) OR breach_type ILIKE ANY($3::text[]) OR breach_categories::text ILIKE ANY($3::text[])) GROUP BY 1, 2`,
      [...params, CYBER_OPERATIONAL_RESILIENCE_ALIASES.map((alias) => `%${alias}%`)],
    );
    return { regulators: [...regulators], subjects: [...single, ...customers, ...cyber] };
  } finally {
    await sql.end({ timeout: 5 });
  }
}

async function main() {
  const today = new Date().toISOString().slice(0, 10);
  const loaded = await Promise.all([loadCounts(today), loadRows()]).catch((error) => {
    console.warn(`Analysis series: database not available (${error instanceof Error ? error.message : "unknown"}).`);
    return null;
  });
  const actions = loaded?.[0].regulators.reduce((total, row) => total + row.count, 0) ?? 0;
  if (!loaded || actions < MIN_ACTIONS) {
    console.log(`Analysis series: ${actions} actions available, keeping the committed file.`);
    return;
  }
  const next = renderAnalysisSeries(buildAnalysisSeries({ today, ...loaded[0], fines: loaded[1] }));
  const undated = (text: string) => text.replace(/ "updated": "[^"]*",\n/, "");
  const changed = undated(next) !== undated(await readFile(OUT, "utf8").catch(() => ""));
  if (process.argv.includes("--write") && changed) await writeFile(OUT, next, "utf8");
  console.log(`Analysis series: ${actions} actions, ${changed ? "changed" : "up to date"}.`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main().catch((error) => { console.error("Analysis series failed:", error instanceof Error ? error.message : error); process.exit(1); });
}
