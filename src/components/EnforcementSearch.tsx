/**
 * Enforcement Search Component
 *
 * Hybrid keyword search across all enforcement actions with:
 * - firm, regulator, and breach-theme matching
 * - advanced filters
 * - fallback snippets when highlights are unavailable
 */

import { useCallback, useEffect, useRef, useState } from "react";
import { Search, Filter, X, Calendar, DollarSign, Globe, FileSearch } from "lucide-react";
import { useSearchParams } from "react-router-dom";
import { PUBLIC_REGULATOR_SHELL_ITEMS } from "../data/regulatorShellNav.js";
import { WatchFirmButton } from "./WatchFirmButton.js";
import { buildEvidenceCase } from "../utils/evidenceCase.js";
import { statedOutcome } from "../utils/fineAmountLabel.js";
import { useEvidenceModal } from "./EvidenceModalProvider.js";
import {
  ENFORCEMENT_OUTCOME_LABELS,
  type EnforcementOutcomeType,
  type EnforcementRecordClass,
  type MonetaryPenaltyStatus,
} from "../data/enforcementOutcomes.js";

const SEARCH_CACHE_MAX = 20;
const SEARCH_TIMEOUT_MS = 30_000;
const MAX_QUERY_LENGTH = 500;

function SkeletonCard() {
  return (
    <div
      style={{
        background: "white",
        border: "1px solid #e5e7eb",
        borderRadius: "12px",
        padding: "1.75rem",
        boxShadow: "0 1px 3px rgba(0,0,0,0.1)",
      }}
    >
      {/* Title bar */}
      <div style={{ marginBottom: "1rem" }}>
        <div className="skeleton-shimmer" style={{ height: "1.25rem", width: "55%", borderRadius: "6px", marginBottom: "0.5rem" }} />
        <div style={{ display: "flex", gap: "0.75rem", alignItems: "center" }}>
          <div className="skeleton-shimmer" style={{ height: "1.5rem", width: "3.5rem", borderRadius: "6px" }} />
          <div className="skeleton-shimmer" style={{ height: "0.875rem", width: "5rem", borderRadius: "4px" }} />
          <div className="skeleton-shimmer" style={{ height: "0.875rem", width: "5.5rem", borderRadius: "4px" }} />
        </div>
      </div>
      {/* Breach badge + amount */}
      <div style={{ display: "flex", gap: "1rem", marginBottom: "1rem" }}>
        <div className="skeleton-shimmer" style={{ height: "1.75rem", width: "7rem", borderRadius: "6px" }} />
        <div className="skeleton-shimmer" style={{ height: "1.75rem", width: "4.5rem", borderRadius: "6px" }} />
      </div>
      {/* Snippet lines */}
      <div style={{ padding: "1rem", background: "#f9fafb", borderLeft: "3px solid #e5e7eb", borderRadius: "6px", marginBottom: "1.25rem" }}>
        <div className="skeleton-shimmer" style={{ height: "0.875rem", width: "100%", borderRadius: "4px", marginBottom: "0.5rem" }} />
        <div className="skeleton-shimmer" style={{ height: "0.875rem", width: "92%", borderRadius: "4px", marginBottom: "0.5rem" }} />
        <div className="skeleton-shimmer" style={{ height: "0.875rem", width: "60%", borderRadius: "4px" }} />
      </div>
      {/* Action links */}
      <div style={{ display: "flex", gap: "1rem", paddingTop: "0.75rem", borderTop: "1px solid #f3f4f6" }}>
        <div className="skeleton-shimmer" style={{ height: "0.875rem", width: "5.5rem", borderRadius: "4px" }} />
        <div className="skeleton-shimmer" style={{ height: "0.875rem", width: "3.5rem", borderRadius: "4px" }} />
      </div>
    </div>
  );
}

interface SearchResult {
  id: string;
  regulator: string;
  regulatorFullName: string;
  countryCode: string;
  countryName: string;
  firm: string;
  firmCategory: string;
  amountOriginal: number | null;
  currency: string;
  amountGbp: number | null;
  amountEur: number | null;
  dateIssued: string;
  year: number;
  month: number;
  breachType: string;
  breachCategories: string[];
  summary: string;
  snippet: string;
  noticeUrl: string;
  sourceUrl: string;
  relevance: string;
  createdAt: string;
  recordClass: EnforcementRecordClass;
  outcomeTypes: EnforcementOutcomeType[];
  primaryOutcome: EnforcementOutcomeType | null;
  monetaryPenaltyStatus: MonetaryPenaltyStatus;
}

interface SearchResponse {
  query: string;
  results: SearchResult[];
  pagination: {
    total: number;
    limit: number;
    offset: number;
    hasMore: boolean;
    pages: number;
    currentPage: number;
  };
  filters: {
    query: string;
    regulator: string | null;
    country: string | null;
    year: number | null;
    minAmount: number | null;
    maxAmount: number | null;
    currency: string;
    minRelevance: number;
  };
  searchTerms: string[];
  metadata: {
    searchMethod: string;
    indexType: string;
    language: string;
    weights: Record<string, string>;
    correction?: {
      correctedQuery: string;
      corrections: Array<{ original: string; corrected: string }>;
    } | null;
  };
}

type SearchCurrency = "GBP" | "EUR";

interface SearchUrlState {
  query: string;
  firmName: string;
  regulator: string;
  country: string;
  year: string;
  minAmount: string;
  maxAmount: string;
  currency: SearchCurrency;
  page: number;
}

export function parseSearchParams(params: URLSearchParams): SearchUrlState {
  const currency = params.get("currency") === "EUR" ? "EUR" : "GBP";
  const page = Number.parseInt(params.get("page") ?? "1", 10);

  return {
    query: params.get("q")?.trim() ?? "",
    firmName: params.get("firmName")?.trim() ?? "",
    regulator: params.get("regulator") ?? "",
    country: params.get("country") ?? "",
    year: params.get("year") ?? "",
    minAmount: params.get("minAmount") ?? "",
    maxAmount: params.get("maxAmount") ?? "",
    currency,
    page: Number.isFinite(page) && page > 0 ? page : 1,
  };
}

export function buildSearchParams(state: SearchUrlState) {
  const params = new URLSearchParams();
  if (state.query.trim()) params.set("q", state.query.trim());
  if (state.firmName.trim()) params.set("firmName", state.firmName.trim());
  if (state.regulator) params.set("regulator", state.regulator);
  if (state.country) params.set("country", state.country);
  if (state.year) params.set("year", state.year);
  if (state.minAmount) params.set("minAmount", state.minAmount);
  if (state.maxAmount) params.set("maxAmount", state.maxAmount);
  if (state.currency !== "GBP") params.set("currency", state.currency);
  if (state.page > 1) params.set("page", String(state.page));
  return params;
}

export function EnforcementSearch() {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialUrlState = parseSearchParams(searchParams);
  const serializedSearchParams = searchParams.toString();
  const [query, setQuery] = useState(initialUrlState.query);
  const [results, setResults] = useState<SearchResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pagination, setPagination] = useState<
    SearchResponse["pagination"] | null
  >(null);
  const [correctedQuery, setCorrectedQuery] = useState<string | null>(null);
  const searchCacheRef = useRef<Map<string, SearchResponse>>(new Map());
  const abortControllerRef = useRef<AbortController | null>(null);
  const resultsRef = useRef<HTMLDivElement>(null);

  // Filter states
  const [showFilters, setShowFilters] = useState(
    Boolean(
      initialUrlState.regulator ||
        initialUrlState.country ||
        initialUrlState.year ||
        initialUrlState.minAmount ||
        initialUrlState.maxAmount,
    ),
  );
  const [selectedRegulator, setSelectedRegulator] = useState<string>(
    initialUrlState.regulator,
  );
  const [selectedCountry, setSelectedCountry] = useState<string>(
    initialUrlState.country,
  );
  const [selectedYear, setSelectedYear] = useState<string>(initialUrlState.year);
  const [minAmount, setMinAmount] = useState<string>(initialUrlState.minAmount);
  const [maxAmount, setMaxAmount] = useState<string>(initialUrlState.maxAmount);
  const [currency, setCurrency] = useState<SearchCurrency>(initialUrlState.currency);
  const [currentPage, setCurrentPage] = useState(initialUrlState.page);
  const { openEvidence } = useEvidenceModal();

  // Suggested queries
  const suggestedQueries = [
    "AML transaction monitoring failures",
    "Goldman Sachs enforcement",
    "Coinbase Europe AML",
    "Barclays financial crime controls",
    "market manipulation insider trading",
    "Germany compliance failures",
    "SEBI anti money laundering",
    "DFSA exchange sanction",
  ];

  // Get unique countries from regulators
  const countries = Array.from(
    new Map(
      PUBLIC_REGULATOR_SHELL_ITEMS.map((regulator) => [
        regulator.countryCode,
        {
          code: regulator.countryCode,
          name: regulator.country,
        },
      ]),
    ).values(),
  ).sort((left, right) => left.name.localeCompare(right.name));
  const totalTrackedActions = PUBLIC_REGULATOR_SHELL_ITEMS.reduce(
    (sum, regulator) => sum + regulator.count,
    0,
  );
  const hasActiveFilters = Boolean(
    selectedRegulator ||
    selectedCountry ||
    selectedYear ||
    minAmount ||
    maxAmount,
  );

  // Get years (2010-current)
  const currentYear = new Date().getFullYear();
  const years = Array.from({ length: currentYear - 2009 }, (_, i) => currentYear - i);

  const activeSearchState = parseSearchParams(searchParams);
  const activeQuery = activeSearchState.query;

  useEffect(() => {
    const nextState = parseSearchParams(searchParams);
    setQuery(nextState.query);
    setSelectedRegulator(nextState.regulator);
    setSelectedCountry(nextState.country);
    setSelectedYear(nextState.year);
    setMinAmount(nextState.minAmount);
    setMaxAmount(nextState.maxAmount);
    setCurrency(nextState.currency);
    setCurrentPage(nextState.page);
    setShowFilters(
      Boolean(
        nextState.regulator ||
          nextState.country ||
          nextState.year ||
          nextState.minAmount ||
          nextState.maxAmount,
      ),
    );
  }, [serializedSearchParams]);

  const commitSearch = (overrides: Partial<SearchUrlState> = {}) => {
    const nextState: SearchUrlState = {
      query,
      firmName: activeSearchState.firmName,
      regulator: selectedRegulator,
      country: selectedCountry,
      year: selectedYear,
      minAmount,
      maxAmount,
      currency,
      page: 1,
      ...overrides,
    };
    setSearchParams(buildSearchParams(nextState));
  };

  const executeSearch = useCallback(async (state: SearchUrlState) => {
    if (!state.query.trim()) {
      setResults([]);
      setPagination(null);
      setCorrectedQuery(null);
      setError(null);
      setLoading(false);
      return;
    }

    const trimmedQuery = state.query.trim();
    if (trimmedQuery.length > MAX_QUERY_LENGTH) {
      setError(`Query must be ${MAX_QUERY_LENGTH} characters or fewer.`);
      return;
    }

    // Validate amount filters
    if (state.minAmount && state.maxAmount) {
      const min = Number.parseFloat(state.minAmount);
      const max = Number.parseFloat(state.maxAmount);
      if (!Number.isNaN(min) && !Number.isNaN(max) && min > max) {
        setError("Min amount cannot be greater than max amount.");
        return;
      }
    }

    const parsedMin = state.minAmount ? Number.parseFloat(state.minAmount) : null;
    const parsedMax = state.maxAmount ? Number.parseFloat(state.maxAmount) : null;
    if ((parsedMin !== null && parsedMin < 0) || (parsedMax !== null && parsedMax < 0)) {
      setError("Amount cannot be negative.");
      return;
    }

    const params = new URLSearchParams({
      q: trimmedQuery,
      currency: state.currency,
      limit: "20",
      offset: String((state.page - 1) * 20),
    });

    if (state.regulator) params.append("regulator", state.regulator);
    if (state.firmName) params.append("firmName", state.firmName);
    if (state.country) params.append("country", state.country);
    if (state.year) params.append("year", state.year);
    if (state.minAmount) params.append("minAmount", state.minAmount);
    if (state.maxAmount) params.append("maxAmount", state.maxAmount);

    const cacheKey = params.toString();
    const cache = searchCacheRef.current;
    const cached = cache.get(cacheKey);
    if (cached) {
      // Move to end for LRU freshness
      cache.delete(cacheKey);
      cache.set(cacheKey, cached);
      setResults(cached.results);
      setPagination(cached.pagination);
      setCurrentPage(cached.pagination.currentPage);
      setCorrectedQuery(cached.metadata?.correction?.correctedQuery ?? null);
      setError(null);
      return;
    }

    // Cancel any in-flight request
    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;

    setLoading(true);
    setError(null);
    setCorrectedQuery(null);

    // Timeout guard
    const timeoutId = setTimeout(() => controller.abort(), SEARCH_TIMEOUT_MS);

    try {
      const response = await fetch(`/api/search?${params.toString()}`, {
        signal: controller.signal,
      });

      if (!response.ok) {
        let message = "Search failed";
        try {
          const errorData = await response.json();
          message = errorData.message || message;
        } catch {
          message = `Search failed (HTTP ${response.status})`;
        }
        throw new Error(message);
      }

      const data: SearchResponse = await response.json();

      // Guard against stale response from a superseded request
      if (controller.signal.aborted) return;

      setResults(data.results);
      setPagination(data.pagination);
      setCurrentPage(data.pagination.currentPage);
      setCorrectedQuery(data.metadata?.correction?.correctedQuery ?? null);

      // Store in cache with LRU eviction
      cache.set(cacheKey, data);
      while (cache.size > SEARCH_CACHE_MAX) {
        const oldest = cache.keys().next().value;
        if (oldest !== undefined) cache.delete(oldest);
        else break;
      }

      // Focus results for keyboard/screen-reader users
      resultsRef.current?.focus({ preventScroll: true });
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") return;
      setError(err instanceof Error ? err.message : "Unknown error");
      setResults([]);
      setPagination(null);
    } finally {
      clearTimeout(timeoutId);
      if (!controller.signal.aborted) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void executeSearch(activeSearchState);
    return () => abortControllerRef.current?.abort();
  }, [serializedSearchParams, executeSearch]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!query.trim()) {
      setError("Please enter a search query");
      return;
    }
    commitSearch({ query, page: 1 });
  };

  const handleSuggestedQuery = (suggested: string) => {
    setQuery(suggested);
    commitSearch({ query: suggested, page: 1 });
  };

  const clearFilters = () => {
    setSelectedRegulator("");
    setSelectedCountry("");
    setSelectedYear("");
    setMinAmount("");
    setMaxAmount("");
    setSearchParams(
      buildSearchParams({
        query,
        firmName: activeSearchState.firmName,
        regulator: "",
        country: "",
        year: "",
        minAmount: "",
        maxAmount: "",
        currency,
        page: 1,
      }),
    );
  };

  const formatAmount = (amount: number, curr: "GBP" | "EUR") => {
    const symbol = curr === "GBP" ? "£" : "€";
    if (amount >= 1_000_000) {
      return `${symbol}${(amount / 1_000_000).toFixed(2)}M`;
    } else if (amount >= 1_000) {
      return `${symbol}${(amount / 1_000).toFixed(0)}K`;
    } else {
      return `${symbol}${amount.toFixed(0)}`;
    }
  };

  return (
    <div
      className="enforcement-search"
      style={{ background: "#f8f9fa", minHeight: "100vh" }}
    >
      {/* Hero Search Section */}
      <div
        style={{
          background: "linear-gradient(135deg, #667eea 0%, #764ba2 100%)",
          padding: "4rem 1.5rem 3rem",
          boxShadow: "0 4px 6px rgba(0,0,0,0.1)",
        }}
      >
        <div style={{ maxWidth: "900px", margin: "0 auto" }}>
          <h1
            style={{
              fontSize: "2.5rem",
              fontWeight: "700",
              color: "white",
              marginBottom: "0.75rem",
              letterSpacing: "-0.02em",
            }}
          >
            Enforcement Search
          </h1>
          <p
            style={{
              fontSize: "1.1rem",
              color: "rgba(255,255,255,0.9)",
              marginBottom: "2rem",
            }}
          >
            Search across {PUBLIC_REGULATOR_SHELL_ITEMS.length} regulators and{" "}
            {totalTrackedActions.toLocaleString()} enforcement actions
          </p>

          {/* Search Form */}
          <form onSubmit={handleSubmit}>
            <div
              style={{
                position: "relative",
                marginBottom: "1.5rem",
                width: "100%",
                maxWidth: "100%",
              }}
            >
              <Search
                style={{
                  position: "absolute",
                  left: "1.25rem",
                  top: "50%",
                  transform: "translateY(-50%)",
                  color: "#9ca3af",
                  zIndex: 1,
                }}
                size={22}
              />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                aria-label="Search enforcement actions"
                placeholder='Try: "AML failures" or "Goldman Sachs"'
                style={{
                  width: "100%",
                  padding: "1.25rem 7.5rem 1.25rem 3.5rem",
                  fontSize: "1.05rem",
                  border: "none",
                  borderRadius: "12px",
                  boxShadow: "0 10px 25px rgba(0,0,0,0.15)",
                  outline: "none",
                  transition: "box-shadow 0.3s",
                  boxSizing: "border-box",
                }}
                onFocus={(e) =>
                  (e.target.style.boxShadow = "0 15px 35px rgba(0,0,0,0.2)")
                }
                onBlur={(e) =>
                  (e.target.style.boxShadow = "0 10px 25px rgba(0,0,0,0.15)")
                }
              />
              <button
                type="submit"
                disabled={loading || !query.trim()}
                style={{
                  position: "absolute",
                  right: "0.5rem",
                  top: "50%",
                  transform: "translateY(-50%)",
                  background: loading || !query.trim() ? "#9ca3af" : "#4f46e5",
                  color: "white",
                  padding: "0.75rem 1.25rem",
                  borderRadius: "8px",
                  border: "none",
                  fontSize: "0.95rem",
                  fontWeight: "600",
                  cursor: loading || !query.trim() ? "not-allowed" : "pointer",
                  transition: "background 0.2s",
                  whiteSpace: "nowrap",
                }}
                onMouseEnter={(e) =>
                  !loading &&
                  query.trim() &&
                  (e.currentTarget.style.background = "#4338ca")
                }
                onMouseLeave={(e) =>
                  !loading &&
                  query.trim() &&
                  (e.currentTarget.style.background = "#4f46e5")
                }
              >
                {loading ? "Searching..." : "Search"}
              </button>
            </div>
          </form>

          {/* Suggested Queries */}
          <div>
            <p
              style={{
                fontSize: "0.875rem",
                color: "rgba(255,255,255,0.85)",
                marginBottom: "0.75rem",
              }}
            >
              Popular searches:
            </p>
            <div style={{ display: "flex", flexWrap: "wrap", gap: "0.5rem" }}>
              {suggestedQueries.slice(0, 4).map((suggested, idx) => (
                <button
                  key={idx}
                  onClick={() => handleSuggestedQuery(suggested)}
                  disabled={loading}
                  style={{
                    fontSize: "0.875rem",
                    padding: "0.5rem 1rem",
                    background: "rgba(255,255,255,0.2)",
                    color: "white",
                    border: "1px solid rgba(255,255,255,0.3)",
                    borderRadius: "20px",
                    cursor: loading ? "not-allowed" : "pointer",
                    opacity: loading ? 0.6 : 1,
                    transition: "all 0.2s",
                  }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.background = "rgba(255,255,255,0.3)";
                    e.currentTarget.style.borderColor = "rgba(255,255,255,0.5)";
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.background = "rgba(255,255,255,0.2)";
                    e.currentTarget.style.borderColor = "rgba(255,255,255,0.3)";
                  }}
                >
                  {suggested}
                </button>
              ))}
            </div>
          </div>

          {/* Filter Toggle */}
          <button
            onClick={() => setShowFilters(!showFilters)}
            style={{
              marginTop: "1.5rem",
              display: "flex",
              alignItems: "center",
              gap: "0.5rem",
              fontSize: "0.9rem",
              color: "rgba(255,255,255,0.9)",
              background: "none",
              border: "none",
              cursor: "pointer",
              transition: "color 0.2s",
            }}
            onMouseEnter={(e) => (e.currentTarget.style.color = "white")}
            onMouseLeave={(e) =>
              (e.currentTarget.style.color = "rgba(255,255,255,0.9)")
            }
          >
            <Filter size={16} />
            {showFilters ? "Hide Filters" : "Show Filters"}
          </button>
        </div>
      </div>

      {/* Advanced Filters */}
      {showFilters && (
        <div
          style={{
            background: "white",
            borderBottom: "1px solid #e5e7eb",
            padding: "2rem 1.5rem",
            boxShadow: "0 2px 4px rgba(0,0,0,0.05)",
          }}
        >
          <div style={{ maxWidth: "900px", margin: "0 auto" }}>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-4">
              {/* Regulator Filter */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  <Globe size={14} className="inline mr-1" />
                  Regulator
                </label>
                <select
                  value={selectedRegulator}
                  onChange={(e) => setSelectedRegulator(e.target.value)}
                  aria-label="Filter by regulator"
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option value="">All Regulators</option>
                  {PUBLIC_REGULATOR_SHELL_ITEMS.map((reg) => (
                    <option key={reg.code} value={reg.code}>
                      {reg.code} - {reg.fullName}
                    </option>
                  ))}
                </select>
              </div>

              {/* Country Filter */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  <Globe size={14} className="inline mr-1" />
                  Country
                </label>
                <select
                  value={selectedCountry}
                  onChange={(e) => setSelectedCountry(e.target.value)}
                  aria-label="Filter by country"
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option value="">All Countries</option>
                  {countries.map((country) => (
                    <option key={country.code} value={country.code}>
                      {country.name}
                    </option>
                  ))}
                </select>
              </div>

              {/* Year Filter */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  <Calendar size={14} className="inline mr-1" />
                  Year
                </label>
                <select
                  value={selectedYear}
                  onChange={(e) => setSelectedYear(e.target.value)}
                  aria-label="Filter by year"
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option value="">All Years</option>
                  {years.map((year) => (
                    <option key={year} value={year}>
                      {year}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {/* Min Amount */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  <DollarSign size={14} className="inline mr-1" />
                  Min Amount ({currency})
                </label>
                <input
                  type="number"
                  value={minAmount}
                  onChange={(e) => setMinAmount(e.target.value)}
                  aria-label={`Min Amount (${currency})`}
                  placeholder="0"
                  min="0"
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              {/* Max Amount */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  <DollarSign size={14} className="inline mr-1" />
                  Max Amount ({currency})
                </label>
                <input
                  type="number"
                  value={maxAmount}
                  onChange={(e) => setMaxAmount(e.target.value)}
                  aria-label={`Max Amount (${currency})`}
                  placeholder="No limit"
                  min="0"
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              {/* Currency */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Currency
                </label>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setCurrency("GBP")}
                    className={`flex-1 py-2 rounded-md font-medium transition-colors ${
                      currency === "GBP"
                        ? "bg-blue-600 text-white"
                        : "bg-gray-200 text-gray-700 hover:bg-gray-300"
                    }`}
                  >
                    GBP (£)
                  </button>
                  <button
                    type="button"
                    onClick={() => setCurrency("EUR")}
                    className={`flex-1 py-2 rounded-md font-medium transition-colors ${
                      currency === "EUR"
                        ? "bg-blue-600 text-white"
                        : "bg-gray-200 text-gray-700 hover:bg-gray-300"
                    }`}
                  >
                    EUR (€)
                  </button>
                </div>
              </div>
            </div>

            {/* Clear Filters */}
            {hasActiveFilters && (
              <div className="mt-4 flex justify-end">
                <button
                  onClick={clearFilters}
                  className="flex items-center gap-2 text-sm text-gray-600 hover:text-gray-900"
                >
                  <X size={14} />
                  Clear All Filters
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Results Section */}
      <div
        aria-busy={loading}
        style={{
          maxWidth: "900px",
          margin: "0 auto",
          padding: "2.5rem 1.5rem",
        }}
      >
        {/* Error State */}
        {error && (
          <div
            role="alert"
            style={{
              background: "#fef2f2",
              border: "1px solid #fecaca",
              color: "#991b1b",
              padding: "1.25rem",
              borderRadius: "12px",
              marginBottom: "2rem",
            }}
          >
            <strong style={{ fontWeight: "600" }}>Error:</strong> {error}
          </div>
        )}

        {/* Skeleton Loading State */}
        {loading && (
          <div style={{ display: "flex", flexDirection: "column", gap: "1.5rem" }}>
            <SkeletonCard />
            <SkeletonCard />
            <SkeletonCard />
          </div>
        )}

        {/* Did you mean? (fuzzy correction) */}
        {correctedQuery && !loading && (
          <div
            style={{
              background: "#fffbeb",
              border: "1px solid #fde68a",
              color: "#92400e",
              padding: "0.875rem 1.25rem",
              borderRadius: "10px",
              marginBottom: "1.5rem",
              fontSize: "0.9375rem",
            }}
          >
            Showing results for{" "}
            <button
              onClick={() => handleSuggestedQuery(correctedQuery)}
              style={{
                fontWeight: "700",
                color: "#4f46e5",
                background: "none",
                border: "none",
                cursor: "pointer",
                textDecoration: "underline",
                fontSize: "inherit",
                padding: 0,
              }}
            >
              {correctedQuery}
            </button>
          </div>
        )}

        {/* Results Header */}
        {pagination && !loading && (
          <div style={{ marginBottom: "2rem" }} aria-live="polite">
            <h2
              style={{
                fontSize: "1.5rem",
                fontWeight: "600",
                color: "#111827",
                marginBottom: "0.5rem",
              }}
            >
              Found{" "}
              <span style={{ color: "#4f46e5" }}>
                {pagination.total.toLocaleString()}
              </span>{" "}
              results for "<span style={{ fontStyle: "italic" }}>{activeQuery}</span>"
            </h2>
          </div>
        )}

        {/* Results List */}
        {results.length > 0 && (
          <div
            ref={resultsRef}
            tabIndex={-1}
            style={{
              display: "flex",
              flexDirection: "column",
              gap: "1.5rem",
              outline: "none",
              position: "relative",
            }}
          >
            {results.map((result) => {
              const displayAmount =
                currency === "EUR" ? result.amountEur : result.amountGbp;
              const evidence = buildEvidenceCase({
                id: result.id,
                entity: result.firm,
                regulator: result.regulator,
                regulatorFullName: result.regulatorFullName,
                country: result.countryName,
                dateIssued: result.dateIssued,
                amount: displayAmount,
                currency,
                breachType: result.breachType,
                categories: result.breachCategories,
                summary: result.summary,
                final_notice_url: result.noticeUrl,
                source_url: result.sourceUrl,
              }, "enforcement_search");
              const outcomeLabel = result.primaryOutcome
                ? ENFORCEMENT_OUTCOME_LABELS[result.primaryOutcome]
                : result.recordClass === "regulatory_alert"
                  ? "Alert"
                  : result.recordClass === "proceeding"
                    ? "Pending"
                    : result.recordClass === "informational_notice"
                      ? "Notice only"
                      : result.recordClass === "enforcement_outcome"
                        ? "Enforcement action"
                      : "Review";
              const amountLabel = result.monetaryPenaltyStatus === "disclosed" && displayAmount
                ? formatAmount(displayAmount, currency)
                : statedOutcome(result.summary)
                  ? statedOutcome(result.summary)!.value
                : result.monetaryPenaltyStatus === "undisclosed"
                  ? "Amount not disclosed"
                  : result.monetaryPenaltyStatus === "none"
                    ? "Non-monetary"
                    : result.recordClass === "proceeding"
                      ? "Outcome pending"
                      : result.recordClass === "regulatory_alert"
                        ? "Alert only"
                        : "Fine details unavailable";

              return (
              <div
                key={result.id}
                style={{
                  background: "white",
                  border: "1px solid #e5e7eb",
                  borderRadius: "12px",
                  padding: "1.75rem",
                  boxShadow: "0 1px 3px rgba(0,0,0,0.1)",
                  transition: "all 0.2s",
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.boxShadow =
                    "0 8px 20px rgba(0,0,0,0.12)";
                  e.currentTarget.style.transform = "translateY(-2px)";
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.boxShadow = "0 1px 3px rgba(0,0,0,0.1)";
                  e.currentTarget.style.transform = "translateY(0)";
                }}
              >
                {/* Header */}
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "flex-start",
                    marginBottom: "1rem",
                  }}
                >
                  <div style={{ flex: 1 }}>
                    <h3
                      style={{
                        fontSize: "1.25rem",
                        fontWeight: "600",
                        color: "#111827",
                        marginBottom: "0.5rem",
                        lineHeight: "1.4",
                      }}
                    >
                      <button
                        type="button"
                        onClick={() => openEvidence(evidence)}
                        style={{
                          padding: 0,
                          border: 0,
                          background: "transparent",
                          color: "inherit",
                          font: "inherit",
                          fontWeight: "inherit",
                          textAlign: "left",
                          cursor: "pointer",
                        }}
                      >
                        {result.firm}
                      </button>
                    </h3>
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: "0.75rem",
                        fontSize: "0.875rem",
                        color: "#6b7280",
                      }}
                    >
                      <span
                        style={{
                          fontWeight: "600",
                          color: "#4f46e5",
                          background: "#eef2ff",
                          padding: "0.25rem 0.75rem",
                          borderRadius: "6px",
                        }}
                      >
                        {result.regulator}
                      </span>
                      <span>•</span>
                      <span>{result.countryName}</span>
                      <span>•</span>
                      <span>
                        {new Date(result.dateIssued).toLocaleDateString(
                          "en-GB",
                        )}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Breach Type & Amount */}
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: "1rem",
                    marginBottom: "1rem",
                    flexWrap: "wrap",
                  }}
                >
                  {result.breachType && (
                    <span
                      style={{
                        display: "inline-block",
                        padding: "0.375rem 0.875rem",
                        background: "#fef2f2",
                        color: "#991b1b",
                        fontSize: "0.875rem",
                        fontWeight: "600",
                        borderRadius: "6px",
                        border: "1px solid #fecaca",
                      }}
                    >
                      {result.breachType}
                    </span>
                  )}
                  <span className={`outcome-badge outcome-badge--${result.primaryOutcome === "monetary_penalty" ? "monetary" : ["regulatory_alert", "proceeding"].includes(result.recordClass) ? "pending" : "non-monetary"}`}>
                    {outcomeLabel}
                  </span>
                  <span
                    aria-label={amountLabel}
                    style={{
                      fontSize: result.monetaryPenaltyStatus === "disclosed" ? "1.25rem" : "0.9rem",
                      fontWeight: "700",
                      color: result.monetaryPenaltyStatus === "disclosed" ? "#111827" : "#64748b",
                    }}
                  >
                    {amountLabel}
                  </span>
                </div>

                {/* Snippet (highlighted excerpt) */}
                {result.snippet && (
                  <div
                    style={{
                      fontSize: "0.9375rem",
                      color: "#374151",
                      marginBottom: "1.25rem",
                      lineHeight: "1.7",
                      padding: "1rem",
                      background: "#f9fafb",
                      borderLeft: "3px solid #4f46e5",
                      borderRadius: "6px",
                    }}
                  >
                    {result.snippet}
                  </div>
                )}

                {/* Actions */}
                <div
                  style={{
                    display: "flex",
                    gap: "1rem",
                    flexWrap: "wrap",
                    alignItems: "center",
                    paddingTop: "0.75rem",
                    borderTop: "1px solid #f3f4f6",
                  }}
                >
                  {result.firm && (
                    <WatchFirmButton
                      firmName={result.firm}
                      variant="text"
                      source="search_result"
                    />
                  )}
                  <button
                      type="button"
                      onClick={() => openEvidence(evidence)}
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        gap: "0.35rem",
                        padding: 0,
                        border: 0,
                        background: "transparent",
                        fontSize: "0.875rem",
                        color: "#4f46e5",
                        fontWeight: "600",
                        fontFamily: "inherit",
                        transition: "color 0.2s",
                        cursor: "pointer",
                      }}
                      onMouseEnter={(e) =>
                        (e.currentTarget.style.color = "#4338ca")
                      }
                      onMouseLeave={(e) =>
                        (e.currentTarget.style.color = "#4f46e5")
                      }
                    >
                      <FileSearch size={15} /> View evidence
                    </button>
                </div>
              </div>
              );
            })}
          </div>
        )}

        {/* Pagination */}
        {pagination && pagination.pages > 1 && (
          <div
            style={{
              marginTop: "3rem",
              display: "flex",
              justifyContent: "center",
              alignItems: "center",
              gap: "1rem",
            }}
          >
            <button
              onClick={() => commitSearch({ page: currentPage - 1 })}
              disabled={currentPage === 1 || loading}
              aria-label={currentPage > 1 ? `Go to page ${currentPage - 1}` : "Previous page"}
              style={{
                padding: "0.75rem 1.5rem",
                border: "1px solid #d1d5db",
                borderRadius: "8px",
                background: "white",
                color: currentPage === 1 || loading ? "#9ca3af" : "#374151",
                cursor:
                  currentPage === 1 || loading ? "not-allowed" : "pointer",
                fontWeight: "500",
                transition: "all 0.2s",
              }}
              onMouseEnter={(e) =>
                currentPage !== 1 &&
                !loading &&
                (e.currentTarget.style.background = "#f9fafb")
              }
              onMouseLeave={(e) => (e.currentTarget.style.background = "white")}
            >
              ← Previous
            </button>

            <span
              style={{
                padding: "0.75rem 1.25rem",
                color: "#374151",
                fontWeight: "500",
              }}
            >
              Page{" "}
              <span style={{ color: "#4f46e5", fontWeight: "600" }}>
                {currentPage}
              </span>{" "}
              of {pagination.pages}
            </span>

            <button
              onClick={() => commitSearch({ page: currentPage + 1 })}
              disabled={!pagination.hasMore || loading}
              aria-label={`Go to page ${currentPage + 1}`}
              style={{
                padding: "0.75rem 1.5rem",
                border: "1px solid #d1d5db",
                borderRadius: "8px",
                background: "white",
                color: !pagination.hasMore || loading ? "#9ca3af" : "#374151",
                cursor:
                  !pagination.hasMore || loading ? "not-allowed" : "pointer",
                fontWeight: "500",
                transition: "all 0.2s",
              }}
              onMouseEnter={(e) =>
                pagination.hasMore &&
                !loading &&
                (e.currentTarget.style.background = "#f9fafb")
              }
              onMouseLeave={(e) => (e.currentTarget.style.background = "white")}
            >
              Next →
            </button>
          </div>
        )}

        {/* Empty State */}
        {!loading && results.length === 0 && activeQuery && !error && (
          <div style={{ textAlign: "center", padding: "4rem 1.5rem" }}>
            <Search
              size={56}
              style={{ margin: "0 auto 1.5rem", color: "#d1d5db" }}
            />
            <h3
              style={{
                fontSize: "1.25rem",
                fontWeight: "600",
                color: "#111827",
                marginBottom: "0.75rem",
              }}
            >
              No results found
            </h3>
            <p
              style={{
                fontSize: "1rem",
                color: "#6b7280",
                marginBottom: "1.5rem",
              }}
            >
              Try a broader firm name, regulator, or enforcement theme.
            </p>
            {hasActiveFilters && (
              <button
                onClick={clearFilters}
                style={{
                  padding: "0.75rem 1.5rem",
                  background: "#4f46e5",
                  color: "white",
                  border: "none",
                  borderRadius: "8px",
                  fontWeight: "600",
                  cursor: "pointer",
                  transition: "background 0.2s",
                }}
                onMouseEnter={(e) =>
                  (e.currentTarget.style.background = "#4338ca")
                }
                onMouseLeave={(e) =>
                  (e.currentTarget.style.background = "#4f46e5")
                }
              >
                Clear filters
              </button>
            )}
          </div>
        )}

        {/* Initial State (before first search) */}
        {!loading && !activeQuery && results.length === 0 && (
          <div style={{ textAlign: "center", padding: "3rem 1.5rem" }}>
            <div
              style={{
                width: "80px",
                height: "80px",
                margin: "0 auto 2rem",
                background: "linear-gradient(135deg, #667eea 0%, #764ba2 100%)",
                borderRadius: "20px",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Search size={40} style={{ color: "white" }} />
            </div>
            <h3
              style={{
                fontSize: "1.5rem",
                fontWeight: "600",
                color: "#111827",
                marginBottom: "0.75rem",
              }}
            >
              Start searching enforcement actions
            </h3>
            <p
              style={{
                fontSize: "1.1rem",
                color: "#6b7280",
                marginBottom: "3rem",
                maxWidth: "600px",
                margin: "0 auto 3rem",
              }}
            >
              Search by firm name, regulator, or enforcement theme across{" "}
              {PUBLIC_REGULATOR_SHELL_ITEMS.length} regulators
            </p>
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))",
                gap: "1rem",
                maxWidth: "800px",
                margin: "0 auto",
              }}
            >
              {suggestedQueries.map((suggested, idx) => (
                <button
                  key={idx}
                  onClick={() => handleSuggestedQuery(suggested)}
                  disabled={loading}
                  style={{
                    padding: "1.25rem",
                    background: "white",
                    border: "2px solid #e5e7eb",
                    borderRadius: "12px",
                    textAlign: "left",
                    fontSize: "0.9375rem",
                    color: "#374151",
                    cursor: loading ? "not-allowed" : "pointer",
                    transition: "all 0.2s",
                    display: "flex",
                    alignItems: "center",
                    gap: "0.75rem",
                  }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.borderColor = "#4f46e5";
                    e.currentTarget.style.background = "#f8f9ff";
                    e.currentTarget.style.transform = "translateY(-2px)";
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.borderColor = "#e5e7eb";
                    e.currentTarget.style.background = "white";
                    e.currentTarget.style.transform = "translateY(0)";
                  }}
                >
                  <Search
                    size={18}
                    style={{ color: "#9ca3af", flexShrink: 0 }}
                  />
                  <span>{suggested}</span>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
