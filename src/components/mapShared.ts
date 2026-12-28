/**
 * Risk details for the country maps (world choropleth on /countries, regional map on
 * each report). It carries all country evidence; for outlines alone use worldShapes.ts.
 */
import {
  computeCountryRiskScore,
  type RiskBand,
  type RiskDomains,
} from "../data/countryRiskScore.js";
import { computeCountryRiskCurrent } from "../data/countryRiskMethodology.js";
import { iso2ForFeature } from "../data/atlasResolve.js";
import { BAND_COLOUR } from "./risk/riskBands.js";

export { BAND_COLOUR };
export const NO_DATA = "#e2e8f0";

export interface FeatureMeta {
  iso2?: string;
  band: RiskBand | null;
  score: number | null;
  domains?: RiskDomains;
  name: string;
}

/** Precompute iso2 + score/band/domains for each topology feature. */
export function buildFeatureMeta(features: any[]): Map<any, FeatureMeta> {
  const m = new Map<any, FeatureMeta>();
  for (const f of features) {
    const iso2 = iso2ForFeature(f);
    const name = f?.properties?.name ?? "";
    if (!iso2) {
      m.set(f, { band: null, score: null, name });
      continue;
    }
    const legacyDomains = computeCountryRiskScore(iso2);
    const result = computeCountryRiskCurrent(iso2);
    m.set(f, {
      iso2,
      band: result.band,
      score: result.score,
      // The tooltip's three mini-bars are WGI context; the colour and headline
      // score are always the published v2 result.
      domains: legacyDomains.hasGovernance ? legacyDomains.domains : undefined,
      name,
    });
  }
  return m;
}
