import type { VercelRequest, VercelResponse } from "@vercel/node";
import postgres from "postgres";
import { buildServerlessPostgresOptions, resolveConnectionString } from "../../server/db.js";
import { activityPeriod } from "../../server/services/activityPeriod.js";
import { buildOverviewFilter, categoryExpression } from "../../server/services/overviewFilter.js";
import { outcomeCondition } from "../../server/services/outcomeIndex.js";
import { sectorSql } from "../../server/services/sectorSql.js";
import { themeGroupSql } from "../../server/services/themeGroupSql.js";
import { currentNoticeUrl } from "../../src/utils/sourceLinks.js";

const databaseUrl = resolveConnectionString() || "";
const sql = postgres(databaseUrl, buildServerlessPostgresOptions(databaseUrl));

const TABLE = "public.all_regulatory_fines_trusted";
const AMOUNT = "CASE WHEN requires_amount_review THEN NULL ELSE amount_gbp END";

/** What happened in a period, split by subject and sector, with the same period a year earlier. Amounts in GBP. */
export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, OPTIONS");
  res.setHeader("Cache-Control", "public, s-maxage=300, stale-while-revalidate=86400");
  if (req.method === "OPTIONS") return res.status(200).end();
  if (req.method !== "GET") return res.status(405).json({ error: "Method not allowed" });

  try {
    const query = req.query as Record<string, string>;
    const years = [...new Set((query.year ?? "").split(",").map(Number).filter((year) => Number.isInteger(year) && year > 1900))];
    const period = activityPeriod(years, new Date());
    // The dates below stand in for the year, except when picking separate years out of a longer span.
    const filter = buildOverviewFilter(
      { ...query, year: years.length > 1 ? query.year : undefined, month: undefined },
      await outcomeCondition(query.outcome, (text, values) => sql.unsafe(text, values as any[])),
    );
    const params = [...filter.params, period.from, period.to];
    const scope = filter.conditions.join(" AND ");
    const from = `$${params.length - 1}::date`;
    const to = `$${params.length}::date`;
    const current = `${scope} AND date_issued >= ${from} AND date_issued <= ${to}`;
    const bucket = period.grain === "month" ? "to_char(date_issued, 'YYYY-MM')" : "to_char(date_issued, 'YYYY')";

    const [buckets, themes, sectors, regulators, largest, previous] = await Promise.all([
      sql.unsafe(`SELECT ${bucket} AS key, ${themeGroupSql} AS grp, COUNT(*)::int AS count, COUNT(*) FILTER (WHERE ${AMOUNT} > 0)::int AS priced, COALESCE(SUM(${AMOUNT}),0)::numeric AS amount FROM ${TABLE} WHERE ${current} GROUP BY 1, 2 ORDER BY 1`, params),
      sql.unsafe(`SELECT category.value AS label, COUNT(DISTINCT scoped.id)::int AS count, COALESCE(SUM(${AMOUNT}),0)::numeric AS amount FROM (SELECT * FROM ${TABLE} WHERE ${current}) scoped CROSS JOIN LATERAL jsonb_array_elements_text(${categoryExpression}) category(value) GROUP BY 1 ORDER BY 2 DESC LIMIT 60`, params),
      sql.unsafe(`SELECT ${sectorSql} AS label, COUNT(*)::int AS count, COALESCE(SUM(${AMOUNT}),0)::numeric AS amount FROM ${TABLE} WHERE ${current} GROUP BY 1`, params),
      sql.unsafe(`SELECT COUNT(DISTINCT regulator)::int AS count FROM ${TABLE} WHERE ${current}`, params),
      sql.unsafe(`SELECT id, regulator, regulator_full_name, country_code, country_name, firm_individual, firm_category, amount_original, currency, amount_gbp, amount_eur, date_issued, year_issued, month_issued, breach_type, breach_categories, summary, notice_url, source_url, public_case_id AS canonical_case_id, duplicate_count, amount_quality, requires_amount_review, amount_verification_url, amount_override_reason, source_link_status, source_checked_at, source_http_status, source_official_domain_match, source_content_hash, created_at FROM ${TABLE} WHERE ${current} AND ${AMOUNT} > 0 ORDER BY ${AMOUNT} DESC, public_case_id ASC, id ASC LIMIT 10`, params),
      period.previous
        ? sql.unsafe(`SELECT COUNT(*)::int AS count, COALESCE(SUM(${AMOUNT}),0)::numeric AS amount FROM ${TABLE} WHERE ${scope} AND date_issued >= ${from} AND date_issued <= ${to}`, [...filter.params, period.previous.from, period.previous.to])
        : null,
    ]);

    return res.status(200).json({
      period,
      buckets: buckets.map((row) => ({ key: String(row.key), group: String(row.grp), count: Number(row.count), priced: Number(row.priced), amount: Number(row.amount) })),
      themes: themes.map((row) => ({ label: String(row.label), count: Number(row.count), amount: Number(row.amount) })),
      sectors: sectors.map((row) => ({ label: String(row.label), count: Number(row.count), amount: Number(row.amount) })),
      regulators: Number(regulators[0]?.count ?? 0),
      previous: previous ? { count: Number(previous[0]?.count ?? 0), amount: Number(previous[0]?.amount ?? 0) } : null,
      largestActions: largest.map((row) => ({ ...row, notice_url: currentNoticeUrl(row.notice_url), source_url: currentNoticeUrl(row.source_url) })),
    });
  } catch (error) {
    console.error("Unified activity error:", error instanceof Error ? error.message : error);
    return res.status(500).json({ error: "Failed to retrieve recent activity" });
  }
}
