/**
 * useUnifiedData Hook
 *
 * Fetches data from the unified API endpoints to support multi-regulator filtering
 * This replaces useFinesData for the multi-regulator dashboard
 */

import { useEffect, useState, useMemo } from "react";
import { fetchUnifiedSearch, type UnifiedSearchResponse } from "../api.js";
import type { FineRecord, StatsResponse } from "../types.js";
import { getRecordSourceStatus } from "../utils/sourceLinks.js";
import { cleanDisplayText } from "../utils/firmName.js";
import { classifyEnforcementOutcome } from "../data/enforcementOutcomes.js";

interface UseUnifiedDataParams {
  regulator: string;
  country: string;
  year?: number | number[];
  sortBy?: "date_issued" | "firm_individual" | "amount_gbp" | "amount_eur";
  order?: "asc" | "desc";
  currency: string;
  /** Server-side search text. Without it only the latest records are loaded, so older firms cannot be found. */
  q?: string;
  /** Server-side breach theme filter ("All" or empty = none). */
  breachCategory?: string;
  /** Server-side sector filter ("All" or empty = none). */
  sector?: string;
  outcome?: string;
  /** Maximum client records to retain; Fines uses a server-paged 100-row window. */
  maximumRecords?: number;
  offset?: number;
}

function toNumber(value: unknown): number {
  if (typeof value === "number") {
    return Number.isFinite(value) ? value : 0;
  }

  if (typeof value === "string") {
    const parsed = Number(value.replace(/,/g, ""));
    return Number.isFinite(parsed) ? parsed : 0;
  }

  const parsed = Number(value ?? 0);
  return Number.isFinite(parsed) ? parsed : 0;
}

function toInteger(value: unknown): number {
  return Math.trunc(toNumber(value));
}

function parseBreachCategories(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value.filter(
      (entry): entry is string => typeof entry === "string" && entry.length > 0,
    );
  }

  if (typeof value === "string") {
    try {
      const parsed = JSON.parse(value);
      if (Array.isArray(parsed)) {
        return parsed.filter(
          (entry): entry is string =>
            typeof entry === "string" && entry.length > 0,
        );
      }
    } catch {
      return value ? [value] : [];
    }
  }

  return [];
}

// Transform unified API response to match FineRecord interface
export function transformUnifiedRecord(
  record: UnifiedSearchResponse["results"][0],
  currency: string,
): FineRecord {
  const amountGbp = toNumber(record.amount_gbp);
  const amountEur = toNumber(record.amount_eur);
  const amountRequiresReview = Boolean(record.requires_amount_review);
  const safeAmountGbp = amountRequiresReview ? 0 : amountGbp;
  const safeAmountEur = amountRequiresReview ? 0 : amountEur;
  const outcome = record.recordClass
    ? {
        recordClass: record.recordClass,
        outcomeTypes: record.outcomeTypes ?? [],
        primaryOutcome: record.primaryOutcome ?? null,
        monetaryPenaltyStatus: record.monetaryPenaltyStatus ?? "unknown" as const,
        publicationType: record.publicationType ?? "other" as const,
        proceduralStatus: record.proceduralStatus ?? "unknown" as const,
        classificationVersion: record.classificationVersion ?? "unknown",
        matchReasons: record.outcomeMatchReasons ?? [],
      }
    : classifyEnforcementOutcome({
        amountOriginal: record.amount_original,
        amountGbp: record.amount_gbp,
        amountEur: record.amount_eur,
        requiresAmountReview: amountRequiresReview,
        amountQuality: record.amount_quality,
        breachType: record.breach_type,
        breachCategories: record.breach_categories,
        summary: record.summary,
        noticeUrl: record.notice_url,
        sourceUrl: record.source_url,
      });

  return {
    id: record.id,
    canonical_case_id: record.canonical_case_id || record.id,
    canonical_case_path: record.canonical_case_path || undefined,
    fine_reference: record.canonical_case_id || record.id,
    firm_individual: record.firm_individual,
    firm_category: record.firm_category || "",
    amount: currency === "EUR" ? safeAmountEur : safeAmountGbp,
    date_issued: record.date_issued,
    year_issued: toInteger(record.year_issued),
    month_issued: toInteger(record.month_issued),
    breach_type: record.breach_type,
    breach_categories: parseBreachCategories(record.breach_categories),
    // Scraped summaries carry raw HTML entities ("&copy", "&amp;"), which
    // React escapes and renders literally. Clean once here, at the single
    // boundary every client surface reads through, rather than at each of the
    // ~15 places a summary is displayed.
    summary: cleanDisplayText(record.summary),
    final_notice_url: record.notice_url,
    source_url: record.source_url,
    listing_url: record.listing_url || record.source_url,
    detail_url: record.detail_url || record.notice_url,
    official_publication_url: record.official_publication_url || null,
    source_link_status:
      record.source_link_status ||
      getRecordSourceStatus({
        regulator: record.regulator,
        final_notice_url: record.notice_url,
        source_url: record.source_url,
        listing_url: record.listing_url || record.source_url,
        detail_url: record.detail_url || record.notice_url,
        official_publication_url: record.official_publication_url || null,
        source_link_status: null,
        source_link_label: record.source_link_label || null,
      }),
    source_link_label: record.source_link_label || null,
    duplicate_count: toInteger(record.duplicate_count),
    amount_quality: record.amount_quality || "reported",
    requires_amount_review: amountRequiresReview,
    amount_disclosed:
      outcome.monetaryPenaltyStatus === "disclosed",
    record_class: outcome.recordClass,
    outcome_types: outcome.outcomeTypes,
    primary_outcome: outcome.primaryOutcome,
    monetary_penalty_status: outcome.monetaryPenaltyStatus,
    publication_type: outcome.publicationType,
    procedural_status: outcome.proceduralStatus,
    outcome_classification_version: outcome.classificationVersion,
    outcome_match_reasons: outcome.matchReasons,
    amount_verification_url: record.amount_verification_url || null,
    amount_override_reason: record.amount_override_reason || null,
    source_checked_at: record.source_checked_at || null,
    source_http_status:
      record.source_http_status == null ? null : toInteger(record.source_http_status),
    source_official_domain_match: record.source_official_domain_match ?? null,
    source_content_hash: record.source_content_hash || null,
    control_matches: record.control_matches ?? [],
    created_at: record.created_at,
    updated_at: record.created_at,
    // Add unified-specific fields
    regulator: record.regulator,
    regulator_full_name: record.regulator_full_name,
    country_code: record.country_code,
    country_name: record.country_name,
    amount_eur: safeAmountEur,
    amount_gbp: safeAmountGbp,
  };
}

function buildStats(records: FineRecord[]): StatsResponse["data"] {
  if (!records.length) {
    return {
      totalFines: 0,
      totalAmount: 0,
      avgAmount: 0,
      maxFine: 0,
      maxFirmName: null,
      dominantBreach: null,
    };
  }

  let totalAmount = 0;
  let maxFine = 0;
  let maxFirmName: string | null = null;
  const breachCounts = new Map<string, number>();

  let disclosedMonetaryCount = 0;
  records.forEach((record) => {
    totalAmount += record.amount;
    if (record.monetary_penalty_status === "disclosed") disclosedMonetaryCount += 1;

    if (record.amount > maxFine) {
      maxFine = record.amount;
      maxFirmName = record.firm_individual;
    }

    const labels = record.breach_categories?.length
      ? record.breach_categories
      : record.breach_type
        ? [record.breach_type]
        : [];
    labels.forEach((label: string) => {
      breachCounts.set(label, (breachCounts.get(label) ?? 0) + 1);
    });
  });

  const dominantBreach =
    Array.from(breachCounts.entries()).sort((a, b) => b[1] - a[1])[0]?.[0] ??
    null;

  return {
    totalFines: records.length,
    totalAmount,
    avgAmount: disclosedMonetaryCount > 0 ? totalAmount / disclosedMonetaryCount : 0,
    maxFine,
    maxFirmName,
    dominantBreach,
  };
}

/**
 * One page of the paged search, retried before it is allowed to fail.
 *
 * Each page is retried before it is allowed to fail, and callers use a bounded
 * worker pool so a large result set does not create a request burst that
 * exhausts the database behind the serverless search endpoint.
 *
 * Two retries with a short backoff. Failing after that still surfaces the
 * error: a partial record set must not be presented as a complete one, because
 * the totals and charts built from it would silently understate.
 */
export async function fetchPage(
  offset: number,
  limit: number,
  searchParams: Parameters<typeof fetchUnifiedSearch>[0],
): Promise<UnifiedSearchResponse> {
  let lastError: unknown;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      return await fetchUnifiedSearch({ ...searchParams, limit, offset });
    } catch (error) {
      lastError = error;
      if (attempt < 2) {
        await new Promise((resolve) => setTimeout(resolve, 250 * 2 ** attempt));
      }
    }
  }
  throw lastError;
}

export async function fetchPages(
  offsets: number[],
  limit: number,
  searchParams: Parameters<typeof fetchUnifiedSearch>[0],
  concurrency = 2,
): Promise<UnifiedSearchResponse[]> {
  if (!offsets.length) return [];

  const pages = new Array<UnifiedSearchResponse>(offsets.length);
  let nextIndex = 0;
  const workerCount = Math.min(Math.max(1, Math.floor(concurrency)), offsets.length);

  await Promise.all(Array.from({ length: workerCount }, async () => {
    while (nextIndex < offsets.length) {
      const index = nextIndex;
      nextIndex += 1;
      pages[index] = await fetchPage(offsets[index], limit, searchParams);
    }
  }));

  return pages;
}

export function useUnifiedData({
  regulator,
  country,
  year,
  currency,
  q,
  breachCategory,
  sector,
  outcome,
  maximumRecords = 5000,
  sortBy = "date_issued",
  order = "desc",
  offset = 0,
}: UseUnifiedDataParams, enabled = true) {
  const [fines, setFines] = useState<FineRecord[]>([]);
  const [stats, setStats] = useState<StatsResponse["data"] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Memoize search params to avoid unnecessary refetches
  const searchParams = useMemo(
    () => ({
      regulator: regulator !== "All" ? regulator : undefined,
      country: country !== "All" ? country : undefined,
      year: year !== 0 ? year : undefined,
      currency,
      q: q?.trim() ? q.trim() : undefined,
      breachCategory: breachCategory && breachCategory !== "All" ? breachCategory : undefined,
      sector: sector && sector !== "All" ? sector : undefined,
      outcome: outcome && outcome !== "All" ? outcome : undefined,
      limit: 500,
      offset,
      sortBy,
      order,
    }),
    [regulator, country, year, currency, q, breachCategory, sector, outcome, offset, sortBy, order],
  );

  const [total, setTotal] = useState(0);

  useEffect(() => {
    if (!enabled) return;
    let mounted = true;

    async function load() {
      setLoading(true);
      setError(null);

      try {
        const pageLimit = Math.min(500, maximumRecords);

        // The production search API caps a response at 500 records. Page through
        // the public working set so charts do not accidentally describe only the
        // newest page as an all-time total.
        //
        // This used to be a `while (hasMore)` loop that awaited each page before
        // requesting the next. On /fines that is ten round-trips end to end —
        // about 4.9s measured against production — and since the page renders
        // nothing until the last one lands, it was the whole first paint.
        //
        // The first response carries `pagination.total`, so after one round-trip
        // we know exactly how many more pages exist and can ask for them at
        // once. A two-worker pool preserves the faster load without opening a
        // connection-sized request burst when several pages are mounted at once.
        const firstPage = await fetchPage(offset, pageLimit, searchParams);

        const wanted = Math.min(maximumRecords, Math.max(0, firstPage.pagination.total - offset));
        const remainingOffsets: number[] = [];
        if (maximumRecords > pageLimit) {
          for (let nextOffset = offset + firstPage.results.length; nextOffset < offset + wanted; nextOffset += pageLimit) {
            remainingOffsets.push(nextOffset);
          }
        }

        const remainingPages = await fetchPages(remainingOffsets, pageLimit, searchParams);

        // Concatenated by offset, not by completion order, so the date_issued
        // sort the API applied survives the parallelism.
        const unifiedRecords: UnifiedSearchResponse["results"] = [
          ...firstPage.results,
          ...remainingPages.flatMap((page) => page.results),
        ];

        if (!mounted) return;

        const transformedFines = unifiedRecords.map(
          (record: UnifiedSearchResponse["results"][number]) =>
            transformUnifiedRecord(record, currency),
        );

        setFines(transformedFines);
        setStats(buildStats(transformedFines));
        setTotal(firstPage.pagination.total);
      } catch (err) {
        console.error("Unified data fetch error:", err);
        if (mounted) {
          setError("Unable to load regulatory data. Please try again.");
        }
      } finally {
        if (mounted) {
          setLoading(false);
        }
      }
    }

    load();

    return () => {
      mounted = false;
    };
  }, [searchParams, currency, maximumRecords, offset, enabled]);

  return { fines, stats, loading, error, total };
}
