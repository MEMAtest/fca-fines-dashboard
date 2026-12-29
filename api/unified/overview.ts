import { sectorSql } from "../../server/services/sectorSql.js";
import type { VercelRequest, VercelResponse } from "@vercel/node";
import postgres from "postgres";
import { displayPartyName } from "../../src/utils/firmName.js";
import { currentNoticeUrl } from "../../src/utils/sourceLinks.js";
import { buildServerlessPostgresOptions, resolveConnectionString } from "../../server/db.js";
import { PUBLIC_REGULATOR_CODES } from "../../src/data/regulatorCoverage.js";
import { buildOverviewFilter, categoryExpression } from "../../server/services/overviewFilter.js";
import { outcomeCondition } from "../../server/services/outcomeIndex.js";

const databaseUrl = resolveConnectionString() || "";
// Three at a time: these figures are nine separate counts, and in single file a first visitor waited for all of them.
const sql = postgres(databaseUrl, { ...buildServerlessPostgresOptions(databaseUrl), max: 3 });

function number(value: unknown) {
  const parsed = Number(value ?? 0);
  return Number.isFinite(parsed) ? parsed : 0;
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, OPTIONS");
  // The full-record figures take about 7 seconds to work out. Serve the last answer
  // at once and refresh behind it, so nobody waits after a quiet spell.
  res.setHeader("Cache-Control", "public, s-maxage=300, stale-while-revalidate=86400");
  if (req.method === "OPTIONS") return res.status(200).end();
  if (req.method !== "GET") return res.status(405).json({ error: "Method not allowed" });

  try {
    const { regulator, country, year, month, breachCategory, sector, q, outcome, currency = "GBP" } = req.query as Record<string, string>;
    const includeSourceCheck = (req.query as Record<string, string>).includeSourceCheck !== "false";
    const amountColumn = currency === "EUR" ? "amount_eur" : "amount_gbp";
    const trustedAmount = `CASE WHEN requires_amount_review THEN NULL ELSE ${amountColumn} END`;
    const trustedFineAmount = `CASE WHEN fines.requires_amount_review THEN NULL ELSE fines.${amountColumn} END`;
    const { conditions, params, countries } = buildOverviewFilter(
      req.query as Record<string, string>,
      await outcomeCondition(outcome, (text, values) => sql.unsafe(text, values as any[])),
    );
    const where = `WHERE ${conditions.join(" AND ")}`;
    const prioritizedThemes = breachCategory?.split(",").map((value) => value.trim()).filter(Boolean) ?? [];
    const themeOrder = prioritizedThemes.length
      ? `ORDER BY (category.value = ANY($${params.length + 1}::text[])) DESC, amount DESC`
      : "ORDER BY amount DESC";
    const themeParams = prioritizedThemes.length ? [...params, prioritizedThemes] : params;
    // Keep alternatives available when a theme or sector is already selected.
    const facetCodes = regulator ? regulator.split(",").map(code => code.trim()).filter(Boolean) : PUBLIC_REGULATOR_CODES;
    const facetWhere = "facet_rows.regulator = ANY($1)" + (countries.length > 1 ? " AND facet_rows.country_code = ANY($2::text[])" : country ? " AND facet_rows.country_code = $2" : "");
    // With only a regulator or country chosen, the theme and sector lists are already the full choice.
    const everyFacetInView = ![year, month, breachCategory, sector, q, outcome].some((value) => value?.trim());
    const facetParams = countries.length > 1 ? [facetCodes, countries] : country ? [facetCodes, country] : [facetCodes];

    const [summary, byYear, byMonth, byRegulator, byTheme, bySector, byFirm, filterFacets, largestActions] = await Promise.all([
      sql.unsafe(`SELECT COUNT(*)::int AS count, COUNT(${trustedAmount})::int AS disclosed_amount_count, COUNT(*) FILTER (WHERE requires_amount_review)::int AS amount_review_count, COALESCE(SUM(duplicate_count - 1),0)::int AS collapsed_source_rows, COUNT(*) FILTER (WHERE amount_quality IN ('verified_override','derived_explicit'))::int AS assessed_amount_count, COALESCE(SUM(${trustedAmount}),0)::numeric AS total, COALESCE(AVG(${trustedAmount}),0)::numeric AS average, COALESCE(PERCENTILE_CONT(0.5) WITHIN GROUP (ORDER BY ${trustedAmount}) FILTER (WHERE ${trustedAmount} > 0),0)::numeric AS median, COALESCE(PERCENTILE_CONT(0.75) WITHIN GROUP (ORDER BY ${trustedAmount}),0)::numeric AS p75, COALESCE(MAX(${trustedAmount}),0)::numeric AS largest, (ARRAY_AGG(firm_individual ORDER BY ${trustedAmount} DESC NULLS LAST))[1] AS largest_firm, (ARRAY_AGG(firm_category ORDER BY ${trustedAmount} DESC NULLS LAST))[1] AS largest_firm_category, (ARRAY_AGG(breach_type ORDER BY ${trustedAmount} DESC NULLS LAST))[1] AS largest_breach_type, COALESCE((SELECT SUM(ordered.amount) FROM (SELECT ${trustedAmount} AS amount FROM public.all_regulatory_fines_trusted ${where} ORDER BY amount DESC NULLS LAST LIMIT 10) ordered),0)::numeric AS top_ten_total, COUNT(*) FILTER (WHERE ${trustedAmount} IS NULL OR ${trustedAmount} <= 0)::int AS bucket_unknown, COUNT(*) FILTER (WHERE ${trustedAmount} > 0 AND ${trustedAmount} <= 100000)::int AS bucket_under_100k, COUNT(*) FILTER (WHERE ${trustedAmount} > 100000 AND ${trustedAmount} <= 1000000)::int AS bucket_100k_1m, COUNT(*) FILTER (WHERE ${trustedAmount} > 1000000 AND ${trustedAmount} <= 10000000)::int AS bucket_1m_10m, COUNT(*) FILTER (WHERE ${trustedAmount} > 10000000 AND ${trustedAmount} <= 100000000)::int AS bucket_10m_100m, COUNT(*) FILTER (WHERE ${trustedAmount} > 100000000)::int AS bucket_100m_plus, COUNT(DISTINCT firm_individual) FILTER (WHERE firm_category IS DISTINCT FROM 'Unnamed party' AND firm_individual !~* '^unnamed ')::int AS affected_firms, COUNT(DISTINCT country_code)::int AS countries, COUNT(DISTINCT regulator)::int AS regulators_in_view, MAX(date_issued) AS latest_date, MAX(created_at) AS latest_ingestion_at${includeSourceCheck ? ", MAX(source_checked_at) AS latest_source_check_at" : ""} FROM public.all_regulatory_fines_trusted ${where}`, params),
      sql.unsafe(`SELECT year_issued AS year, COUNT(*)::int AS count, COALESCE(SUM(${trustedAmount}),0)::numeric AS amount FROM public.all_regulatory_fines_trusted ${where} GROUP BY year_issued ORDER BY year_issued`, params),
      sql.unsafe(`SELECT year_issued AS year, month_issued AS month, COUNT(*)::int AS count, COALESCE(SUM(${trustedAmount}),0)::numeric AS amount FROM public.all_regulatory_fines_trusted ${where} GROUP BY year_issued, month_issued ORDER BY year_issued, month_issued`, params),
      sql.unsafe(`SELECT regulator AS label, COUNT(*)::int AS count, COALESCE(SUM(${trustedAmount}),0)::numeric AS amount FROM public.all_regulatory_fines_trusted ${where} GROUP BY regulator ORDER BY amount DESC`, params),
      sql.unsafe(`SELECT category.value AS label, COUNT(DISTINCT fines.id)::int AS count, COALESCE(SUM(${trustedFineAmount}),0)::numeric AS amount FROM public.all_regulatory_fines_trusted fines CROSS JOIN LATERAL jsonb_array_elements_text(${categoryExpression}) category(value) ${where} GROUP BY category.value ${themeOrder}${everyFacetInView ? "" : " LIMIT 60"}`, themeParams),
      sql.unsafe(`SELECT ${sectorSql} AS label, COUNT(*)::int AS count, COALESCE(SUM(${trustedAmount}),0)::numeric AS amount FROM public.all_regulatory_fines_trusted ${where} GROUP BY 1 ORDER BY amount DESC`, params),
      sql.unsafe(`SELECT MAX(firm_individual) AS label, COUNT(*)::int AS count, COALESCE(SUM(${trustedAmount}),0)::numeric AS amount FROM public.all_regulatory_fines_trusted ${where} AND firm_category IS DISTINCT FROM 'Unnamed party' GROUP BY lower(trim(firm_individual)) ORDER BY amount DESC LIMIT 20`, params),
      everyFacetInView ? null : sql.unsafe(`SELECT ARRAY(SELECT DISTINCT category.value FROM public.all_regulatory_fines_trusted AS facet_rows CROSS JOIN LATERAL jsonb_array_elements_text(COALESCE(CASE WHEN jsonb_typeof(facet_rows.breach_categories) = 'string' THEN (facet_rows.breach_categories #>> '{}')::jsonb ELSE facet_rows.breach_categories END, jsonb_build_array(COALESCE(facet_rows.breach_type, 'Other / not classified')))) AS category(value) WHERE ${facetWhere} ORDER BY category.value) AS themes, ARRAY(SELECT DISTINCT ${sectorSql} FROM public.all_regulatory_fines_trusted AS facet_rows WHERE ${facetWhere} ORDER BY 1) AS sectors`, facetParams),
      sql.unsafe(`SELECT id, regulator, regulator_full_name, country_code, country_name, firm_individual, firm_category, amount_original, currency, amount_gbp, amount_eur, date_issued, year_issued, month_issued, breach_type, breach_categories, summary, notice_url, source_url, public_case_id AS canonical_case_id, duplicate_count, amount_quality, requires_amount_review, amount_verification_url, amount_override_reason, source_link_status, source_checked_at, source_http_status, source_official_domain_match, source_content_hash, created_at FROM public.all_regulatory_fines_trusted ${where} AND ${trustedAmount} > 0 ORDER BY ${trustedAmount} DESC, public_case_id ASC, id ASC LIMIT 10`, params),
    ]);

    const total = number(summary[0]?.total);
    const names = (rows: Record<string, unknown>[]) => rows.map((row) => String(row.label)).sort((a, b) => a.localeCompare(b, "en"));
    const mapBreakdown = (rows: Record<string, unknown>[]) => rows.map((row) => ({ label: String(row.label ?? "Other"), count: number(row.count), amount: number(row.amount), share: total ? (number(row.amount) / total) * 100 : 0 }));
    return res.status(200).json({
      metrics: {
        count: number(summary[0]?.count),
        total,
        average: number(summary[0]?.average),
        median: number(summary[0]?.median),
        p75: number(summary[0]?.p75),
        topTenConcentration: total ? (number(summary[0]?.top_ten_total) / total) * 100 : 0,
        largest: number(summary[0]?.largest),
        largestFirm: displayPartyName(summary[0]?.largest_firm, summary[0]?.largest_firm_category, summary[0]?.largest_breach_type).name,
        affectedFirms: number(summary[0]?.affected_firms),
        countries: number(summary[0]?.countries),
        regulatorsInView: number(summary[0]?.regulators_in_view),
        latestDate: summary[0]?.latest_date ?? null,
        disclosedAmountCount: number(summary[0]?.disclosed_amount_count),
        collapsedSourceRows: number(summary[0]?.collapsed_source_rows),
        assessedAmountCount: number(summary[0]?.assessed_amount_count),
        amountReviewCount: number(summary[0]?.amount_review_count),
        latestIngestionAt: summary[0]?.latest_ingestion_at ?? null,
        ...(includeSourceCheck ? { latestSourceCheckAt: summary[0]?.latest_source_check_at ?? null } : {}),
      },
      yearly: byYear.map((row) => ({ key: String(row.year), label: String(row.year), year: number(row.year), count: number(row.count), amount: number(row.amount) })),
      monthly: byMonth.map((row) => ({ key: `${row.year}-${String(row.month).padStart(2,"0")}`, label: new Intl.DateTimeFormat("en-GB",{month:"short",year:"2-digit"}).format(new Date(number(row.year), number(row.month)-1, 1)), year: number(row.year), month: number(row.month), count: number(row.count), amount: number(row.amount) })),
      themes: mapBreakdown(byTheme.slice(0, 60)),
      regulators: mapBreakdown(byRegulator),
      sectors: mapBreakdown(bySector),
      firms: mapBreakdown(byFirm),
      distribution: [
        { key: "unknown", label: "Non-monetary / undisclosed", count: number(summary[0]?.bucket_unknown) },
        { key: "under_100k", label: "Under £100k", count: number(summary[0]?.bucket_under_100k) },
        { key: "100k_1m", label: "£100k to £1m", count: number(summary[0]?.bucket_100k_1m) },
        { key: "1m_10m", label: "£1m to £10m", count: number(summary[0]?.bucket_1m_10m) },
        { key: "10m_100m", label: "£10m to £100m", count: number(summary[0]?.bucket_10m_100m) },
        { key: "100m_plus", label: "£100m+", count: number(summary[0]?.bucket_100m_plus) },
      ],
      availableThemes: everyFacetInView ? names(byTheme) : Array.isArray(filterFacets?.[0]?.themes) ? filterFacets[0].themes.map(String) : [],
      availableSectors: everyFacetInView ? names(bySector) : Array.isArray(filterFacets?.[0]?.sectors) ? filterFacets[0].sectors.map(String) : [],
      largestActions: largestActions.map(row => ({
        ...row, notice_url: currentNoticeUrl(row.notice_url), source_url: currentNoticeUrl(row.source_url),
      })),
      filters: {
        regulator: regulator ? regulator.split(",").map((value) => value.trim()).filter(Boolean) : null,
        country: country || null,
        year: year ? year.split(",").map(Number).filter(Number.isInteger) : null,
        breachCategory: breachCategory ? breachCategory.split(",").map((value) => value.trim()).filter(Boolean) : null,
        sector: sector || null,
        outcome: outcome || null,
        q: q || null,
        currency,
      },
    });
  } catch (error) {
    console.error("Unified overview error:", error instanceof Error ? error.message : error);
    return res.status(500).json({ error: "Failed to retrieve the workspace overview" });
  }
}
