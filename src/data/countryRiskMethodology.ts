import {
  computeCountryRiskV2,
  COUNTRY_RISK_METHODOLOGY_VERSION as COUNTRY_RISK_V2_METHODOLOGY_VERSION,
  type CountryRiskV2Inputs,
  type CountryRiskV2Result,
} from "./countryRiskV2.js";
import {
  computeCountryRiskV3,
  COUNTRY_RISK_V3_METHODOLOGY_VERSION,
  type CountryRiskV3Inputs,
  type CountryRiskV3Result,
} from "./countryRiskV3.js";

/** The version used for all current country-risk views and APIs. */
export const CURRENT_COUNTRY_RISK_METHODOLOGY = "v3" as const;
export const CURRENT_COUNTRY_RISK_METHODOLOGY_VERSION = COUNTRY_RISK_V3_METHODOLOGY_VERSION;

/** V4 changes the weights and input vintage. Do not report the switch as a country move. */
export const COMPARABLE_METHODOLOGY_VERSIONS: readonly string[] = [CURRENT_COUNTRY_RISK_METHODOLOGY_VERSION];

/** The countries whose published score moved because our rule changed, not because they did. */
export const SCORE_RULE_CHANGE = {
  version: "3.2.0",
  date: "2026-12-27",
  moved: [
    { iso2: "RU", before: 4.6, after: 7, reason: "on the EU high-risk list and under broad US, UK and EU sanctions" },
    { iso2: "MC", before: 4.7, after: 5, reason: "on the EU high-risk list" },
  ],
} as const;

/** Shown to readers: the method page, prerendered copy and the changes feed. */
export const COUNTRY_METHOD_WHAT_CHANGED = {
  version: "4.3.0",
  date: "2027-01-01",
  summary: "Method 4.3.0 took effect on 1 January 2027 and added three rules. A territory the World Bank does not cover now takes an estimate for governance and political stability: the weakest figure among its parent country and that country's territories. The FATF lists now set minimum ratings: 5.0 for increased monitoring and 8.0 for a call for action. A FATF listing can raise a rating but never lower it. We also moved 14 jurisdictions from the World Bank's 2024 figures to its 2025 figures, and added Micronesia, Kiribati, Tuvalu and Puerto Rico.",
} as const;

export function scoreRuleChangeFor(iso2: string): { date: string; before: number; after: number } | null {
  const moved = SCORE_RULE_CHANGE.moved.find((item) => item.iso2 === iso2);
  return moved ? { date: SCORE_RULE_CHANGE.date, before: moved.before, after: moved.after } : null;
}

/** True when a move between two recorded versions is our rule change for this country. */
export function isScoreRuleChange(iso2: string, fromVersion: string | undefined, toVersion: string | undefined): boolean {
  return fromVersion === "3.1.0" && toVersion === SCORE_RULE_CHANGE.version && SCORE_RULE_CHANGE.moved.some((item) => item.iso2 === iso2);
}

export type CountryRiskMethodology = "v2" | "v3";
export type CountryRiskCurrentResult = CountryRiskV3Result;

export interface CountryRiskMethodologyMetadata {
  key: CountryRiskMethodology;
  version: string;
  current: boolean;
  label: string;
}

export const COUNTRY_RISK_METHODOLOGIES: Record<CountryRiskMethodology, CountryRiskMethodologyMetadata> = {
  v2: {
    key: "v2",
    version: COUNTRY_RISK_V2_METHODOLOGY_VERSION,
    current: false,
    label: "Country risk v2 (historical)",
  },
  v3: {
    key: "v3",
    version: COUNTRY_RISK_V3_METHODOLOGY_VERSION,
    current: true,
    label: "Country risk v4.3",
  },
};

/** Resolve an explicit API/history selector; no unknown version silently falls back. */
export function resolveCountryRiskMethodology(value: string | null | undefined): CountryRiskMethodology {
  // Legacy v3/v4 wire selectors are aliases, not requests for a historical run.
  if (!value || ["current", "latest", "v3", "v4", "4.0.0", "v4.1", "4.1.0", "v4.2", "4.2.0", "v4.3", "4.3.0", COUNTRY_RISK_V3_METHODOLOGY_VERSION].includes(value)) return "v3";
  // v3.0.0 was the pre-release label used while the same v3 formula was being
  // finalised. Keep it as an explicit compatibility alias so saved links and
  // API clients do not fail after a v3 minor release (3.1.0 likewise). It is
  // served by the current result in the v3 response shape and is never presented as a frozen
  // historical score-run.
  if (value === "3.0.0" || value === "3.1.0" || value === "3.2.0") return "v3";
  if (value === "v2" || value === COUNTRY_RISK_V2_METHODOLOGY_VERSION) return "v2";
  throw new Error(`Unsupported country-risk methodology: ${value}`);
}

export function computeCountryRiskCurrent(iso2: string, supplied: CountryRiskV3Inputs = {}): CountryRiskCurrentResult {
  return computeCountryRiskV3(iso2, supplied);
}

export function computeCountryRiskByMethodology(
  iso2: string,
  methodology: CountryRiskMethodology,
  supplied: CountryRiskV3Inputs | CountryRiskV2Inputs = {},
): CountryRiskV3Result | CountryRiskV2Result {
  if (methodology === "v3") return computeCountryRiskV3(iso2, supplied as CountryRiskV3Inputs);
  return computeCountryRiskV2(iso2, supplied as CountryRiskV2Inputs);
}
