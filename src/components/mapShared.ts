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
import { getCountryByIso2 } from "../data/countries.js";
import { coveredPlaceByMapName, type CoveredPlace } from "../data/coveredPlaces.js";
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
  /** A shape with no rating of its own. */
  place?: CoveredPlace;
  /** For a territory: the rating it is covered under. */
  under?: { name: string; band: RiskBand | null; score: number | null };
}

/** Points and polygons must use the same published result and tooltip context. */
export function countryMapMeta(iso2: string | undefined, atlasName = ""): FeatureMeta {
  const country = iso2 && getCountryByIso2(iso2);
  // An atlas alias (e.g. Western Sahara) need not have its own report.
  if (!country) {
    const place = coveredPlaceByMapName(atlasName);
    if (!place) return { name: atlasName, band: null, score: null };
    const meta: FeatureMeta = { name: place.name, band: null, score: null, place };
    if (place.kind !== "territory") return meta;
    const parent = getCountryByIso2(place.related!)!;
    const { score, band } = computeCountryRiskCurrent(parent.iso2);
    return { ...meta, under: { name: parent.name, score, band } };
  }
  const { score, band } = computeCountryRiskCurrent(country.iso2);
  const context = computeCountryRiskScore(country.iso2);
  return {
    iso2: country.iso2,
    name: country.name,
    score,
    band,
    // Only the three WGI mini-bars use the legacy domains.
    domains: context.hasGovernance ? context.domains : undefined,
  };
}

/** Precompute iso2 + score/band/domains for each topology feature. */
export function buildFeatureMeta(features: any[]): Map<any, FeatureMeta> {
  const m = new Map<any, FeatureMeta>();
  for (const f of features) {
    m.set(f, countryMapMeta(iso2ForFeature(f), f?.properties?.name));
  }
  return m;
}
