/** The related country's rating, from the same calls its own page makes, so it cannot drift. */
import { countrySlug, getCountryByIso2 } from "./countries.js";
import { buildCountryHubView } from "./countryView.js";
import { buildCountryRiskV3PublicExplanation } from "./countryRiskV3Presentation.js";
import type { CoveredPlace } from "./coveredPlaces.js";

export function relatedRating(place: CoveredPlace) {
  const country = getCountryByIso2(place.related!)!;
  const { riskV3 } = buildCountryHubView(country);
  return {
    country,
    path: `/countries/${countrySlug(country)}`,
    score: riskV3.score,
    band: riskV3.band,
    status: buildCountryRiskV3PublicExplanation(riskV3).statusLabel,
  };
}
