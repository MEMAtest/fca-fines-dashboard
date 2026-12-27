import { normaliseThemeCode } from "../utils/themeCode.js";

export type ThemeGroupKey = "financial_crime" | "markets" | "customers" | "controls" | "other";

export interface ThemeGroup {
  key: ThemeGroupKey;
  label: string;
  /** Checked together for colour-blind separation; keep the order. */
  colour: string;
  ink: string;
  categories: readonly string[];
}

/**
 * Four subjects that cover what enforcement cases are about. A case can carry several
 * categories, so it is counted once, in the first group here that matches. That keeps
 * the parts of a chart adding up to the real total.
 */
export const THEME_GROUPS: readonly ThemeGroup[] = [
  {
    key: "financial_crime", label: "Financial crime", colour: "#04734f", ink: "#ffffff",
    categories: ["AML", "AML_CFT", "SANCTIONS", "BRIBERY", "FRAUD"],
  },
  {
    key: "customers", label: "Customers and conduct", colour: "#4cc096", ink: "#06281e",
    categories: ["CONSUMER_PROTECTION", "MIS_SELLING", "CLIENT_MONEY", "CLIENT_PROTECTION", "FINANCIAL_PROMOTIONS", "MISLEADING_CONDUCT", "ADVISORY", "LENDING", "PENSIONS", "INSURANCE", "PAYMENTS", "COMPETITION", "DATA_PROTECTION", "CONDUCT", "PRINCIPLES"],
  },
  {
    key: "markets", label: "Markets and disclosure", colour: "#5a7cc4", ink: "#ffffff",
    categories: ["DISCLOSURE", "MARKET_ABUSE", "INSIDER_TRADING", "INSIDER_DEALING", "MARKET_MANIPULATION", "MARKET_CONDUCT", "MARKETS_SUPERVISION", "MARKET_INTERMEDIARY", "SHORT_SELLING", "RESEARCH_ANALYST", "INVESTMENT", "CRYPTO"],
  },
  {
    key: "controls", label: "Controls and permissions", colour: "#dba535", ink: "#2b1d00",
    categories: ["SYSTEMS_AND_CONTROLS", "SYSTEMS_CONTROLS", "CONTROLS", "GOVERNANCE", "PRUDENTIAL", "CAPITAL_LIQUIDITY", "CAPITAL", "BOOKS_AND_RECORDS", "ACCOUNTING", "AUDIT", "REPORTING", "CONFLICTS", "INDIVIDUAL_ACCOUNTABILITY", "BANKING_SUPERVISION", "BANKING", "LICENSING", "AUTHORIZATION", "LICENCE_OR_PROHIBITION", "UNREGISTERED_ACTIVITY", "UNREGISTERED_ADVISORY", "UNAUTHORISED_ACTIVITY"],
  },
  { key: "other", label: "Subject not recorded", colour: "#c3ccd4", ink: "#0b1f2a", categories: [] },
];

export function themeGroup(key: string): ThemeGroup {
  return THEME_GROUPS.find((group) => group.key === key) ?? THEME_GROUPS[THEME_GROUPS.length - 1];
}

/** The one group a case counts towards. */
export function themeGroupOf(categories: readonly string[] | null | undefined): ThemeGroupKey {
  const codes = new Set((categories ?? []).map(normaliseThemeCode));
  return (THEME_GROUPS.find((group) => group.categories.some((code) => codes.has(code))) ?? THEME_GROUPS[THEME_GROUPS.length - 1]).key;
}
