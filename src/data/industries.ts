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

/**
 * What cases are about, in plain words. Codes that only repeat the industry
 * ("Insurance", "Lending") or name no wrongdoing ("Principles") are left out.
 */
export const REASONS: ReadonlyArray<{ label: string; codes: readonly string[] }> = [
  { label: "Money laundering controls", codes: ["AML", "AML_CFT", "CUSTOMER_DUE_DILIGENCE", "HAWALA"] },
  { label: "Market abuse", codes: ["MARKET_ABUSE", "MARKET_MANIPULATION", "INSIDER_TRADING", "INSIDER_DEALING", "FRONT_RUNNING", "SHORT_SELLING"] },
  { label: "Late or wrong disclosure", codes: ["DISCLOSURE", "REPORTING"] },
  { label: "Weak systems and controls", codes: ["SYSTEMS_AND_CONTROLS", "SYSTEMS_CONTROLS", "CONTROLS", "SURVEILLANCE"] },
  { label: "Accounts and records", codes: ["ACCOUNTING", "BOOKS_AND_RECORDS", "RECORD_KEEPING", "AUDIT", "AUDIT_FAILINGS"] },
  { label: "Capital and safety rules", codes: ["PRUDENTIAL", "CAPITAL", "CAPITAL_LIQUIDITY", "LARGE_EXPOSURES"] },
  { label: "No licence or registration", codes: ["LICENSING", "AUTHORIZATION", "AUTHORISATION", "UNREGISTERED_ACTIVITY", "UNREGISTERED_ADVISORY", "UNAUTHORISED_ACTIVITY"] },
  { label: "Treatment of customers", codes: ["CONSUMER_PROTECTION", "CLIENT_PROTECTION", "MIS_SELLING", "MISLEADING_CONDUCT", "FINANCIAL_PROMOTIONS", "PROMOTIONS", "SUITABILITY", "COMPLAINTS"] },
  { label: "Client money", codes: ["CLIENT_MONEY", "CLIENT_ASSETS"] },
  { label: "Fraud", codes: ["FRAUD", "FRAUD_RISK"] },
  { label: "Conduct", codes: ["CONDUCT", "MARKET_CONDUCT", "INDIVIDUAL_ACCOUNTABILITY"] },
  { label: "Governance", codes: ["GOVERNANCE", "CONFLICTS"] },
  { label: "Personal data", codes: ["DATA_PROTECTION"] },
  { label: "Bribery", codes: ["BRIBERY"] },
  { label: "Sanctions", codes: ["SANCTIONS"] },
  { label: "Competition", codes: ["COMPETITION"] },
];
export const reasonCodes = (label: string) => REASONS.find((reason) => reason.label === label)?.codes.join(",") ?? null;

/** "Banking fines", "Currency exchange fines". */
export const industryHeading = (name: string) => `${name} fines`;
export const industryTitle = (name: string) => `${name} Fines | Cases by Country, Reasons and Largest Amounts`;
export const industryIntro = (name: string) => `Where regulators act against ${NAMES[name] ?? `the ${name.toLowerCase()} industry`}, what for, and the largest amounts.`;
/** The industry as a reader would say it in a sentence. */
const NAMES: Record<string, string> = {
  "Banking": "banks", "Payments": "payment firms", "Fintech": "fintech firms", "Fintech or payments": "fintech and payment firms", "Crypto": "crypto firms", "Investments": "asset managers, funds and advisers",
  "Securities and capital markets": "brokers, exchanges and listed companies", "Insurance": "insurers and brokers", "Credit and lending": "lenders", "Currency exchange": "currency exchange houses",
  "Pensions": "pension schemes", "Trust services": "trust and company service providers", "Accounting and audit": "accountants and auditors", "Legal services": "law firms", "Real estate": "property firms",
  "Technology and telecoms": "technology and telecoms firms", "Public services": "public bodies", "Health and social care": "health and care providers", "Education": "schools and colleges",
  "Charities and non-profits": "charities", "Energy and utilities": "energy firms", "Retail and manufacturing": "shops and manufacturers",
};

export interface IndustryRow {
  industry: string;
  cases: number;
  /** Cases with an amount we could confirm. */
  priced: number;
  amount: number;
  /** Largest first. */
  countries: Array<{ code: string; name: string; cases: number }>;
  regulators: Array<{ code: string; cases: number }>;
  /** Most common reason recorded, from REASONS. */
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
  country: string | null;
  years: number[] | null;
  cases: number;
  priced: number;
  amount: number;
  median: number | null;
  withReason: number;
  basis: Record<string, number>;
  countries: IndustryCountry[];
  reasons: Array<{ label: string; cases: number }>;
  largest: Case[];
}

/** This year and the four before it. */
export const recentYears = (now = new Date()) => Array.from({ length: 5 }, (_, index) => now.getUTCFullYear() - 4 + index);
export const yearsText = (years: number[] | null) => years ? `${years[0]} to ${years[years.length - 1]}` : "all years we hold";

/** The list of cases behind a number. */
export function casesHref(industry: string, { country, reason, years }: { country?: string | null; reason?: string | null; years?: number[] | null }) {
  const query = new URLSearchParams({ sector: industry });
  if (country) query.set("country", country);
  const codes = reason ? reasonCodes(reason) : null;
  if (codes) query.set("theme", codes);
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
    data.other ? `${number(data.other)} in industries too varied to group` : "",
  ].filter(Boolean);
  const start = `The table covers ${number(ranked)} of ${cases(data.cases)} (${percent(ranked, data.cases)}).`;
  return left.length ? `${start} It leaves out ${list(left)}.` : start;
}

const BASIS: Array<[string, string]> = [
  ["recorded", "the regulator stated it"],
  ["remit", "the regulator covers only that industry"],
  ["name", "the firm’s name says so"],
  ["case", "the case says so"],
  ["read", "we read the case"],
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
