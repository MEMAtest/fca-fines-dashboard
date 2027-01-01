import type { Country } from "./countries.js";
import { buildCountryHubView } from "./countryView.js";
import { reviewRoute } from "./countrySanctionsReview.js";
import { COUNTRY_TREATMENT_POLICY_VERSION } from "./countryTreatmentPolicy.js";

/** Same decision as the profile, never infer a checklist from a colour in a client. */
export function countryRecommendedChecks(country: Country, asOf: Date) {
  const { decision, riskV3 } = buildCountryHubView(country, asOf);
  const { renewal } = reviewRoute(riskV3.overlays.sanctions, asOf, country.iso2);
  const scope = (value: typeof decision.enhancedScope) => value === "every"
    ? "for every relationship" : value === "triggers" ? "when a risk trigger is present" : "not by default";
  const alongside = decision.enhancedScope === decision.enhancedScopeOutsideEu
    ? decision.enhancedScope === "every" ? "Apply enhanced checks to every relationship." : null
    : `Enhanced checks: ${scope(decision.enhancedScope)} where the EU high-risk list applies; otherwise ${scope(decision.enhancedScopeOutsideEu)}.`;
  return {
    policyVersion: COUNTRY_TREATMENT_POLICY_VERSION,
    headline: decision.treatmentHeadline,
    guidance: [decision.treatment, alongside, decision.treatmentNote].filter(Boolean).join(" "),
    enhancedScope: decision.enhancedScope,
    enhancedScopeOutsideEu: decision.enhancedScopeOutsideEu,
    checklist: decision.treatmentChecklist,
    ...(renewal ? { euRenewal: renewal } : {}),
  };
}
