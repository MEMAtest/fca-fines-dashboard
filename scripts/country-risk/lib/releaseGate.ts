import { pageCountries } from "../../../src/data/countryView.js";
import { computeCountryRiskCurrent } from "../../../src/data/countryRiskMethodology.js";
import { assessCountryRiskRelease, type CountryRiskReadiness } from "../../../src/data/countryRiskReadiness.js";
import { countryRiskSourcesAsOf, type CountryRiskSourceStatus } from "../../../src/data/countryRiskSources.js";

/**
 * The sources the gate holds to their age limits: the FATF lists and assessments, the sanctions
 * record, and the World Bank figures a published rating uses. The 2024 World Bank copy belongs to
 * the retired 2.0.0 model only, and must not stop an update when it ages.
 */
export function releaseGateSources(asOf: Date): CountryRiskSourceStatus[] {
  return countryRiskSourcesAsOf(asOf, undefined, "v3");
}

/**
 * What the release gate decides: every place on the list, rated by the method readers see, on
 * sources that are in date. `generate-score-run.ts --require-ready` stops the weekly and monthly
 * updates on this answer, and a test runs it on every change, so a new place that cannot be rated
 * fails there first and not in an unattended job.
 */
export function countryRiskReleaseReadiness(
  asOf: Date,
  sources: CountryRiskSourceStatus[] = releaseGateSources(asOf),
): CountryRiskReadiness {
  return assessCountryRiskRelease(
    pageCountries().map((country) => computeCountryRiskCurrent(country.iso2, { asOf })),
    sources,
  );
}
