import type { Sql } from "postgres";
import { ASK_REGULATOR_CODES } from "../../src/data/askRegulators.js";
import { INDUSTRIES, REASONS, UNSPECIFIED, type IndustryDetail, type IndustryOverview } from "../../src/data/industries.js";
import { UNCLASSIFIED, UNKNOWN_SECTOR } from "../../src/data/sectorGroups.js";
import { currentNoticeUrl } from "../../src/utils/sourceLinks.js";
import { categoryExpression } from "./overviewFilter.js";
import { industryWithBasisSql } from "./sectorSql.js";

const TABLE = "public.all_regulatory_fines_trusted";
const AMOUNT = "CASE WHEN requires_amount_review THEN NULL ELSE amount_gbp END";
type Row = Record<string, any>;
interface Scope { country?: string | null; years?: number[] | null }

/** Works out each record's industry once; everything else counts from that. */
function scoped({ country, years }: Scope) {
  // The same regulators as Ask, so the UK’s SRA, CMA, ICO and others count here too.
  const params: unknown[] = [ASK_REGULATOR_CODES];
  const where = ["regulator = ANY($1)"];
  if (country) where.push(`country_code = $${params.push(country)}`);
  if (years) where.push(`year_issued = ANY($${params.push(years)}::int[])`);
  const text = `WITH found AS MATERIALIZED (SELECT id, regulator, country_code, country_name, ${AMOUNT} AS amount, ${categoryExpression} AS categories, ${industryWithBasisSql} AS answer FROM ${TABLE} WHERE ${where.join(" AND ")}),
  cases AS MATERIALIZED (SELECT *, split_part(answer,'|',1) AS industry, split_part(answer,'|',2) AS basis FROM found)`;
  return { text, params };
}
/** The plain reason a stored theme belongs to, or NULL. Built only from our own list. */
const REASON = `CASE ${REASONS.map((reason) => `WHEN category.value IN (${reason.codes.map((code) => `'${code}'`).join(",")}) THEN '${reason.label}'`).join(" ")} END`;
const json = (query: string) => `(SELECT COALESCE(json_agg(t),'[]'::json) FROM (${query}) t)`;
const addTo = <T extends { cases: number }>(list: T[], same: (item: T) => boolean, item: T) => {
  const found = list.find(same);
  if (found) found.cases += item.cases; else list.push(item);
};
const biggest = <T extends { cases: number }>(list: T[]) => list.sort((a, b) => b.cases - a.cases);
const topReason = (rows: Row[]) => rows.filter((row) => row.label).sort((a, b) => b.cases - a.cases)[0]?.label ?? null;

export async function listIndustries(sql: Sql, scope: Scope): Promise<IndustryOverview> {
  const { text, params } = scoped(scope);
  const [[found], everywhere] = await Promise.all([
    sql.unsafe<Row[]>(`${text} SELECT
      ${json("SELECT industry, regulator, country_code, MAX(country_name) AS country_name, COUNT(*)::int AS cases, COUNT(*) FILTER (WHERE amount > 0)::int AS priced, COALESCE(SUM(amount),0)::float8 AS amount FROM cases GROUP BY 1,2,3")} AS groups,
      ${json("SELECT basis, COUNT(*)::int AS cases FROM cases GROUP BY 1")} AS basis,
      ${json(`SELECT industry, ${REASON} AS label, COUNT(DISTINCT id)::int AS cases FROM cases CROSS JOIN LATERAL jsonb_array_elements_text(categories) category(value) GROUP BY 1,2`)} AS reasons`, params as any[]),
    sql.unsafe<Row[]>(`SELECT country_code AS code, MAX(country_name) AS name, COUNT(*)::int AS cases FROM ${TABLE} WHERE regulator = ANY($1) GROUP BY 1 ORDER BY 2`, [ASK_REGULATOR_CODES]),
  ]);
  const groups: Row[] = found.groups;
  const total = (names: readonly string[]) => groups.filter((row) => names.includes(row.industry)).reduce((sum, row) => sum + row.cases, 0);
  const rows = INDUSTRIES.map((industry) => {
    const mine = groups.filter((row) => row.industry === industry);
    const countries: Array<{ code: string; name: string; cases: number }> = [];
    const regulators: Array<{ code: string; cases: number }> = [];
    for (const row of mine) {
      addTo(countries, (item) => item.code === row.country_code, { code: row.country_code, name: row.country_name, cases: row.cases });
      addTo(regulators, (item) => item.code === row.regulator, { code: row.regulator, cases: row.cases });
    }
    const sum = (key: string) => mine.reduce((value, row) => value + row[key], 0);
    return {
      industry, cases: sum("cases"), priced: sum("priced"), amount: sum("amount"),
      countries: biggest(countries).slice(0, 3), regulators: biggest(regulators).slice(0, 3),
      reason: topReason(found.reasons.filter((row: Row) => row.industry === industry)),
    };
  }).filter((row) => row.cases > 0);
  return {
    years: scope.years ?? null, country: scope.country ?? null,
    cases: groups.reduce((sum, row) => sum + row.cases, 0),
    rows: biggest(rows),
    unknown: total([UNCLASSIFIED, UNKNOWN_SECTOR]), unspecified: total([UNSPECIFIED]), other: total(["Other industries"]),
    basis: Object.fromEntries(found.basis.map((row: Row) => [row.basis, row.cases])),
    countries: everywhere.map((row) => ({ code: row.code, name: row.name, cases: row.cases })),
  };
}

export async function industryDetail(sql: Sql, industry: string, { country = null, years = null }: Scope): Promise<IndustryDetail> {
  const { text, params } = scoped({ country, years });
  const mine = `cases WHERE industry = $${params.push(industry)}`;
  const [found] = await sql.unsafe<Row[]>(`${text} SELECT
    ${json(`SELECT country_code AS code, MAX(country_name) AS name, COUNT(*)::int AS cases, COUNT(*) FILTER (WHERE amount > 0)::int AS priced, COALESCE(SUM(amount),0)::float8 AS amount, COALESCE(MAX(amount),0)::float8 AS largest FROM ${mine} GROUP BY 1`)} AS countries,
    ${json(`SELECT basis, COUNT(*)::int AS cases FROM ${mine} GROUP BY 1`)} AS basis,
    ${json(`SELECT country_code, ${REASON} AS label, array_agg(DISTINCT id) AS ids FROM (SELECT * FROM ${mine}) picked CROSS JOIN LATERAL jsonb_array_elements_text(categories) category(value) GROUP BY 1,2`)} AS reasons,
    (SELECT percentile_cont(0.5) WITHIN GROUP (ORDER BY amount)::float8 FROM ${mine} AND amount > 0) AS median,
    ARRAY(SELECT id FROM ${mine} AND amount > 0 ORDER BY amount DESC, id LIMIT 8) AS largest`, params as any[]);
  const reasons = (found.reasons as Row[]).filter((row) => row.label).map((row) => ({ ...row, cases: row.ids.length } as Row));
  const totals: Array<{ label: string; cases: number }> = [];
  for (const row of reasons) addTo(totals, (item) => item.label === row.label, { label: row.label, cases: row.cases });
  const countries = biggest((found.countries as Row[]).map((row) => ({
    code: row.code, name: row.name, cases: row.cases, priced: row.priced, amount: row.amount, largest: row.largest,
    reason: topReason(reasons.filter((reason) => reason.country_code === row.code)),
  })));
  const sum = (key: "cases" | "priced" | "amount") => countries.reduce((value, row) => value + row[key], 0);
  const largest = found.largest.length ? await sql.unsafe<Row[]>(`SELECT id, regulator, regulator_full_name, country_code, country_name, firm_individual, firm_category, amount_original, currency, amount_gbp, amount_eur, date_issued, year_issued, month_issued, breach_type, breach_categories, summary, notice_url, source_url, public_case_id AS canonical_case_id, duplicate_count, amount_quality, requires_amount_review, amount_verification_url, source_link_status, source_checked_at FROM ${TABLE} WHERE regulator = ANY($2) AND id = ANY($1) ORDER BY amount_gbp DESC, id`, [found.largest, ASK_REGULATOR_CODES]) : [];
  return {
    industry, country, years, cases: sum("cases"), priced: sum("priced"), amount: sum("amount"), median: found.median,
    withReason: new Set(reasons.flatMap((row) => row.ids)).size,
    basis: Object.fromEntries(found.basis.map((row: Row) => [row.basis, row.cases])),
    countries, reasons: biggest(totals).slice(0, 8),
    largest: largest.map((row) => ({ ...row, notice_url: currentNoticeUrl(row.notice_url), source_url: currentNoticeUrl(row.source_url) })),
  };
}
