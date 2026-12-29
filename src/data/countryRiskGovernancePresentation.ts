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
