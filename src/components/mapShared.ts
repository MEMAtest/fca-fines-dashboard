/**
 * Risk details for the country maps (world choropleth on /countries, regional map on
 * each report). It carries all country evidence; for outlines alone use worldShapes.ts.
 */
import {
  computeCountryRiskScore,
  governanceRisk,
  type RiskBand,
  type RiskDomains,
} from "../data/countryRiskScore.js";
import { computeCountryRiskCurrent } from "../data/countryRiskMethodology.js";
import { getCountryByIso2 } from "../data/countries.js";
import { coveredPlaceByMapName, type CoveredPlace } from "../data/coveredPlaces.js";
import { iso2ForFeature } from "../data/atlasResolve.js";
import { getCurrentGovernanceDimensions } from "../data/governanceV4.js";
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

/**
 * Fills any gap in the tooltip's three bars from the World Bank figures the
 * country page uses. A figure already shown is kept. Estimates are not borrowed,
 * so a place the World Bank does not cover still reads "n/a".
 */
function withCurrentFigures(iso2: string, shown: RiskDomains | undefined): RiskDomains | undefined {
  const now = getCurrentGovernanceDimensions(iso2);
  if (!now) return shown;
  const mean = (values: Array<number | undefined>) => {
    const known = values.filter((value): value is number => value !== undefined);
    return known.length ? governanceRisk(known.reduce((sum, value) => sum + value, 0) / known.length) : null;
  };
  return {
    corruption: shown?.corruption ?? mean([now.cc]),
    ruleOfLaw: shown?.ruleOfLaw ?? mean([now.rl, now.rq, now.ge]),
    politicalStability: shown?.politicalStability ?? mean([now.pv]),
    accountability: shown?.accountability ?? mean([now.va]),
  };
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
    domains: withCurrentFigures(country.iso2, context.hasGovernance ? context.domains : undefined),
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
