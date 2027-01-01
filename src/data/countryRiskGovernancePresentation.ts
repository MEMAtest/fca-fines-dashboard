import type { WgiDimensions } from "./governanceData.js";
import { getCurrentGovernanceDimensions, governanceSourceFor } from "./governanceV4.js";

const DOMAIN_META: Array<{ key: keyof WgiDimensions; label: string }> = [
  { key: "cc", label: "Corruption and integrity" },
  { key: "rl", label: "Rule of law" },
  { key: "rq", label: "Regulatory quality" },
  { key: "ge", label: "Government effectiveness" },
  { key: "pv", label: "Political stability" },
  { key: "va", label: "Voice and accountability" },
];

export interface CountryRiskGovernanceEvidenceRow {
  key: keyof WgiDimensions;
  label: string;
  /** Legacy field name: an absolute WGI score out of 100, not a rank. */
  percentile: number;
  risk: number;
  source: string;
  vintage: string;
  checkedAt: string;
}

/** Supporting WGI evidence in the same 0-10 risk direction as the public score. */
export function buildCountryRiskGovernanceEvidenceRows(iso2: string): CountryRiskGovernanceEvidenceRow[] {
  const dimensions = getCurrentGovernanceDimensions(iso2);
  if (!dimensions) return [];
  const source = governanceSourceFor(iso2);
  return DOMAIN_META.flatMap(({ key, label }) => {
    const percentile = dimensions[key];
    if (percentile === undefined) return [];
    return [{
      key,
      label,
      percentile: Math.round(percentile * 10) / 10,
      risk: Math.round(((100 - Math.max(0, Math.min(100, percentile))) / 10) * 10) / 10,
      source: source.sourceUrl,
      vintage: source.vintage,
      checkedAt: source.retrievedAt.slice(0, 10),
    }];
  });
}

export interface GovernanceHeadlineFigures {
  corruption: number | null;
  ruleOfLaw: number | null;
  politicalStability: number | null;
  accountability: number | null;
  /** Rule of law, regulatory quality and government effectiveness together. */
  governmentAndRuleOfLaw: number | null;
}

/**
 * A few of the rows above for small displays (the map tooltip, the framework
 * signals), so those can never disagree with the figures on the country page.
 * Null where the World Bank publishes nothing for the place.
 */
export function governanceHeadlineFigures(iso2: string): GovernanceHeadlineFigures | null {
  const rows = buildCountryRiskGovernanceEvidenceRows(iso2);
  if (!rows.length) return null;
  const risk = (key: keyof WgiDimensions) => rows.find((row) => row.key === key)?.risk ?? null;
  const three = [risk("rl"), risk("rq"), risk("ge")].filter((value): value is number => value !== null);
  return {
    corruption: risk("cc"),
    ruleOfLaw: risk("rl"),
    politicalStability: risk("pv"),
    accountability: risk("va"),
    governmentAndRuleOfLaw: three.length ? Math.round((three.reduce((sum, value) => sum + value, 0) / three.length) * 10) / 10 : null,
  };
}
