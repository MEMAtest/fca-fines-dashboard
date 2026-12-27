/**
 * Minimum scores (v3.2).
 *
 * The three weighted pillars measure a country's own controls and institutions.
 * They cannot see that the EU has formally listed a country as high risk, or that
 * the US, UK and EU have all restricted whole sectors of its economy. Without a
 * minimum, Russia scored "moderate". The rule only ever raises a score.
 */
import { EU_HIGH_RISK_CHECKED_AT, EU_HIGH_RISK_SOURCE_URL, isEuHighRiskListed } from "./euHighRiskList.js";
import type { SanctionsTier } from "./sanctionsStatus.js";

export const EU_HIGH_RISK_MINIMUM = 5;
export const EU_HIGH_RISK_AND_BROAD_SANCTIONS_MINIMUM = 7;

/** Sanctions on whole sectors or the whole economy, not only on named people. */
const BROAD_SANCTIONS_IMPOSERS = ["OFAC", "UK", "EU"] as const;

export interface CountryRiskMinimumScore {
  value: number;
  /** False when the weighted score was already at or above the minimum. */
  applied: boolean;
  /** Reads after "because it is": "on the EU high-risk list". */
  reason: string;
  sourceUrl: string;
  checkedAt: string;
}

export function hasBroadSanctionsFromUsUkEu(programs: ReadonlyArray<{ imposer: string; tier: SanctionsTier }>): boolean {
  const broad = new Set(programs.filter((program) => program.tier !== "targeted").map((program) => program.imposer));
  return BROAD_SANCTIONS_IMPOSERS.every((imposer) => broad.has(imposer));
}

export function countryRiskMinimumScore(
  iso2: string,
  underlyingScore: number | null,
  programs: ReadonlyArray<{ imposer: string; tier: SanctionsTier }>,
  euListed = isEuHighRiskListed(iso2),
): CountryRiskMinimumScore | null {
  if (underlyingScore === null || !euListed) return null;
  const broad = hasBroadSanctionsFromUsUkEu(programs);
  const value = broad ? EU_HIGH_RISK_AND_BROAD_SANCTIONS_MINIMUM : EU_HIGH_RISK_MINIMUM;
  return {
    value,
    applied: underlyingScore < value,
    reason: broad
      ? "on the EU high-risk list and under broad US, UK and EU sanctions"
      : "on the EU high-risk list",
    sourceUrl: EU_HIGH_RISK_SOURCE_URL,
    checkedAt: EU_HIGH_RISK_CHECKED_AT,
  };
}

/** One sentence for readers, or null when the rule did not move the score. */
export function minimumScoreSentence(
  result: { score: number | null; underlyingScore: number | null; minimumScore: CountryRiskMinimumScore | null },
): string | null {
  if (!result.minimumScore?.applied || result.underlyingScore === null) return null;
  return `Raised from ${result.underlyingScore.toFixed(1)} to our ${result.minimumScore.value.toFixed(1)} minimum because it is ${result.minimumScore.reason}.`;
}
