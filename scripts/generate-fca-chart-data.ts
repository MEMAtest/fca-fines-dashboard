#!/usr/bin/env npx tsx
/**
 * Build the numbers behind the article charts from the enforcement record.
 *
 * The charts used to carry figures typed in by hand. Many were wrong: Stewart Ford's £76m fine showed as
 * £760,000, and NatWest was missing from the largest fines. Nothing in the output is written by hand.
 *
 * Runs in the site build. Without a database (or with a near-empty one, as in tests) the committed file stays.
 *
 *   npx tsx scripts/generate-fca-chart-data.ts [--write]
 */
import { readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import postgres from "postgres";
import "dotenv/config";
import { resolveConnectionString } from "../server/db.js";
import { isFcaCourtOutcome } from "../src/data/fcaFineReportScope.js";
import { formatBreachCategory } from "../src/utils/labelConversion.js";

const OUT = join(dirname(fileURLToPath(import.meta.url)), "..", "src", "data", "fcaChartData.ts");
const FIRST_YEAR = 2013;
const LAST_FULL_YEAR = 2026;
const MIN_ROWS = 250;
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export interface FineRow { firm: string; amount: number; date: string; theme: string | null; themes: string[]; sector: string | null }

const THEME_ALIASES: Record<string, string> = {
  "Financial crime and AML": "AML", "Market abuse": "MARKET_ABUSE", "Pensions advice and transfers": "PENSIONS",
};
// Loader placeholders that say nothing about the breach.
const NOT_A_THEME = new Set(["FCA enforcement action", "Individual prohibition"]);
const themeLabel = (theme: string | null) =>
  !theme || NOT_A_THEME.has(theme) ? "Not classified" : formatBreachCategory(THEME_ALIASES[theme] ?? theme);

const COMPANY = /\b(ltd|limited|plc|llp|lp|bank|rabobank|citibank|ag|inc|company|group|markets?|insurance|assurance|society|firms?|partners(hip)?|planners|international|finance|services|capital|exchange|holdings|management|warehouse|chase|investments?|provincial|purchase|tsb)\b/i;
export const isPerson = (name: string) => !COMPANY.test(name);

/** Order matters: "The Royal Bank of Scotland" must be read before "Bank of Scotland". */
const BANK_GROUPS: Array<[string, RegExp]> = [
  ["RBS / NatWest", /royal bank of scotland|national westminster|natwest|ulster bank/i],
  ["Lloyds / Bank of Scotland", /lloyds|bank of scotland|halifax/i],
  ["Barclays", /barclays/i], ["HSBC", /hsbc/i], ["UBS", /\bubs\b/i], ["Deutsche Bank", /deutsche bank/i],
  ["JPMorgan", /jp ?morgan/i], ["Citi", /citibank|citigroup/i], ["Credit Suisse", /credit suisse/i],
  ["Santander", /santander/i], ["Standard Chartered", /standard chartered/i],
];
export const bankGroup = (name: string) => BANK_GROUPS.find(([, pattern]) => pattern.test(name))?.[0] ?? null;
const INSURER = /insurance|assurance|aviva|prudential|homeserve|swinton|towergate/i;
// Group names that match an insurer but are a bank or an asset manager.
const NOT_INSURANCE = /co-operative bank|aviva investors/i;
export const isInsurance = (row: FineRow) => !isPerson(row.firm) && !NOT_INSURANCE.test(row.firm) && (row.sector === "Insurance" || INSURER.test(row.firm));

const sum = (rows: FineRow[]) => Math.round(rows.reduce((total, row) => total + row.amount, 0));
const year = (row: FineRow) => Number(row.date.slice(0, 4));
const month = (row: FineRow) => Number(row.date.slice(5, 7));
const largestFirst = (rows: FineRow[]) => [...rows].sort((a, b) => b.amount - a.amount || a.firm.localeCompare(b.firm));
const bar = (row: FineRow) => ({ firm: row.firm, amount: Math.round(row.amount), year: year(row), breach: themeLabel(row.theme) });
const range = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, index) => from + index);
const totals = (rows: FineRow[], years: number[]) => years.map((value) => {
  const matching = rows.filter((row) => year(row) === value);
  return { year: String(value), amount: sum(matching), count: matching.length };
});

export function buildFcaChartData(rows: FineRow[]) {
  const years = range(FIRST_YEAR, LAST_FULL_YEAR);
  const complete = rows.filter((row) => year(row) <= LAST_FULL_YEAR);
  const aml = rows.filter((row) => row.themes.includes("AML") || themeLabel(row.theme) === "AML");
  const people = rows.filter((row) => isPerson(row.firm));
  const inMonth = (value: number) => totals(rows.filter((row) => month(row) === value), range(2020, 2026));

  const yearly = Object.fromEntries(years.map((value) => {
    const matching = largestFirst(rows.filter((row) => year(row) === value));
    const themes = new Map<string, FineRow[]>();
    for (const row of matching) themes.set(themeLabel(row.theme), [...(themes.get(themeLabel(row.theme)) ?? []), row]);
    return [value, {
      year: value,
      totalFines: matching.length,
      totalAmount: sum(matching),
      avgFine: matching.length ? Math.round(sum(matching) / matching.length) : 0,
      largestFine: bar(matching[0]),
      monthlyData: MONTHS.map((label, index) => {
        const inThisMonth = matching.filter((row) => month(row) === index + 1);
        return { month: label, amount: sum(inThisMonth), count: inThisMonth.length };
      }),
      breachData: [...themes].map(([category, group]) => ({ category, amount: sum(group), count: group.length }))
        .sort((a, b) => b.amount - a.amount),
      topFirms: matching.slice(0, 5).map(bar),
    }];
  }));

  const banks = new Map<string, FineRow[]>();
  for (const row of rows) {
    const group = isPerson(row.firm) ? null : bankGroup(row.firm);
    if (group) banks.set(group, [...(banks.get(group) ?? []), row]);
  }

  return {
    yearly,
    largest: largestFirst(rows).slice(0, 20).map(bar),
    amlLargest: largestFirst(aml).slice(0, 10).map(bar),
    amlByYear: totals(aml, years),
    banks: [...banks].map(([bank, group]) => ({ bank, amount: sum(group), count: group.length }))
      .sort((a, b) => b.amount - a.amount).slice(0, 10),
    peopleLargest: largestFirst(people).slice(0, 10).map(bar),
    peopleAndFirms: years.map((value) => {
      const matching = complete.filter((row) => year(row) === value);
      const individuals = matching.filter((row) => isPerson(row.firm)).length;
      return { year: String(value), individuals, firms: matching.length - individuals };
    }),
    insuranceLargest: largestFirst(rows.filter(isInsurance)).slice(0, 10).map(bar),
    insuranceByYear: totals(rows.filter(isInsurance), years),
    january: inMonth(1),
    february: inMonth(2),
    january2026: largestFirst(rows.filter((row) => row.date.startsWith("2026-01"))).map(bar),
    firstQuarter2026: [1, 2, 3].map((value) => {
      const matching = rows.filter((row) => year(row) === 2026 && month(row) === value);
      return { month: MONTHS[value - 1], amount: sum(matching), count: matching.length };
    }),
  };
}

export const renderFcaChartData = (rows: FineRow[]) =>
  `/** GENERATED from the enforcement record by scripts/generate-fca-chart-data.ts. Do not edit by hand. */\nexport const fcaChartData = ${JSON.stringify(buildFcaChartData(rows), null, 1)};\n`;

export async function loadRows(): Promise<FineRow[]> {
  const url = resolveConnectionString();
  if (!url) return [];
  const excluded = process.argv.find((arg) => arg.startsWith("--exclude="))?.slice(10).split(",") ?? [];
  const sql = postgres(url, { ssl: url.includes("sslmode=") ? { rejectUnauthorized: false } : undefined, max: 1, connect_timeout: 15 });
  try {
    // Court sentences sit on the FCA's page too, but the FCA leaves them out of its own totals.
    const rows = await sql<Array<FineRow & { final_notice_url: string | null }>>`
      SELECT trim(firm_individual) AS firm, trusted_amount_gbp::float8 AS amount, to_char(date_issued, 'YYYY-MM-DD') AS date,
        breach_type AS theme, firm_category AS sector,
        COALESCE(CASE WHEN jsonb_typeof(breach_categories) = 'string' THEN (breach_categories #>> '{}')::jsonb ELSE breach_categories END, '[]'::jsonb) AS themes,
        notice_url AS final_notice_url
      FROM all_regulatory_fines_trusted
      WHERE regulator = 'FCA' AND trusted_amount_gbp > 0 AND NOT (public_case_id::text = ANY(${excluded}))
      ORDER BY date_issued, firm_individual, public_case_id`;
    return rows.filter((row) => !isFcaCourtOutcome(row)).map(({ firm, amount, date, theme, sector, themes }) => ({ firm, amount, date, theme, sector, themes }));
  } finally {
    await sql.end({ timeout: 5 });
  }
}

async function main() {
  const rows = await loadRows().catch((error) => {
    console.warn(`Chart data: database not available (${error instanceof Error ? error.message : "unknown"}).`);
    return [] as FineRow[];
  });
  if (rows.length < MIN_ROWS) {
    console.log(`Chart data: ${rows.length} fines available, keeping the committed file.`);
    return;
  }
  const next = renderFcaChartData(rows);
  const changed = next !== await readFile(OUT, "utf8").catch(() => "");
  if (process.argv.includes("--write") && changed) await writeFile(OUT, next, "utf8");
  console.log(`Chart data: ${rows.length} fines, ${changed ? "changed" : "up to date"}.`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main().catch((error) => { console.error("Chart data failed:", error instanceof Error ? error.message : error); process.exit(1); });
}
