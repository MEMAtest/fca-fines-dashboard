import { useEffect, useRef, useState } from "react";
import { useNavigationType, useSearchParams, type NavigationType } from "react-router-dom";
import { fetchSearchCorrection, fetchUnifiedSearch } from "../../api.js";
import { getCountryByIso2 } from "../../data/countries.js";
import { resolveControlQuery } from "../../data/controlTaxonomy.js";
import { transformUnifiedRecord } from "../../hooks/useUnifiedData.js";
import type { FineRecord } from "../../types.js";

export const PAGE_SIZE = 20;
const CORRECTION_CACHE_LIMIT = 32;

export function rememberCorrection(
  cache: Map<string, string>,
  scope: string,
  correctedQuery: string,
) {
  cache.delete(scope);
  cache.set(scope, correctedQuery);
  while (cache.size > CORRECTION_CACHE_LIMIT) {
    const oldestScope = cache.keys().next().value;
    if (oldestScope === undefined) break;
    cache.delete(oldestScope);
  }
}

function describeCorrection(query: string, correctedQuery: string, correctedTotal: number) {
  return correctedTotal > 0
    ? `No exact results for “${query}”. Showing results for “${correctedQuery}”.`
    : `No exact results for “${query}”; corrected search “${correctedQuery}” also found no results.`;
}

function numberParam(value: string | null) {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : undefined;
}

export function shouldAdoptLocationSearchParams(
  pendingParams: URLSearchParams,
  previousLocationSearch: string,
  navigationType: NavigationType,
) {
  return navigationType !== "REPLACE" || pendingParams.toString() === previousLocationSearch;
}

export function describeResolvedScope(scope: NonNullable<Awaited<ReturnType<typeof fetchUnifiedSearch>>["resolvedScope"]>) {
  const countries = scope.countryCodes?.length
    ? scope.countryCodes.map((code) => getCountryByIso2(code)?.name ?? code).join(", ")
    : "All countries";
  const regulators = scope.regulatorSource === "live_default"
    ? "all regulators"
    : scope.regulatorCodes.length <= 3
      ? scope.regulatorCodes.join(", ") || "no regulators"
      : `${scope.regulatorCodes.length} selected regulators`;
  const countrySource = scope.countrySource === "query_hint" ? " (from search)" : "";
  const parts = [`${countries}${countrySource}`, regulators];
  if (scope.yearSource === "query_hint" && scope.year) parts.push(`${scope.year} (from search)`);
  if (scope.finesOnly) parts.push("Fines only");
  return parts.join(" · ");
}

/** Every filter the Explorer offers lives in the URL. This reads them and loads the matching cases. */
export function useExplorerSearch() {
  const [searchParams, setSearchParams] = useSearchParams();
  const navigationType = useNavigationType();
  const [records, setRecords] = useState<FineRecord[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [correctionNotice, setCorrectionNotice] = useState<string | null>(null);
  const [correctionWarning, setCorrectionWarning] = useState<string | null>(null);
  const [controlIndexing, setControlIndexing] = useState<Awaited<ReturnType<typeof fetchUnifiedSearch>>["indexing"]>();
  const [resolvedScope, setResolvedScope] = useState<Awaited<ReturnType<typeof fetchUnifiedSearch>>["resolvedScope"]>();
  const [attempt, setAttempt] = useState(0);
  const correctionCacheRef = useRef(new Map<string, string>());

  const q = searchParams.get("q") || "";
  const regulator = searchParams.get("regulator") || "";
  const country = searchParams.get("country") || "";
  const countryScope = searchParams.get("countryScope") || "";
  const selectedRegulators = regulator.split(",").filter(Boolean);
  const parsedControlIntent = resolveControlQuery(q);
  const selectedControlCodes = [...new Set([
    ...(searchParams.get("control") || "").split(",").filter(Boolean),
    ...(parsedControlIntent?.controls ?? []),
  ])];
  const hasActiveFilters = ["q", "control", "finesOnly", "regulator", "country", "year", "month", "theme", "sector", "minAmount", "maxAmount"]
    .some((key) => Boolean(searchParams.get(key))) || countryScope === "worldwide";
  const finesOnly = searchParams.get("finesOnly") === "1" || Boolean(parsedControlIntent?.finesOnly);
  const year = numberParam(searchParams.get("year"));
  // A month only means something inside one year.
  const monthParam = numberParam(searchParams.get("month"));
  const month = year && monthParam && monthParam <= 12 ? Math.trunc(monthParam) : undefined;
  const breachCategory = searchParams.get("theme") || "";
  const sector = searchParams.get("sector") || "";
  const minAmount = numberParam(searchParams.get("minAmount"));
  const maxAmount = numberParam(searchParams.get("maxAmount"));
  const sortBy = searchParams.get("sort") || (q.trim() ? "relevance" : "date_issued");
  const order = searchParams.get("order") === "asc" ? "asc" : "desc";
  const page = Math.max(1, Number(searchParams.get("page") || 1));
  const pendingParamsRef = useRef(searchParams);
  const lastObservedParamsRef = useRef(searchParams.toString());
  useEffect(() => {
    const serializedParams = searchParams.toString();
    const previousSerializedParams = lastObservedParamsRef.current;

    // Our replace navigations can commit out of order while a burst is still
    // being applied. Do not let an older intermediate commit roll the
    // accumulator back over newer filter changes. A browser history traversal
    // (POP), or a regular route push, is external to this accumulator and must
    // always re-seed it from the URL.
    if (shouldAdoptLocationSearchParams(
      pendingParamsRef.current,
      previousSerializedParams,
      navigationType,
    )) {
      pendingParamsRef.current = new URLSearchParams(searchParams);
    }

    lastObservedParamsRef.current = serializedParams;
  }, [navigationType, searchParams]);

  /**
   * Apply filter changes to the URL, which is the single source of truth here.
   *
   * Two earlier versions of this both lost filters. The first built `next` from
   * the `searchParams` captured in the render closure, so two changes made
   * before a re-render started from the same snapshot and the second dropped
   * the first. Switching to setSearchParams' updater form fixed that between
   * renders but not within one: unlike a useState reducer, the updater is
   * handed the params parsed from the current location, and the location does
   * not change until the navigation commits. Two calls in the same tick are
   * therefore still handed the same base, which is why setting a minimum and a
   * maximum amount in quick succession could leave only the minimum while the
   * maximum input still showed its value.
   *
   * The accumulator closes that: each call starts from the last value this
   * component produced, so a burst composes instead of competing. It is
   * re-seeded from the real params whenever they change, so a back button or
   * an external navigation is never overwritten by a stale local copy.
   */
  const update = (changes: Record<string, string | number | null | undefined>) => {
    setSearchParams(() => {
      const next = new URLSearchParams(pendingParamsRef.current);
      for (const [key, value] of Object.entries(changes)) {
        if (value == null || value === "" || value === 0) next.delete(key);
        else next.set(key, String(value));
      }
      if (!("page" in changes)) next.delete("page");
      pendingParamsRef.current = next;
      return next;
      // Moving to another page of results is a step the back button should undo.
    }, { replace: !("page" in changes) });
  };

  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    setCorrectionWarning(null);
    setResolvedScope(undefined);
    const params = {
      regulator: regulator || undefined,
      country: country || undefined,
      countryScope: countryScope === "worldwide" ? "worldwide" as const : undefined,
      year,
      month,
      breachCategory: breachCategory || undefined,
      sector: sector || undefined,
      minAmount,
      maxAmount,
      sortBy,
      order,
      currency: "GBP",
      control: selectedControlCodes.length ? selectedControlCodes : undefined,
      finesOnly: finesOnly || undefined,
      limit: PAGE_SIZE,
      offset: (page - 1) * PAGE_SIZE,
    };
    const correctionScope = JSON.stringify([
      q.trim(), selectedControlCodes, finesOnly, regulator, country, countryScope, year, month, breachCategory, sector, minAmount, maxAmount, sortBy, order,
    ]);
    const cachedCorrection = q.trim() ? correctionCacheRef.current.get(correctionScope) : undefined;
    setCorrectionNotice(null);

    const showResponse = (response: Awaited<ReturnType<typeof fetchUnifiedSearch>>) => {
      setRecords(response.results.map((record) => transformUnifiedRecord(record, "GBP")));
      setTotal(response.pagination.total);
      setControlIndexing(response.indexing);
      setResolvedScope(response.resolvedScope);
    };
    const load = async () => {
      try {
        let response = await fetchUnifiedSearch({ ...params, q: cachedCorrection ?? q, signal: controller.signal });
        if (active && cachedCorrection) {
          setCorrectionNotice(describeCorrection(q, cachedCorrection, response.pagination.total));
        }
        if (active && !cachedCorrection && q.trim() && !selectedControlCodes.length && response.pagination.total === 0) {
          try {
            const correction = await fetchSearchCorrection({
              q,
              regulator: regulator || undefined,
              year,
              signal: controller.signal,
            });
            if (!active || controller.signal.aborted) return;
            const correctedQuery = correction.metadata?.correction?.correctedQuery?.trim();
            if (correctedQuery && correctedQuery.toLocaleLowerCase() !== q.trim().toLocaleLowerCase()) {
              response = await fetchUnifiedSearch({ ...params, q: correctedQuery, signal: controller.signal });
              if (!active) return;
              rememberCorrection(correctionCacheRef.current, correctionScope, correctedQuery);
              setCorrectionNotice(describeCorrection(q, correctedQuery, response.pagination.total));
            }
          } catch {
            if (!active || controller.signal.aborted) return;
            setCorrectionWarning("The exact query returned no results, and a corrected search could not be completed.");
          }
        }
        if (active) showResponse(response);
      } catch {
        if (active && !controller.signal.aborted) setError("The enforcement evidence set could not be loaded.");
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    return () => {
      active = false;
      controller.abort();
    };
  }, [breachCategory, country, countryScope, finesOnly, maxAmount, minAmount, month, order, page, q, regulator, sector, selectedControlCodes.join(","), sortBy, year, attempt]);

  return {
    q, regulator, country, countryScope, selectedRegulators, parsedControlIntent, selectedControlCodes,
    hasActiveFilters, finesOnly, year, month, breachCategory, sector, minAmount, maxAmount, sortBy, order, page,
    records, total, loading, error, correctionNotice, correctionWarning, controlIndexing, resolvedScope,
    update, retry: () => setAttempt((value) => value + 1),
  };
}

export type ExplorerSearch = ReturnType<typeof useExplorerSearch>;
