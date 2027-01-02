import { pageCountries } from "../../../src/data/countryView.js";
import { computeCountryRiskCurrent } from "../../../src/data/countryRiskMethodology.js";
import { assessCountryRiskRelease, type CountryRiskReadiness } from "../../../src/data/countryRiskReadiness.js";
import type { CountryRiskSourceStatus } from "../../../src/data/countryRiskSources.js";

/**
 * What the release gate decides: every place on the list, rated by the method readers see.
 * `generate-score-run.ts --require-ready` stops the weekly and monthly updates on this answer,
 * and a test runs it on every change, so a new place that cannot be rated fails there first and
 * not in an unattended job.
 */
export function countryRiskReleaseReadiness(asOf: Date, sources: CountryRiskSourceStatus[]): CountryRiskReadiness {
  return assessCountryRiskRelease(
    pageCountries().map((country) => computeCountryRiskCurrent(country.iso2, { asOf })),
    sources,
  );
}
