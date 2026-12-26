import type { FineRecord } from "../../src/types.js";
import { getSqlClient } from "../db.js";
import {
  normaliseFcaFineEntityName,
  listFcaMonetaryCasesForSeo,
  buildFcaFineCasePath,
  type FcaFineCaseSeoRow,
} from "./fcaFineCases.js";
import { firmSlug, hubSlug } from "../utils/slugify.js";
import {
  getRegulatorFirmTotals,
  getRegulatorTopFines,
  type RegulatorFirmTotal,
  type RegulatorTopFine,
} from "./regulatorReports.js";
import { displayPartyName, isGarbageFirmName } from "../../src/utils/firmName.js";
import { formatBreachCategory } from "../../src/utils/labelConversion.js";
import {
  CYBER_OPERATIONAL_RESILIENCE,
} from "../../src/data/enforcementConcepts.js";
import { CONTROL_TAXONOMY_VERSION } from "../../src/data/controlTaxonomy.js";
import { CONTROL_DISCOVERY_REGULATOR_CODES } from "../../src/data/controlDiscoveryScope.js";
import { buildControlCandidateCaseSourceSql } from "./controlDiscoverySql.js";
import { FCA_COURT_OUTCOME_SOURCE_PATHS } from "../../src/data/fcaFineReportScope.js";

export * from "./regulatorReports.js";

export const CYBER_CONTROL_CODE = "CYBER_OPERATIONAL_RESILIENCE";

/**
 * The cyber hub must report the same cases as the natural control search:
 * current, fingerprint-valid stored-summary classifications or approved
 * official passages. It intentionally has no legacy ILIKE fallback.
 */
export function buildCyberControlHubCaseSource(alias: "f" | "case_row") {
  return buildControlCandidateCaseSourceSql({ alias });
}

export const CYBER_CONTROL_PARAMS = [[CYBER_CONTROL_CODE], CONTROL_TAXONOMY_VERSION, CONTROL_DISCOVERY_REGULATOR_CODES] as const;

export interface CategorySummary {
  name: string;
  slug: string;
  fineCount: number;
  totalAmount: number;
}

export interface YearSummary {
  year: number;
  fineCount: number;
  totalAmount: number;
}

export interface SectorSummary {
  name: string;
  slug: string;
  fineCount: number;
  totalAmount: number;
}

export interface FirmSummary {
  name: string;
  slug: string;
  fineCount: number;
  totalAmount: number;
  latestDate: string | null;
}

export interface FirmDetails {
  name: string;
  slug: string;
  fineCount: number;
  totalAmount: number;
  maxFine: number;
  earliestDate: string | null;
  latestDate: string | null;
  records: FineRecord[];
}

export interface BreachDetails {
  category: CategorySummary;
  maxFine: number;
  earliestDate: string | null;
  latestDate: string | null;
  topFirms: FirmSummary[];
  topPenalties: FineRecord[];
}

export interface SectorDetails {
  sector: SectorSummary;
  maxFine: number;
  earliestDate: string | null;
  latestDate: string | null;
  topBreaches: CategorySummary[];
  topPenalties: FineRecord[];
}

const HUB_INDEX_TTL_MS = 15 * 60_000;
const FCA_TRUSTED_FINE_FILTER =
  "upper(regulator) = 'FCA' AND trusted_amount_gbp > 0";
const FCA_CATEGORY_EXPRESSION = `COALESCE(
  CASE WHEN jsonb_typeof(breach_categories) = 'string'
    THEN (breach_categories #>> '{}')::jsonb
    ELSE breach_categories
  END,
  jsonb_build_array(COALESCE(breach_type, 'Other / not classified'))
)`;
let cachedFirmSlugMap: { builtAt: number; map: Map<string, string> } | null =
  null;
let cachedCategorySlugMap: {
  builtAt: number;
  map: Map<string, string>;
} | null = null;
let cachedSectorSlugMap: { builtAt: number; map: Map<string, string> } | null =
  null;

function mapTrustedFineRecord(row: Record<string, unknown>): FineRecord {
  const caseSourceUrl = row.case_source_url
    ? String(row.case_source_url)
    : null;
  return {
    ...(row as unknown as FineRecord),
    firm_individual: normaliseFcaFineEntityName(
      row.firm_individual,
      caseSourceUrl,
    ),
    breach_categories: Array.isArray(row.breach_categories)
      ? row.breach_categories.map(String)
      : (() => {
          try {
            const parsed =
              typeof row.breach_categories === "string"
                ? JSON.parse(row.breach_categories)
                : [];
            return Array.isArray(parsed) ? parsed.map(String) : [];
          } catch {
            return [];
          }
        })(),
    amount: Number(row.amount) || 0,
    year_issued: Number(row.year_issued) || 0,
    month_issued: Number(row.month_issued) || 0,
  };
}

async function getFirmSlugMap(): Promise<Map<string, string>> {
  const now = Date.now();
  if (cachedFirmSlugMap && now - cachedFirmSlugMap.builtAt < HUB_INDEX_TTL_MS) {
    return cachedFirmSlugMap.map;
  }

  const sql = getSqlClient();
  const rows = (await sql(`
    SELECT DISTINCT ON (firm_individual)
      firm_individual,
      COALESCE(NULLIF(notice_url, ''), NULLIF(source_resolved_url, '')) AS case_source_url
    FROM public.all_regulatory_fines_trusted
    WHERE ${FCA_TRUSTED_FINE_FILTER}
    ORDER BY firm_individual, date_issued DESC
  `)) as any[];
  const map = new Map<string, string>();
  rows.forEach((row: any) => {
    const rawName = String(row.firm_individual);
    const displayName = normaliseFcaFineEntityName(
      rawName,
      row.case_source_url ? String(row.case_source_url) : null,
    );
    map.set(firmSlug(displayName), rawName);
    map.set(hubSlug(displayName), rawName);
    map.set(firmSlug(rawName), rawName);
    map.set(hubSlug(rawName), rawName);
  });

  cachedFirmSlugMap = { builtAt: now, map };
  return map;
}

async function getCategorySlugMap(): Promise<Map<string, string>> {
  const now = Date.now();
  if (
    cachedCategorySlugMap &&
    now - cachedCategorySlugMap.builtAt < HUB_INDEX_TTL_MS
  ) {
    return cachedCategorySlugMap.map;
  }

  const categories = await listBreachCategories();
  const map = new Map<string, string>();
  categories.forEach((cat) => map.set(cat.slug, cat.name));

  cachedCategorySlugMap = { builtAt: now, map };
  return map;
}

async function getSectorSlugMap(): Promise<Map<string, string>> {
  const now = Date.now();
  if (
    cachedSectorSlugMap &&
    now - cachedSectorSlugMap.builtAt < HUB_INDEX_TTL_MS
  ) {
    return cachedSectorSlugMap.map;
  }

  const sectors = await listSectors();
  const map = new Map<string, string>();
  sectors.forEach((sector) => map.set(sector.slug, sector.name));

  cachedSectorSlugMap = { builtAt: now, map };
  return map;
}

/**
 * Breach categories reach us in two spellings.
 *
 * `breach_categories` holds enum-shaped values ("MARKET_ABUSE") while
 * `breach_type` holds free text from the notice ("Market Abuse"), and the
 * category list unions both. Grouping on the raw string therefore produced two
 * rows for the same category on /breaches -- "Market Abuse 63 actions" and
 * "Market Abuse 5 actions" -- which both linked to /breaches/market-abuse,
 * because hubSlug() strips underscores and already collapsed them.
 *
 * Worse, the hub page behind that one URL filtered on a single raw spelling,
 * so it silently under-reported: whichever variant the slug map happened to
 * hold won, and the other variant's actions were unreachable.
 *
 * Canonicalise instead: lowercase, underscores to spaces, collapsed
 * whitespace. Applied identically when grouping the list and when filtering a
 * hub, so the two agree by construction.
 */
const NORMALISED_CATEGORY_SQL = (expr: string) =>
  `regexp_replace(lower(trim(replace(${expr}, '_', ' '))), '\\s+', ' ', 'g')`;
// "Financial crime and AML" is the same breach as "AML".
const CANONICAL_CATEGORY_SQL = (expr: string) =>
  `(CASE WHEN ${NORMALISED_CATEGORY_SQL(expr)} = 'financial crime and aml' THEN 'aml' ELSE ${NORMALISED_CATEGORY_SQL(expr)} END)`;
/** One label per merged breach. AML is fixed because /breaches/financial-crime-and-aml redirects to /breaches/aml. */
const CATEGORY_LABEL_SQL = `CASE WHEN MIN(${CANONICAL_CATEGORY_SQL("cat.category")}) = 'aml' THEN 'AML'
      ELSE (ARRAY_AGG(cat.category ORDER BY (position('_' in cat.category) > 0) DESC, length(cat.category), cat.category))[1] END`;
// A public censure is what the regulator did, not what the firm did wrong.
const NOT_A_BREACH_SQL = "('public censure')";
/** "Bank" and "Banking" are one sector. */
export const FCA_SECTOR_SQL =
  "(CASE WHEN lower(trim(firm_category)) = 'bank' THEN 'Banking' ELSE firm_category END)";

export async function listBreachCategories(): Promise<CategorySummary[]> {
  const sql = getSqlClient();
  const rows = (await sql(`
    SELECT
      -- Prefer the enum spelling: formatBreachCategory() has an explicit
      -- label for "MARKET_ABUSE" but has to guess at "Market Abuse".
      ${CATEGORY_LABEL_SQL} AS category,
      COUNT(*)::int AS fine_count,
      COALESCE(SUM(f.trusted_amount_gbp), 0)::float8 AS total_amount
    FROM public.all_regulatory_fines_trusted f
    CROSS JOIN LATERAL (
      -- DISTINCT ON the canonical form, not the raw string. A fine whose
      -- breach_categories says "MARKET_ABUSE" and whose breach_type says
      -- "Market Abuse" must contribute ONE row, or it is counted twice in the
      -- group those two now share. Ties resolve to the enum spelling, which
      -- becomes the group's representative label.
      SELECT DISTINCT ON (${CANONICAL_CATEGORY_SQL("labels.category")}) labels.category
      FROM (
        SELECT jsonb_array_elements_text(${FCA_CATEGORY_EXPRESSION
          .replaceAll("breach_categories", "f.breach_categories")
          .replaceAll("breach_type", "f.breach_type")}) AS category
        UNION ALL
        SELECT NULLIF(trim(f.breach_type), '')
      ) labels
      WHERE labels.category IS NOT NULL
      ORDER BY
        ${CANONICAL_CATEGORY_SQL("labels.category")},
        (position('_' in labels.category) > 0) DESC,
        labels.category
    ) AS cat
    WHERE upper(f.regulator) = 'FCA' AND f.trusted_amount_gbp > 0
      AND ${NORMALISED_CATEGORY_SQL("cat.category")} NOT IN ${NOT_A_BREACH_SQL}
    GROUP BY ${CANONICAL_CATEGORY_SQL("cat.category")}
    ORDER BY total_amount DESC, fine_count DESC, category ASC
  `)) as any[];

  const cyberRows = (await sql(`
    SELECT COUNT(*)::int AS fine_count,
           COALESCE(SUM(trusted_amount_gbp), 0)::float8 AS total_amount
    FROM ${buildCyberControlHubCaseSource("f")}
  `, [...CYBER_CONTROL_PARAMS])) as any[];
  const cyber = cyberRows[0];
  const mapped = rows.map((row: any) => ({
    name: String(row.category),
    slug: hubSlug(String(row.category)),
    fineCount: Number(row.fine_count) || 0,
    totalAmount: Number(row.total_amount) || 0,
  })).filter((item) => item.slug !== "cyber-operational-resilience");
  if (Number(cyber?.fine_count) > 0) {
    mapped.push({
      name: CYBER_OPERATIONAL_RESILIENCE,
      slug: "cyber-operational-resilience",
      fineCount: Number(cyber.fine_count) || 0,
      totalAmount: Number(cyber.total_amount) || 0,
    });
  }
  return mapped;
}

export async function listYears(): Promise<YearSummary[]> {
  const sql = getSqlClient();
  const rows = (await sql(`
    SELECT
      year_issued::int AS year,
      COUNT(*)::int AS fine_count,
      COALESCE(SUM(trusted_amount_gbp), 0)::float8 AS total_amount
    FROM public.all_regulatory_fines_trusted
    WHERE ${FCA_TRUSTED_FINE_FILTER}
    GROUP BY year_issued
    ORDER BY year DESC
  `)) as any[];

  return rows.map((row: any) => ({
    year: Number(row.year) || 0,
    fineCount: Number(row.fine_count) || 0,
    totalAmount: Number(row.total_amount) || 0,
  }));
}

export async function listSectors(): Promise<SectorSummary[]> {
  const sql = getSqlClient();
  const rows = (await sql(`
    SELECT
      ${FCA_SECTOR_SQL} AS sector,
      COUNT(*)::int AS fine_count,
      COALESCE(SUM(trusted_amount_gbp), 0)::float8 AS total_amount
    FROM public.all_regulatory_fines_trusted
    WHERE firm_category IS NOT NULL AND firm_category <> ''
      AND ${FCA_TRUSTED_FINE_FILTER}
    GROUP BY 1
    ORDER BY total_amount DESC, fine_count DESC, sector ASC
  `)) as any[];

  return rows.map((row: any) => ({
    name: String(row.sector),
    slug: hubSlug(String(row.sector)),
    fineCount: Number(row.fine_count) || 0,
    totalAmount: Number(row.total_amount) || 0,
  }));
}

export async function listTopFirms(limit = 100): Promise<FirmSummary[]> {
  const sql = getSqlClient();
  const clamped = Math.max(1, Math.min(limit, 1000));
  const rows = (await sql(`
    SELECT
      (ARRAY_AGG(firm_individual ORDER BY date_issued DESC))[1] AS firm_individual,
      COUNT(*)::int AS fine_count,
      COALESCE(SUM(trusted_amount_gbp), 0)::float8 AS total_amount,
      MAX(date_issued)::text AS latest_date,
      (ARRAY_AGG(
        COALESCE(NULLIF(notice_url, ''), NULLIF(source_resolved_url, ''))
        ORDER BY date_issued DESC
      ))[1] AS case_source_url
    FROM public.all_regulatory_fines_trusted
    WHERE ${FCA_TRUSTED_FINE_FILTER}
      AND firm_category IS DISTINCT FROM 'Unnamed party'
    GROUP BY lower(trim(firm_individual))
    ORDER BY total_amount DESC, fine_count DESC, lower(trim(firm_individual)) ASC
    LIMIT $1
  `, [clamped])) as any[];

  return rows.map((row: any) => {
    const name = normaliseFcaFineEntityName(
      row.firm_individual,
      row.case_source_url ? String(row.case_source_url) : null,
    );
    return {
      name,
      slug: firmSlug(name),
      fineCount: Number(row.fine_count) || 0,
      totalAmount: Number(row.total_amount) || 0,
      latestDate: row.latest_date ? String(row.latest_date) : null,
    };
  });
}

// ---------------------------------------------------------------------------
// "State of FCA Enforcement" report (/topics/state-of-fca-enforcement)
// ---------------------------------------------------------------------------

export interface FcaEnforcementYearRow {
  year: number;
  fineCount: number;
  totalAmount: number;
  averageAmount: number;
}

export interface FcaEnforcementBreachRow {
  name: string;
  slug: string;
  count: number;
  totalAmount: number;
  averageAmount: number;
  /** Share of the all-time qualifying total. Fines may carry more than one
   * breach category, so these shares do not sum to 100%. */
  shareOfTotal: number;
}

export interface FcaEnforcementReport {
  firstYear: number;
  currentYear: number;
  yearsCovered: number;
  allTimeTotal: number;
  allTimeCount: number;
  averageFine: number;
  largestFine: RegulatorTopFine | null;
  mostFinedFirm: RegulatorFirmTotal | null;
  currentYearTotal: number;
  currentYearCount: number;
  lastUpdatedDate: string | null;
  yearly: FcaEnforcementYearRow[];
  breachBreakdown: FcaEnforcementBreachRow[];
  topFirms: RegulatorFirmTotal[];
}

/**
 * Build-time data source for the "State of FCA Enforcement" data-journalism
 * report. Every figure here is derived from the live evidence set — nothing
 * hardcoded. Yearly totals use the same canonical-view / `requires_amount_review`
 * exclusion convention as {@link getRegulatorYearReport} (one grouped query
 * instead of one call per year). Breach totals reuse {@link listBreachCategories},
 * which already unwraps the double-encoded `breach_categories` JSONB and
 * canonicalises enum vs free-text spellings — so this function does not
 * duplicate that logic. The synthetic "Cyber and Operational Resilience"
 * concept row (a keyword-matched overlay, not a real breach category) is
 * excluded here to keep the breakdown to genuine, non-overlapping-by-construction
 * categories as far as the source data allows.
 */
export async function getFcaEnforcementReport(
  firstYear = 2013,
): Promise<FcaEnforcementReport> {
  const sql = getSqlClient();
  const currentYear = new Date().getUTCFullYear();

  const yearRows = (await sql(
    `
      SELECT year_issued::int AS year,
             COUNT(*)::int AS fine_count,
             COALESCE(SUM(amount_gbp), 0)::float8 AS total_amount,
             MAX(date_issued)::text AS latest_date
      FROM all_regulatory_fines_canonical
      WHERE regulator = 'FCA'
        AND year_issued BETWEEN $1 AND $2
        AND amount_gbp > 0
        AND requires_amount_review IS NOT TRUE
      GROUP BY year_issued
      ORDER BY year_issued ASC
    `,
    [firstYear, currentYear],
  )) as any[];

  const yearly: FcaEnforcementYearRow[] = yearRows.map((row: any) => {
    const fineCount = Number(row.fine_count) || 0;
    const totalAmount = Number(row.total_amount) || 0;
    return {
      year: Number(row.year) || 0,
      fineCount,
      totalAmount,
      averageAmount: fineCount > 0 ? totalAmount / fineCount : 0,
    };
  });

  const allTimeCount = yearly.reduce((sum, row) => sum + row.fineCount, 0);
  const allTimeTotal = yearly.reduce((sum, row) => sum + row.totalAmount, 0);
  const lastUpdatedDate = yearRows.reduce<string | null>((latest, row: any) => {
    const value = row.latest_date ? String(row.latest_date) : null;
    if (!value) return latest;
    return !latest || value > latest ? value : latest;
  }, null);

  const currentYearRow = yearly.find((row) => row.year === currentYear) ?? null;

  const [largestFineRows, topFirms, breachCategories] = await Promise.all([
    getRegulatorTopFines("FCA", 1),
    getRegulatorFirmTotals("FCA", 10),
    listBreachCategories(),
  ]);

  const breachBreakdown: FcaEnforcementBreachRow[] = breachCategories
    .filter((category) => category.slug !== "cyber-operational-resilience")
    .map((category) => ({
      name: formatBreachCategory(category.name),
      slug: category.slug,
      count: category.fineCount,
      totalAmount: category.totalAmount,
      averageAmount: category.fineCount > 0 ? category.totalAmount / category.fineCount : 0,
      shareOfTotal: allTimeTotal > 0 ? category.totalAmount / allTimeTotal : 0,
    }))
    .sort((a, b) => b.totalAmount - a.totalAmount);

  return {
    firstYear,
    currentYear,
    yearsCovered: yearly.filter((row) => row.fineCount > 0).length,
    allTimeTotal,
    allTimeCount,
    averageFine: allTimeCount > 0 ? allTimeTotal / allTimeCount : 0,
    largestFine: largestFineRows[0] ?? null,
    mostFinedFirm: topFirms[0] ?? null,
    currentYearTotal: currentYearRow?.totalAmount ?? 0,
    currentYearCount: currentYearRow?.fineCount ?? 0,
    lastUpdatedDate,
    yearly,
    breachBreakdown,
    topFirms,
  };
}

export async function getFirmDetailsBySlug(
  slug: string,
  limit = 200,
): Promise<FirmDetails | null> {
  const sql = getSqlClient();

  // Resolve slug -> firm name (stable firmSlug() includes a short hash).
  const firmSlugMap = await getFirmSlugMap();
  const firmName = firmSlugMap.get(slug) ?? null;

  if (!firmName) return null;

  const summaryRows = (await sql`
    SELECT
      COUNT(*)::int AS fine_count,
      COALESCE(SUM(trusted_amount_gbp), 0)::float8 AS total_amount,
      COALESCE(MAX(trusted_amount_gbp), 0)::float8 AS max_fine,
      MIN(date_issued)::text AS earliest_date,
      MAX(date_issued)::text AS latest_date,
      (ARRAY_AGG(firm_individual ORDER BY date_issued DESC))[1] AS latest_name,
      (ARRAY_AGG(
        COALESCE(NULLIF(notice_url, ''), NULLIF(source_resolved_url, ''))
        ORDER BY date_issued DESC
      ))[1] AS case_source_url
    FROM public.all_regulatory_fines_trusted
    WHERE upper(regulator) = 'FCA'
      AND trusted_amount_gbp > 0
      AND lower(trim(firm_individual)) = lower(trim(${firmName}))
  `) as any[];
  const summary = summaryRows[0];
  const displayName = normaliseFcaFineEntityName(
    summary?.latest_name ? String(summary.latest_name) : firmName,
    summary?.case_source_url ? String(summary.case_source_url) : null,
  );

  const clamped = Math.max(1, Math.min(limit, 5000));
  const records = (await sql(
    `
      SELECT public_case_id AS canonical_case_id,
             public_case_id AS fine_reference,
             firm_individual, firm_category, regulator,
             notice_url AS final_notice_url,
             source_url, summary, breach_type, breach_categories,
             trusted_amount_gbp AS amount,
             date_issued::text AS date_issued, year_issued, month_issued,
             amount_quality, requires_amount_review,
             amount_verification_url, amount_override_reason,
             source_link_status, source_checked_at, source_http_status,
             source_official_domain_match, source_content_hash,
             duplicate_count, created_at,
             COALESCE(NULLIF(notice_url, ''), NULLIF(source_resolved_url, '')) AS case_source_url
      FROM public.all_regulatory_fines_trusted
      WHERE upper(regulator) = 'FCA'
        AND trusted_amount_gbp > 0
        AND lower(trim(firm_individual)) = lower(trim($1))
      ORDER BY date_issued DESC, trusted_amount_gbp DESC
      LIMIT $2
    `,
    [firmName, clamped],
  )) as unknown as Array<Record<string, unknown>>;

  return {
    name: displayName,
    slug: firmSlug(displayName),
    fineCount: Number(summary?.fine_count) || 0,
    totalAmount: Number(summary?.total_amount) || 0,
    maxFine: Number(summary?.max_fine) || 0,
    earliestDate: summary?.earliest_date ? String(summary.earliest_date) : null,
    latestDate: summary?.latest_date ? String(summary.latest_date) : null,
    records: records.map(mapTrustedFineRecord),
  };
}

export async function getBreachDetailsBySlug(
  slug: string,
  limitPenalties = 10,
  limitFirms = 10,
): Promise<BreachDetails | null> {
  const sql = getSqlClient();
  const categorySlugMap = await getCategorySlugMap();
  const isCyberConcept = slug === "cyber-operational-resilience";
  const categoryName = isCyberConcept
    ? CYBER_OPERATIONAL_RESILIENCE
    : categorySlugMap.get(slug) ?? null;
  if (!categoryName) return null;

  // Handle double-encoded breach_categories: 312/316 rows store a JSON string
  // instead of a native array, so the ? operator won't match them directly.
  const catFilter = FCA_CATEGORY_EXPRESSION;
  const categoryWhere = isCyberConcept
    ? "TRUE"
    : `(
        EXISTS (
          SELECT 1 FROM jsonb_array_elements_text(${catFilter}) AS label
          WHERE ${CANONICAL_CATEGORY_SQL("label")} = ${CANONICAL_CATEGORY_SQL("$1::text")}
        )
        OR ${CANONICAL_CATEGORY_SQL("breach_type")} = ${CANONICAL_CATEGORY_SQL("$1::text")}
      )`;
  const categoryParams: unknown[] = isCyberConcept ? [...CYBER_CONTROL_PARAMS] : [categoryName];
  const categorySource = isCyberConcept
    ? buildCyberControlHubCaseSource("case_row")
    : "public.all_regulatory_fines_trusted case_row";
  const limitParameter = categoryParams.length + 1;
  const amountWhere = isCyberConcept ? "" : "AND trusted_amount_gbp > 0";
  const regulatorWhere = isCyberConcept ? "" : "upper(case_row.regulator) = 'FCA' AND";

  const summaryRows = (await sql(
    `SELECT
      COUNT(*)::int AS fine_count,
      COALESCE(SUM(trusted_amount_gbp), 0)::float8 AS total_amount,
      COALESCE(MAX(trusted_amount_gbp), 0)::float8 AS max_fine,
      MIN(date_issued)::text AS earliest_date,
      MAX(date_issued)::text AS latest_date
    FROM ${categorySource}
    WHERE ${regulatorWhere}
      1 = 1 ${amountWhere}
      AND ${categoryWhere}`,
    categoryParams,
  )) as any[];
  const summary = summaryRows[0];

  const firmsLimit = Math.max(1, Math.min(limitFirms, 50));
  const topFirmRows = (await sql(
    `SELECT
      (ARRAY_AGG(firm_individual ORDER BY date_issued DESC))[1] AS firm_individual,
      COUNT(*)::int AS fine_count,
      COALESCE(SUM(trusted_amount_gbp), 0)::float8 AS total_amount,
      MAX(date_issued)::text AS latest_date,
      (ARRAY_AGG(
        COALESCE(NULLIF(notice_url, ''), NULLIF(source_resolved_url, ''))
        ORDER BY date_issued DESC
      ))[1] AS case_source_url
    FROM ${categorySource}
    WHERE ${regulatorWhere}
      1 = 1 ${amountWhere}
      AND ${categoryWhere}
    GROUP BY lower(trim(firm_individual))
    ORDER BY total_amount DESC, fine_count DESC, lower(trim(firm_individual)) ASC
    LIMIT $${limitParameter}`,
    [...categoryParams, firmsLimit],
  )) as any[];

  const penaltiesLimit = Math.max(1, Math.min(limitPenalties, 50));
  // The cyber concept includes cases with undisclosed/non-monetary outcomes in
  // its overall case count and firm aggregates. Largest Penalties is a
  // monetary ranking, so keep only known positive trusted amounts here.
  const penaltyAmountWhere = isCyberConcept ? "AND trusted_amount_gbp > 0" : amountWhere;
  const penalties = (await sql(
    `SELECT public_case_id AS canonical_case_id,
            public_case_id AS fine_reference,
            firm_individual, firm_category, regulator,
            notice_url AS final_notice_url,
            source_url, summary, breach_type, breach_categories,
            trusted_amount_gbp AS amount,
            date_issued::text AS date_issued, year_issued, month_issued,
            amount_quality, requires_amount_review,
            amount_verification_url, amount_override_reason,
            source_link_status, source_checked_at, source_http_status,
            source_official_domain_match, source_content_hash,
            duplicate_count, created_at,
            COALESCE(NULLIF(notice_url, ''), NULLIF(source_resolved_url, '')) AS case_source_url
      FROM ${categorySource}
      WHERE ${regulatorWhere}
        1 = 1 ${penaltyAmountWhere}
        AND ${categoryWhere}
      ORDER BY trusted_amount_gbp DESC NULLS LAST, date_issued DESC
      LIMIT $${limitParameter}`,
    [...categoryParams, penaltiesLimit],
  )) as unknown as Array<Record<string, unknown>>;

  const category: CategorySummary = {
    name: categoryName,
    slug,
    fineCount: Number(summary?.fine_count) || 0,
    totalAmount: Number(summary?.total_amount) || 0,
  };

  const topFirms: FirmSummary[] = topFirmRows.map((row: any) => ({
    name: isCyberConcept
      ? String(row.firm_individual)
      : normaliseFcaFineEntityName(
          row.firm_individual,
          row.case_source_url ? String(row.case_source_url) : null,
        ),
    slug: firmSlug(isCyberConcept
      ? String(row.firm_individual)
      : normaliseFcaFineEntityName(
          row.firm_individual,
          row.case_source_url ? String(row.case_source_url) : null,
        )),
    fineCount: Number(row.fine_count) || 0,
    totalAmount: Number(row.total_amount) || 0,
    latestDate: row.latest_date ? String(row.latest_date) : null,
  }));

  return {
    category,
    maxFine: Number(summary?.max_fine) || 0,
    earliestDate: summary?.earliest_date ? String(summary.earliest_date) : null,
    latestDate: summary?.latest_date ? String(summary.latest_date) : null,
    topFirms,
    topPenalties: penalties.map(mapTrustedFineRecord),
  };
}

export async function getSectorDetailsBySlug(
  slug: string,
  limitPenalties = 10,
  limitBreaches = 10,
): Promise<SectorDetails | null> {
  const sql = getSqlClient();
  const sectorSlugMap = await getSectorSlugMap();
  const sectorName = sectorSlugMap.get(slug) ?? null;
  if (!sectorName) return null;

  const summaryRows = (await sql(`
    SELECT
      COUNT(*)::int AS fine_count,
      COALESCE(SUM(trusted_amount_gbp), 0)::float8 AS total_amount,
      COALESCE(MAX(trusted_amount_gbp), 0)::float8 AS max_fine,
      MIN(date_issued)::text AS earliest_date,
      MAX(date_issued)::text AS latest_date
    FROM public.all_regulatory_fines_trusted
    WHERE upper(regulator) = 'FCA'
      AND trusted_amount_gbp > 0
      AND ${FCA_SECTOR_SQL} = $1
  `, [sectorName])) as any[];
  const summary = summaryRows[0];

  const clampedBreaches = Math.max(1, Math.min(limitBreaches, 50));
  const breachRows = (await sql(`
    SELECT
      COALESCE(${CATEGORY_LABEL_SQL}, 'Unclassified') AS category,
      COUNT(*)::int AS fine_count,
      COALESCE(SUM(f.trusted_amount_gbp), 0)::float8 AS total_amount
    FROM public.all_regulatory_fines_trusted f
    LEFT JOIN LATERAL (
      SELECT DISTINCT ON (${CANONICAL_CATEGORY_SQL("labels.category")}) labels.category
      FROM (SELECT jsonb_array_elements_text(
        CASE WHEN jsonb_typeof(f.breach_categories) = 'string'
             THEN (f.breach_categories #>> '{}')::jsonb
             ELSE f.breach_categories END
      ) AS category) AS labels
      ORDER BY ${CANONICAL_CATEGORY_SQL("labels.category")}, (position('_' in labels.category) > 0) DESC
    ) AS cat ON TRUE
    WHERE upper(f.regulator) = 'FCA'
      AND f.trusted_amount_gbp > 0
      AND ${FCA_SECTOR_SQL} = $1
      AND COALESCE(${NORMALISED_CATEGORY_SQL("cat.category")}, '') NOT IN ${NOT_A_BREACH_SQL}
    GROUP BY ${CANONICAL_CATEGORY_SQL("cat.category")}
    ORDER BY total_amount DESC, fine_count DESC, category ASC
    LIMIT $2
  `, [sectorName, clampedBreaches])) as any[];

  const penaltiesLimit = Math.max(1, Math.min(limitPenalties, 50));
  const penalties = (await sql(
    `
      SELECT public_case_id AS canonical_case_id,
             public_case_id AS fine_reference,
             firm_individual, firm_category, regulator,
             notice_url AS final_notice_url,
             source_url, summary, breach_type, breach_categories,
             trusted_amount_gbp AS amount,
             date_issued::text AS date_issued, year_issued, month_issued,
             amount_quality, requires_amount_review,
             amount_verification_url, amount_override_reason,
             source_link_status, source_checked_at, source_http_status,
             source_official_domain_match, source_content_hash,
             duplicate_count, created_at,
             COALESCE(NULLIF(notice_url, ''), NULLIF(source_resolved_url, '')) AS case_source_url
      FROM public.all_regulatory_fines_trusted
      WHERE upper(regulator) = 'FCA'
        AND trusted_amount_gbp > 0
        AND ${FCA_SECTOR_SQL} = $1
      ORDER BY trusted_amount_gbp DESC, date_issued DESC
      LIMIT $2
    `,
    [sectorName, penaltiesLimit],
  )) as unknown as Array<Record<string, unknown>>;

  const sector: SectorSummary = {
    name: sectorName,
    slug,
    fineCount: Number(summary?.fine_count) || 0,
    totalAmount: Number(summary?.total_amount) || 0,
  };

  const topBreaches: CategorySummary[] = breachRows.map((row: any) => ({
    name: String(row.category),
    slug: hubSlug(String(row.category)),
    fineCount: Number(row.fine_count) || 0,
    totalAmount: Number(row.total_amount) || 0,
  }));

  return {
    sector,
    maxFine: Number(summary?.max_fine) || 0,
    earliestDate: summary?.earliest_date ? String(summary.earliest_date) : null,
    latestDate: summary?.latest_date ? String(summary.latest_date) : null,
    topBreaches,
    topPenalties: penalties.map(mapTrustedFineRecord),
  };
}

// ---------------------------------------------------------------------------
// FCA-scoped firm hubs (`/fca-fines/firms/:slug`)
// ---------------------------------------------------------------------------

/**
 * Same indexability gate used for the cross-regulator `/firms/:slug` hub
 * (`MIN_FIRM_ACTIONS_FOR_INDEX` / `MIN_FIRM_TOTAL_FOR_INDEX_GBP` in
 * `scripts/prerender-seo.ts`). Kept here too so the FCA-scoped hub's gate
 * lives next to the data it gates, rather than only in the SSG script.
 */
export const FCA_FIRM_HUB_MIN_ACTIONS_FOR_INDEX = 2;
export const FCA_FIRM_HUB_MIN_TOTAL_FOR_INDEX_GBP = 10_000_000;

export interface FcaFirmHubFine {
  caseId: string;
  dateIssued: string | null;
  year: number;
  amount: number;
  breach: string | null;
  sourceUrl: string | null;
  casePath: string;
  /** false for amounts still awaiting RegActions' amount-review gate. */
  qualifiesForTotal: boolean;
}

export interface FcaFirmHubBreachBreakdown {
  name: string;
  count: number;
  totalAmount: number;
}

export interface FcaFirmHubDetails {
  slug: string;
  firm: string;
  /** Count of QUALIFYING fines only (excludes amount-review-pending rows). */
  fineCount: number;
  /** Sum of QUALIFYING fines only. */
  totalAmount: number;
  maxFine: number;
  earliestDate: string | null;
  latestDate: string | null;
  /** Every fine for this firm, newest first, including non-qualifying rows. */
  fines: FcaFirmHubFine[];
  breachBreakdown: FcaFirmHubBreachBreakdown[];
  indexable: boolean;
}

/**
 * Group already-fetched FCA monetary-case SEO rows into one hub per firm,
 * keyed by the SAME slug function the FCA case pages use
 * (`normaliseFcaFineFirmSlug`, applied upstream by
 * `mapFcaFineCaseRow`/`listFcaMonetaryCasesForSeo`) so `/fca-fines/firms/{slug}`
 * always matches the `{firmSlug}` segment in `/fca-fines/:year/:firmSlug/:caseId`.
 *
 * Pure and synchronous so both the API route (single slug) and the SSG script
 * (every firm, once) can share one grouping pass over one DB fetch.
 *
 * A firm with zero QUALIFYING fines (all rows pending amount review, or all
 * rows filtered out as a garbage/placeholder name) is omitted entirely — no
 * hub is emitted for it.
 */
export function groupFcaFirmHubs(
  cases: FcaFineCaseSeoRow[],
): Map<string, FcaFirmHubDetails> {
  const byFirm = new Map<string, { firm: string; fines: FcaFirmHubFine[] }>();

  for (const row of cases) {
    if (!row.firm || isGarbageFirmName(row.firm)) continue;
    const slug = row.firmSlug;
    if (!slug) continue;
    const qualifiesForTotal =
      row.amount > 0 && !row.indexabilityReasons.includes("amount_review_required");
    let casePath: string;
    try {
      casePath = buildFcaFineCasePath(row);
    } catch {
      continue; // Case ID/year did not pass the shared route contract; skip.
    }
    const entry = byFirm.get(slug) ?? { firm: row.firm, fines: [] };
    entry.fines.push({
      caseId: row.caseId,
      dateIssued: row.dateIssued || null,
      year: row.year,
      amount: row.amount,
      breach: row.breach,
      sourceUrl: row.sourceUrl,
      casePath,
      qualifiesForTotal,
    });
    byFirm.set(slug, entry);
  }

  const result = new Map<string, FcaFirmHubDetails>();
  for (const [slug, entry] of byFirm) {
    const qualifying = entry.fines.filter((f) => f.qualifiesForTotal);
    if (qualifying.length === 0) continue;

    const fines = [...entry.fines].sort((a, b) =>
      (b.dateIssued || "").localeCompare(a.dateIssued || ""),
    );
    const totalAmount = qualifying.reduce((sum, f) => sum + f.amount, 0);
    const maxFine = qualifying.reduce((max, f) => Math.max(max, f.amount), 0);
    const dates = qualifying
      .map((f) => f.dateIssued)
      .filter((d): d is string => Boolean(d))
      .sort();
    const earliestDate = dates[0] ?? null;
    const latestDate = dates[dates.length - 1] ?? null;

    const breachMap = new Map<string, { count: number; totalAmount: number }>();
    for (const f of qualifying) {
      const key = f.breach?.trim() || "Not classified";
      const current = breachMap.get(key) ?? { count: 0, totalAmount: 0 };
      current.count += 1;
      current.totalAmount += f.amount;
      breachMap.set(key, current);
    }
    const breachBreakdown = Array.from(breachMap.entries())
      .map(([name, v]) => ({ name, count: v.count, totalAmount: v.totalAmount }))
      .sort((a, b) => b.totalAmount - a.totalAmount);

    const indexable =
      qualifying.length >= FCA_FIRM_HUB_MIN_ACTIONS_FOR_INDEX ||
      totalAmount >= FCA_FIRM_HUB_MIN_TOTAL_FOR_INDEX_GBP;

    result.set(slug, {
      slug,
      firm: entry.firm,
      fineCount: qualifying.length,
      totalAmount,
      maxFine,
      earliestDate,
      latestDate,
      fines,
      breachBreakdown,
      indexable,
    });
  }
  return result;
}

let cachedFcaFirmHubs: { builtAt: number; map: Map<string, FcaFirmHubDetails> } | null = null;

/**
 * Every FCA firm hub, largest total first. Cached for `HUB_INDEX_TTL_MS` so a
 * single build (or a burst of API requests) doesn't refetch the whole FCA
 * monetary-case inventory per firm.
 */
export async function listFcaFirmHubs(): Promise<FcaFirmHubDetails[]> {
  const now = Date.now();
  if (cachedFcaFirmHubs && now - cachedFcaFirmHubs.builtAt < HUB_INDEX_TTL_MS) {
    return Array.from(cachedFcaFirmHubs.map.values()).sort(
      (a, b) => b.totalAmount - a.totalAmount,
    );
  }
  const cases = await listFcaMonetaryCasesForSeo();
  const map = groupFcaFirmHubs(cases);
  cachedFcaFirmHubs = { builtAt: now, map };
  return Array.from(map.values()).sort((a, b) => b.totalAmount - a.totalAmount);
}

/** Single FCA firm hub by its `/fca-fines/firms/:slug` slug, or null if unknown. */
export async function getFcaFirmFines(slug: string): Promise<FcaFirmHubDetails | null> {
  const trimmed = String(slug ?? "").trim();
  if (!trimmed) return null;
  const now = Date.now();
  if (cachedFcaFirmHubs && now - cachedFcaFirmHubs.builtAt < HUB_INDEX_TTL_MS) {
    return cachedFcaFirmHubs.map.get(trimmed) ?? null;
  }
  const all = await listFcaFirmHubs();
  return all.find((firm) => firm.slug === trimmed) ?? null;
}
