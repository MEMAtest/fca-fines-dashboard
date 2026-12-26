/** Regulator, country and worldwide fine reports. Re-exported from hubs.ts. */
import { getSqlClient } from "../db.js";
import { firmSlug } from "../utils/slugify.js";
import { displayPartyName, isGarbageFirmName } from "../../src/utils/firmName.js";
import { FCA_COURT_OUTCOME_SOURCE_PATHS } from "../../src/data/fcaFineReportScope.js";

export interface RegulatorTopFine {
  firm: string;
  dateIssued: string | null;
  amount: number;
  currency: string;
  breach: string | null;
  sourceUrl: string | null;
}

export interface RegulatorFreshness {
  /** Enforcement actions currently held for this regulator. */
  actionCount: number;
  /** ISO date of the most recent tracked action, or null if none. */
  latestActionDate: string | null;
}

/**
 * Live action count and latest action date for every regulator, in one grouped
 * query.
 *
 * Exists because `regulatorCoverage.ts` carries a HAND-MAINTAINED `count`
 * which no script updates. Anything derived from it — hub copy, meta
 * descriptions, freshness signals — silently goes stale as the scrapers
 * ingest. Read counts from here instead whenever the number is shown to a
 * user or a crawler.
 *
 * Unfiltered by `isGarbageFirmName`: that filter is a display concern for the
 * top-N table, whereas this is "how many actions do we hold", which should
 * match the searchable dataset.
 */
export async function getRegulatorFreshness(): Promise<
  Map<string, RegulatorFreshness>
> {
  const sql = getSqlClient();
  const rows = (await sql(`
    SELECT regulator,
           COUNT(*)::int AS action_count,
           MAX(date_issued)::text AS latest_action_date
    FROM all_regulatory_fines_canonical
    WHERE regulator IS NOT NULL
    GROUP BY regulator
  `)) as any[];

  const map = new Map<string, RegulatorFreshness>();
  for (const row of rows) {
    map.set(String(row.regulator).toUpperCase(), {
      actionCount: Number(row.action_count) || 0,
      latestActionDate: row.latest_action_date
        ? String(row.latest_action_date)
        : null,
    });
  }
  return map;
}

export interface RegulatorYearMonth {
  month: number;
  fineCount: number;
  totalAmount: number;
}

export interface RegulatorYearReport {
  regulator: string;
  year: number;
  fineCount: number;
  totalAmount: number;
  previousYearFineCount: number;
  previousYearTotalAmount: number;
  latestDate: string | null;
  largestFine: RegulatorTopFine | null;
  monthly: RegulatorYearMonth[];
  fines: RegulatorTopFine[];
}

// isGarbageFirmName now lives in src/utils/firmName.ts so the client can
// apply the same rules (the homepage ticker was showing names this rejects).
export { isGarbageFirmName };


/** Record lists show the release headline for a release that names no party (see displayPartyName). */
function shownParty(row: any) {
  const { name, fromHeadline } = displayPartyName(row.firm_individual, row.firm_category, row.breach_type);
  return { ...row, firm_individual: name, fromHeadline };
}

/**
 * Top enforcement actions for a single regulator, largest-first. Used by the
 * pre-render step to bake a static, crawlable fines table into each regulator
 * hub page (the live fines list is otherwise client-only). Reads the canonical
 * evidence view (`all_regulatory_fines_canonical`), which spans every live
 * regulator — FCA, the EU/global scrapers, and the pipeline regulators once
 * promoted — filtering on the `regulator` column whose stored value is the
 * canonical regulator code (e.g. "FCA", "BaFin", "SPK"). `amount_gbp` is the
 * house-normalised GBP amount, matching the hub table's "normalised to GBP"
 * label. Returns [] on any error so callers can fall back to the DB-less hub
 * body.
 *
 * Applies display-sanity filtering via {@link isGarbageFirmName} to exclude
 * rows whose party-name field contains a headline sentence, placeholder, or
 * scraping artefact. The DB rows are never mutated — only the showcase table
 * is affected. The query over-fetches (limit × 3, capped at 100) to ensure
 * enough clean rows remain after filtering.
 */
export async function getRegulatorTopFines(
  regulatorCode: string,
  limit = 20,
): Promise<RegulatorTopFine[]> {
  const sql = getSqlClient();
  const clamped = Math.max(1, Math.min(limit, 100));
  // Over-fetch so filtering doesn't leave us with fewer rows than requested.
  const fetchLimit = Math.min(clamped * 3, 100);
  const rows = (await sql(
    `
      SELECT firm_individual, firm_category, regulator,
             COALESCE(NULLIF(notice_url, ''), NULLIF(source_url, '')) AS notice_url,
             breach_type,
             amount_gbp AS amount, date_issued::text AS date_issued
      FROM all_regulatory_fines_canonical
      WHERE regulator = $1 AND amount_gbp IS NOT NULL AND requires_amount_review IS NOT TRUE
      ORDER BY amount_gbp DESC, date_issued DESC
      LIMIT $2
    `,
    [regulatorCode, fetchLimit],
  )) as any[];

  const clean = rows
    .map(shownParty)
    .filter((row: any) => row.fromHeadline || !isGarbageFirmName(String(row.firm_individual ?? "")))
    .slice(0, clamped);

  // Zero-out diagnostic: distinguish "no data" from "all data structurally garbage".
  if (rows.length > 0 && clean.length === 0) {
    console.warn(
      `[hubs] getRegulatorTopFines(${regulatorCode}): ${rows.length} row(s) fetched but ALL removed by isGarbageFirmName — every party-name field appears structurally garbage. Investigate scraper output.`,
    );
  }

  return clean.map((row: any) => ({
    firm: String(row.firm_individual ?? ""),
    dateIssued: row.date_issued ? String(row.date_issued) : null,
    amount: Number(row.amount) || 0,
    currency: "",
    breach: row.breach_type ? String(row.breach_type) : null,
    sourceUrl: row.notice_url ? String(row.notice_url) : null,
  }));
}

export interface RegulatorFirmTotal {
  firm: string;
  totalAmount: number;
  fineCount: number;
}

/**
 * Firms/individuals ranked by total disclosed penalty amount for one
 * regulator, largest total first — powers "which firm has been fined most"
 * FAQ/leaderboard copy. Same garbage-name filtering and
 * `requires_amount_review` exclusion as {@link getRegulatorTopFines}, but
 * grouped by firm rather than by individual fine. Returns [] on any error so
 * callers omit the derived copy rather than fabricate it.
 */
export async function getRegulatorFirmTotals(
  regulatorCode: string,
  limit = 1,
): Promise<RegulatorFirmTotal[]> {
  const sql = getSqlClient();
  const clamped = Math.max(1, Math.min(limit, 50));
  const fetchLimit = Math.min(clamped * 3, 100);
  const rows = (await sql(
    `
      SELECT (ARRAY_AGG(firm_individual ORDER BY date_issued DESC))[1] AS firm_individual,
             SUM(amount_gbp)::float8 AS total_amount,
             COUNT(*)::int AS fine_count
      FROM all_regulatory_fines_canonical
      WHERE regulator = $1 AND amount_gbp IS NOT NULL AND requires_amount_review IS NOT TRUE
      GROUP BY lower(trim(firm_individual))
      ORDER BY total_amount DESC
      LIMIT $2
    `,
    [regulatorCode, fetchLimit],
  )) as any[];

  return rows
    .filter((row: any) => !isGarbageFirmName(String(row.firm_individual ?? "")))
    .slice(0, clamped)
    .map((row: any) => ({
      firm: String(row.firm_individual ?? ""),
      totalAmount: Number(row.total_amount) || 0,
      fineCount: Number(row.fine_count) || 0,
    }));
}

export interface GlobalTopFine extends RegulatorTopFine {
  regulator: string;
}

export interface GlobalFinesSummary {
  actionCount: number;
  regulatorCount: number;
  totalAmount: number;
  latestDate: string | null;
}

/**
 * Site-wide totals across every live regulator, for the /fines database page
 * running-totals line. `totalAmount` only sums rows with a reviewed GBP
 * amount (mirrors the "normalised to GBP" convention used elsewhere), so it
 * is directly comparable to the regulator hub totals. Returns null fields
 * are never fabricated — callers must degrade gracefully if this throws.
 */
export async function getGlobalFinesSummary(): Promise<GlobalFinesSummary> {
  const sql = getSqlClient();
  const rows = (await sql(`
    SELECT
      COUNT(*)::int AS action_count,
      COUNT(DISTINCT regulator)::int AS regulator_count,
      COALESCE(SUM(amount_gbp) FILTER (
        WHERE amount_gbp IS NOT NULL AND requires_amount_review IS NOT TRUE
      ), 0)::float8 AS total_amount,
      MAX(date_issued)::text AS latest_date
    FROM all_regulatory_fines_canonical
    WHERE regulator IS NOT NULL
  `)) as any[];
  const row = rows[0] ?? {};
  return {
    actionCount: Number(row.action_count) || 0,
    regulatorCount: Number(row.regulator_count) || 0,
    totalAmount: Number(row.total_amount) || 0,
    latestDate: row.latest_date ? String(row.latest_date) : null,
  };
}

/**
 * Top enforcement actions across every regulator, largest-first. Same
 * filtering rules as {@link getRegulatorTopFines} but not scoped to a single
 * regulator — powers the baked top-fines table on the /fines database page.
 */
export async function getGlobalTopFines(limit = 50): Promise<GlobalTopFine[]> {
  const sql = getSqlClient();
  const clamped = Math.max(1, Math.min(limit, 100));
  const fetchLimit = Math.min(clamped * 3, 200);
  const rows = (await sql(
    `
      SELECT firm_individual, firm_category, regulator,
             COALESCE(NULLIF(notice_url, ''), NULLIF(source_url, '')) AS notice_url,
             breach_type,
             amount_gbp AS amount, date_issued::text AS date_issued
      FROM all_regulatory_fines_canonical
      WHERE regulator IS NOT NULL AND amount_gbp IS NOT NULL AND requires_amount_review IS NOT TRUE
      ORDER BY amount_gbp DESC, date_issued DESC
      LIMIT $1
    `,
    [fetchLimit],
  )) as any[];

  const clean = rows
    .map(shownParty)
    .filter((row: any) => row.fromHeadline || !isGarbageFirmName(String(row.firm_individual ?? "")))
    .slice(0, clamped);

  return clean.map((row: any) => ({
    firm: String(row.firm_individual ?? ""),
    regulator: String(row.regulator ?? ""),
    dateIssued: row.date_issued ? String(row.date_issued) : null,
    amount: Number(row.amount) || 0,
    currency: "",
    breach: row.breach_type ? String(row.breach_type) : null,
    sourceUrl: row.notice_url ? String(row.notice_url) : null,
  }));
}

export interface CountryFinesLargest {
  firm: string;
  regulator: string;
  amount: number;
  dateIssued: string | null;
}

export interface CountryFinesSummary {
  actionCount: number;
  totalAmount: number;
  latestDate: string | null;
  largestFine: CountryFinesLargest | null;
}

/**
 * Per-country enforcement-fines totals + largest fine, for the country-page
 * fines FAQ. Grouped by `country_code` (ISO2, matches `Country.iso2`) on the
 * same canonical evidence view used everywhere else in this file. Countries
 * with zero rows are simply absent from the returned map — callers MUST treat
 * a missing entry as "no fines FAQ", never as a zero to display.
 */
export async function getCountryFinesSummaries(): Promise<
  Map<string, CountryFinesSummary>
> {
  const sql = getSqlClient();
  const totals = (await sql(`
    SELECT country_code,
           COUNT(*)::int AS action_count,
           COALESCE(SUM(amount_gbp) FILTER (
             WHERE amount_gbp IS NOT NULL AND requires_amount_review IS NOT TRUE
           ), 0)::float8 AS total_amount,
           MAX(date_issued)::text AS latest_date
    FROM all_regulatory_fines_canonical
    WHERE country_code IS NOT NULL
    GROUP BY country_code
  `)) as any[];

  // Largest CLEAN (non-garbage-name) fine per country. Over-fetch rn<=10 per
  // country so a garbage top row doesn't blank out the whole country.
  const largestRows = (await sql(`
    SELECT country_code, firm_individual, firm_category, breach_type, regulator, amount_gbp AS amount, date_issued::text AS date_issued
    FROM (
      SELECT country_code, firm_individual, firm_category, breach_type, regulator, amount_gbp, date_issued,
             ROW_NUMBER() OVER (
               PARTITION BY country_code
               ORDER BY amount_gbp DESC, date_issued DESC
             ) AS rn
      FROM all_regulatory_fines_canonical
      WHERE country_code IS NOT NULL
        AND amount_gbp IS NOT NULL
        AND requires_amount_review IS NOT TRUE
    ) ranked
    WHERE rn <= 10
    ORDER BY country_code, rn
  `)) as any[];

  const largestByCountry = new Map<string, CountryFinesLargest>();
  for (const row of largestRows) {
    const cc = String(row.country_code ?? "").toUpperCase();
    if (!cc || largestByCountry.has(cc)) continue;
    const shown = shownParty(row);
    const firmName = String(shown.firm_individual ?? "");
    if (!shown.fromHeadline && isGarbageFirmName(firmName)) continue; // keep scanning this country's rn 2..10
    largestByCountry.set(cc, {
      firm: firmName,
      regulator: String(row.regulator ?? ""),
      amount: Number(row.amount) || 0,
      dateIssued: row.date_issued ? String(row.date_issued) : null,
    });
  }

  const map = new Map<string, CountryFinesSummary>();
  for (const row of totals) {
    const cc = String(row.country_code ?? "").toUpperCase();
    if (!cc) continue;
    map.set(cc, {
      actionCount: Number(row.action_count) || 0,
      totalAmount: Number(row.total_amount) || 0,
      latestDate: row.latest_date ? String(row.latest_date) : null,
      largestFine: largestByCountry.get(cc) ?? null,
    });
  }
  return map;
}

/**
 * Exact monetary-fine report for a regulator and calendar year. This powers
 * the crawlable FCA answer pages, so it deliberately excludes non-monetary
 * actions, undisclosed values and amounts still awaiting review. The canonical
 * view prevents duplicate source records from inflating the published totals.
 */
export async function getRegulatorYearReport(
  regulatorCode: string,
  year: number,
): Promise<RegulatorYearReport> {
  const sql = getSqlClient();
  const excludedSources = regulatorCode === "FCA" ? FCA_COURT_OUTCOME_SOURCE_PATHS : [];
  const rows = (await sql(
    `
      SELECT firm_individual, firm_category,
             date_issued::text AS date_issued,
             month_issued,
             amount_gbp AS amount,
             breach_type,
             COALESCE(
               NULLIF(notice_url, ''),
               NULLIF(source_url, '')
             ) AS source_url
      FROM all_regulatory_fines_canonical
      WHERE regulator = $1
        AND year_issued = $2
        AND amount_gbp > 0
        AND requires_amount_review IS NOT TRUE
        AND RTRIM(SPLIT_PART(SPLIT_PART(LOWER(COALESCE(source_url, '')), '?', 1), '#', 1), '/') <> ALL($3::text[])
        AND RTRIM(SPLIT_PART(SPLIT_PART(LOWER(COALESCE(notice_url, '')), '?', 1), '#', 1), '/') <> ALL($3::text[])
      ORDER BY date_issued DESC, amount_gbp DESC
      LIMIT 500
    `,
    [regulatorCode, year, excludedSources],
  )) as any[];
  const previousRows = (await sql(
    `
      SELECT COUNT(*)::int AS fine_count,
             COALESCE(SUM(amount_gbp), 0)::float8 AS total_amount
      FROM all_regulatory_fines_canonical
      WHERE regulator = $1
        AND year_issued = $2
        AND amount_gbp > 0
        AND requires_amount_review IS NOT TRUE
        AND RTRIM(SPLIT_PART(SPLIT_PART(LOWER(COALESCE(source_url, '')), '?', 1), '#', 1), '/') <> ALL($3::text[])
        AND RTRIM(SPLIT_PART(SPLIT_PART(LOWER(COALESCE(notice_url, '')), '?', 1), '#', 1), '/') <> ALL($3::text[])
    `,
    [regulatorCode, year - 1, excludedSources],
  )) as any[];

  const fines = rows
    .map(shownParty)
    .filter((row: any) => row.fromHeadline || !isGarbageFirmName(String(row.firm_individual ?? "")))
    .map((row: any): RegulatorTopFine => ({
      firm: String(row.firm_individual ?? ""),
      dateIssued: row.date_issued ? String(row.date_issued) : null,
      amount: Number(row.amount) || 0,
      currency: "GBP",
      breach: row.breach_type ? String(row.breach_type) : null,
      sourceUrl: row.source_url ? String(row.source_url) : null,
    }));
  const monthlyMap = new Map<number, { fineCount: number; totalAmount: number }>();
  rows.forEach((row: any) => {
    const month = Math.min(12, Math.max(1, Number(row.month_issued) || 1));
    const current = monthlyMap.get(month) ?? { fineCount: 0, totalAmount: 0 };
    current.fineCount += 1;
    current.totalAmount += Number(row.amount) || 0;
    monthlyMap.set(month, current);
  });
  const totalAmount = rows.reduce((sum: number, row: any) => sum + (Number(row.amount) || 0), 0);
  const largestFine = fines.slice().sort((left, right) => right.amount - left.amount)[0] ?? null;
  const previous = previousRows[0];

  return {
    regulator: regulatorCode,
    year,
    fineCount: rows.length,
    totalAmount,
    previousYearFineCount: Number(previous?.fine_count) || 0,
    previousYearTotalAmount: Number(previous?.total_amount) || 0,
    latestDate: rows[0]?.date_issued ? String(rows[0].date_issued) : null,
    largestFine,
    monthly: Array.from({ length: 12 }, (_, index) => ({
      month: index + 1,
      fineCount: monthlyMap.get(index + 1)?.fineCount ?? 0,
      totalAmount: monthlyMap.get(index + 1)?.totalAmount ?? 0,
    })),
    fines,
  };
}
