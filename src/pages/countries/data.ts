import { lazy } from "react";
import { countrySlug, isFormerOffshoreRegion, isTerritory, type Country } from "../../data/countries.js";
import type { RiskBand } from "../../data/countryRiskScore.js";
import type { CountryIndexEntry } from "../../data/countryView.js";

// Flat SVG map, loaded on demand so /countries never waits for it.
export const CountryRiskMap = lazy(() =>
  import("../../components/CountryRiskMap.js").then((m) => ({ default: m.CountryRiskMap })),
);

export type Tab = "overview" | "map" | "matrix" | "ratings" | "movers" | "yours";
export const TABS: Array<{ id: Tab; label: string }> = [
  { id: "overview", label: "Overview" },
  { id: "map", label: "Map" },
  { id: "matrix", label: "Risk matrix" },
  { id: "ratings", label: "Ratings" },
  { id: "movers", label: "Movers" },
  { id: "yours", label: "Your list" },
];

export function countryPath(country: Country): string {
  return `/countries/${countrySlug(country)}`;
}

export interface CountryCounts {
  total: number;
  complete: number;
  partial: number;
  unscored: number;
  black: number;
  grey: number;
  bands: Record<RiskBand, number>;
}

export function countCountries(index: CountryIndexEntry[]): CountryCounts {
  const counts: CountryCounts = {
    total: index.length, complete: 0, partial: 0, unscored: 0, black: 0, grey: 0,
    bands: { low: 0, moderate: 0, high: 0, "very-high": 0 },
  };
  for (const entry of index) {
    if (entry.status === "complete") counts.complete += 1;
    else if (entry.status === "provisional") counts.partial += 1;
    else counts.unscored += 1;
    if (entry.fatf?.listing === "call-for-action") counts.black += 1;
    else if (entry.fatf?.listing === "increased-monitoring") counts.grey += 1;
    if (entry.band) counts.bands[entry.band] += 1;
  }
  return counts;
}

/** The choices on the Ratings and Map tabs. Kept in the address so a view can be shared. */
export interface Filters {
  region: string;
  /** "1" lists dependent territories only. */
  territories: string;
  band: string;
  coverage: string;
  fatf: string;
  sanctions: string;
}

export const FILTER_KEYS = ["region", "territories", "band", "coverage", "fatf", "sanctions"] as const;

export function readFilters(params: URLSearchParams): Filters {
  const region = params.get("region") ?? "";
  // Old links asked for "Offshore / IFC", which is no longer a region.
  const old = isFormerOffshoreRegion(region);
  return {
    region: old ? "" : region,
    territories: old || params.get("territories") === "1" ? "1" : "",
    band: params.get("band") ?? "",
    coverage: params.get("coverage") ?? "",
    fatf: params.get("fatf") ?? "",
    sanctions: params.get("sanctions") ?? "",
  };
}

/** Rewrites an old region link in place, before a filter on it is changed. */
export function upgradeFilterParams(params: URLSearchParams): URLSearchParams {
  if (isFormerOffshoreRegion(params.get("region") ?? "")) {
    params.delete("region");
    params.set("territories", "1");
  }
  return params;
}

export function matchesFilters(entry: CountryIndexEntry, filters: Filters, sanctionsReady: boolean): boolean {
  if (filters.region && entry.country.region !== filters.region) return false;
  if (filters.territories && !isTerritory(entry.country)) return false;
  if (filters.band && entry.band !== filters.band) return false;
  if (filters.coverage && entry.status !== filters.coverage) return false;
  if (filters.fatf) {
    const listing = entry.fatf?.listing;
    const key = listing === "call-for-action" ? "black" : listing === "increased-monitoring" ? "grey" : "none";
    if (key !== filters.fatf) return false;
  }
  if (sanctionsReady && filters.sanctions && (entry.sanctionsGroup ?? entry.sanctionsTier ?? "none") !== filters.sanctions) return false;
  return true;
}

export type SortKey = "risk" | "lower" | "name" | "region";

/** Countries without a score always sit at the end, never among the low-risk ones. */
export function sortEntries(entries: CountryIndexEntry[], sort: SortKey): CountryIndexEntry[] {
  const byName = (a: CountryIndexEntry, b: CountryIndexEntry) => a.country.name.localeCompare(b.country.name);
  return [...entries].sort((a, b) => {
    if (sort === "name") return byName(a, b);
    if (sort === "region") return a.country.region.localeCompare(b.country.region) || byName(a, b);
    if (a.score === null || b.score === null) {
      return a.score === b.score ? byName(a, b) : a.score === null ? 1 : -1;
    }
    return (sort === "lower" ? a.score - b.score : b.score - a.score) || byName(a, b);
  });
}
