import type { CountryFacts } from "./countryRules.js";
import { nameInSentence } from "./nameInSentence.js";
import type { buildCountryView } from "./countryView.js";

/** The parts of a country's record that decide which rules it sets off. */
export const ruleFacts = (view: ReturnType<typeof buildCountryView>): CountryFacts => ({
  iso2: view.country.iso2, name: nameInSentence(view.country.name), sanctionsComplete: view.sanctionsCoverageComplete, imposers: view.attribution.sanctions.imposers,
});
