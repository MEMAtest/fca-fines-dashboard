import { useEffect, useState } from "react";
import { fetchUnifiedStats } from "../../api.js";
import { LIVE_REGULATOR_NAV_ITEMS, type RegulatorCoverage } from "../../data/regulatorCoverage.js";

export type RegionFilter = "all" | "europe" | "americas" | "apac" | "mena_africa" | "offshore";
export type SortMode = "actions_desc" | "actions_asc" | "name_asc";

export const REGIONS: Array<{ key: Exclude<RegionFilter, "all">; label: string; regions: RegulatorCoverage["region"][] }> = [
  { key: "europe", label: "Europe", regions: ["UK", "Europe"] },
  { key: "americas", label: "Americas", regions: ["North America", "Latin America"] },
  { key: "apac", label: "Asia-Pacific", regions: ["APAC"] },
  { key: "mena_africa", label: "Middle East and Africa", regions: ["MENA", "Africa"] },
  { key: "offshore", label: "Offshore", regions: ["Offshore"] },
];

export type ActionCounts = Record<string, number>;

export const countOf = (counts: ActionCounts | null, code: string): number | undefined => counts?.[code.toUpperCase()];

/** Live totals for each regulator, or null while loading or if they cannot be read. */
export function useActionCounts(): ActionCounts | null {
  const [counts, setCounts] = useState<ActionCounts | null>(null);
  useEffect(() => {
    let active = true;
    fetchUnifiedStats()
      .then((response) => {
        if (!active) return;
        const next: ActionCounts = {};
        // A regulator appears twice if it was ever saved under two full names.
        for (const row of response.byRegulator) {
          const code = row.regulator.toUpperCase();
          next[code] = (next[code] ?? 0) + Number(row.count);
        }
        setCounts(next);
      })
      .catch(() => {});
    return () => { active = false; };
  }, []);
  return counts;
}

export function sortRegulators(items: readonly RegulatorCoverage[], mode: SortMode, counts: ActionCounts | null) {
  const total = (item: RegulatorCoverage) => countOf(counts, item.code) ?? item.count;
  return [...items].sort((a, b) =>
    mode === "name_asc"
      ? a.code.localeCompare(b.code)
      : mode === "actions_desc" ? total(b) - total(a) : total(a) - total(b));
}

/** Matches the code, the full name or the country, with the closest matches first. */
export function findRegulators(query: string, items: readonly RegulatorCoverage[] = LIVE_REGULATOR_NAV_ITEMS) {
  const wanted = query.trim().toLowerCase();
  const all = [...items].sort((a, b) => a.code.localeCompare(b.code));
  if (!wanted) return all;
  const rank = (item: RegulatorCoverage) => {
    const fields = [item.code, item.fullName, item.country].map((value) => value.toLowerCase());
    if (fields[0] === wanted) return 0;
    if (fields.some((value) => value.startsWith(wanted))) return 1;
    return fields.some((value) => value.includes(wanted)) ? 2 : 3;
  };
  return all.filter((item) => rank(item) < 3).sort((a, b) => rank(a) - rank(b));
}

export const guidePath = (item: RegulatorCoverage) =>
  item.blogEnabled ? `/blog/${item.code.toLowerCase()}-fines-enforcement-guide` : null;

/** The front page of the site our records come from. */
export function officialWebsite(item: RegulatorCoverage): string | null {
  const url = item.officialSources[0]?.url;
  if (!url) return null;
  try {
    const parsed = new URL(url);
    // Shared file hosts are not the regulator's own website.
    return /amazonaws|blob\.core|cloudfront/.test(parsed.hostname) ? null : parsed.origin;
  } catch {
    return null;
  }
}
