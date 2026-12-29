import { SECTOR_GROUPS, UNCLASSIFIED, UNKNOWN_SECTOR } from "./sectorGroups.js";

export const INDUSTRIES_PATH = "/sectors";
export const INDUSTRIES_HEADING = "Fines by industry";
export const INDUSTRIES_TITLE = "Fines by Industry | Which Sectors Get Fined, Where and Why";
export const INDUSTRIES_INTRO = "See which industries financial regulators act against, in which countries, and what for.";
export const UNSPECIFIED = "Financial services (unspecified)";
/** Labels that say we don't know, or that the industry has no group of its own. They never rank as an industry. */
const NOT_RANKED = [UNSPECIFIED, UNCLASSIFIED, UNKNOWN_SECTOR, "Other industries"];

export const INDUSTRIES: readonly string[] = SECTOR_GROUPS.filter((name) => !NOT_RANKED.includes(name));
export const industrySlug = (name: string) => name.toLowerCase().replace(/[^a-z]+/g, "-").replace(/^-|-$/g, "");
export const industryPath = (name: string) => `${INDUSTRIES_PATH}/${industrySlug(name)}`;
export const industryFromSlug = (slug?: string) => INDUSTRIES.find((name) => industrySlug(name) === slug) ?? null;

export interface IndustryRow {
  industry: string;
  cases: number;
  /** Cases with an amount we could confirm. */
  priced: number;
  amount: number;
  /** Largest first. */
  countries: Array<{ code: string; name: string; cases: number }>;
  regulators: Array<{ code: string; cases: number }>;
  /** Most common reason recorded, as a theme code. */
  reason: string | null;
}
export interface IndustryOverview {
  years: number[] | null;
  country: string | null;
  cases: number;
  rows: IndustryRow[];
  /** Cases left out of the rows, and why. */
  unknown: number;
  unspecified: number;
  other: number;
  basis: Record<string, number>;
  countries: Array<{ code: string; name: string; cases: number }>;
}
export interface IndustryCountry { code: string; name: string; cases: number; priced: number; amount: number; largest: number; reason: string | null }
export interface IndustryDetail<Case = Record<string, unknown>> {
  industry: string;
  years: number[] | null;
  cases: number;
  priced: number;
  amount: number;
  median: number | null;
  withReason: number;
  basis: Record<string, number>;
  countries: IndustryCountry[];
  reasons: Array<{ code: string; cases: number }>;
  largest: Case[];
}

/** This year and the four before it. */
export const recentYears = (now = new Date()) => Array.from({ length: 5 }, (_, index) => now.getUTCFullYear() - 4 + index);
export const yearsText = (years: number[] | null) => years ? `${years[0]} to ${years[years.length - 1]}` : "all years we hold";

/** The list of cases behind a number. */
export function casesHref(industry: string, { country, reason, years }: { country?: string | null; reason?: string | null; years?: number[] | null }) {
  const query = new URLSearchParams({ sector: industry });
  if (country) query.set("country", country);
  if (reason) query.set("theme", reason);
  if (years) query.set("year", years.join(","));
  return `/fines/actions?${query}`;
}

const number = (value: number) => value.toLocaleString("en-GB");
export const cases = (value: number) => `${number(value)} ${value === 1 ? "case" : "cases"}`;
/** Never rounds to 0% or 100% unless it is. */
export const percent = (part: number, whole: number) => {
  if (!whole || !part) return "0%";
  const value = (part / whole) * 100;
  return value < 1 ? "under 1%" : value > 99 && part < whole ? "over 99%" : `${Math.round(value)}%`;
};

const list = (parts: string[]) => parts.length < 2 ? parts.join("") : `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}`;

/** What the table leaves out, in words. */
export function coverageLine(data: Pick<IndustryOverview, "cases" | "unknown" | "unspecified" | "other">) {
  const ranked = data.cases - data.unknown - data.unspecified - data.other;
  const left = [
    data.unknown ? `${number(data.unknown)} where the industry isn’t known` : "",
    data.unspecified ? `${number(data.unspecified)} recorded only as a financial firm` : "",
    data.other ? `${number(data.other)} in smaller industries` : "",
  ].filter(Boolean);
  const start = `The table covers ${number(ranked)} of ${cases(data.cases)} (${percent(ranked, data.cases)}).`;
  return left.length ? `${start} It leaves out ${list(left)}.` : start;
}

const BASIS: Array<[string, string]> = [
  ["recorded", "the regulator stated it"],
  ["remit", "the regulator covers only that industry"],
  ["name", "the firm’s name says so"],
  ["case", "the case says so"],
];
/** How we know the industry, most common way first. */
export function basisLine(basis: Record<string, number>) {
  const known = BASIS.map(([key, text]) => ({ text, count: basis[key] ?? 0 })).filter((item) => item.count).sort((a, b) => b.count - a.count);
  const total = known.reduce((sum, item) => sum + item.count, 0);
  if (!total) return "";
  if (known.length === 1) return `We know the industry because ${known[0].text}.`;
  return `How we know the industry: ${list(known.map((item) => `${item.text} (${percent(item.count, total)})`))}.`;
}

export const READ_IT_HEADING = "How to read this";
export const READ_IT = [
  "More cases don’t mean an industry is riskier. Some regulators publish every case and others only a few, so compare industries within one country first.",
  "Cases include people as well as firms. A person counts under the industry they worked in, or whose rules they broke.",
  "Amounts are in pounds and include fines and other sums a regulator ordered, such as repaid profits. Amounts we could not confirm are left out.",
];
