/** Words and rows for /countries/rules, shared by the page and its prerendered copy. No React imports. */
import { countrySlug, getCountryByIso2 } from "./countries.js";
import { computeCountryRiskV3 } from "./countryRiskV3.js";
import { buildCountryHubView, pageCountries } from "./countryView.js";
import { measureOf, type Measure } from "./customerCheck.js";
import { REGIONAL_LIMITS } from "./occupiedRegions.js";
import { countryDuty, crimeAndControls, dutyCountries, ownProgrammes, type CrimeAndControls, type DutyStatus, type Place } from "./operatingRules.js";

export const RULES_PATH = "/countries/rules";
export const placePath = (place: Place) => `${RULES_PATH}/${place.toLowerCase()}`;
export const placeFromSlug = (slug: string | undefined): Place | null => ({ uk: "UK", eu: "EU", us: "US" } as Record<string, Place>)[slug ?? ""] ?? null;

export const RULES_HEADING = "Country risk under the rules you follow";
export const RULES_INTRO = "UK, EU and US law each treat risky countries differently. Pick yours to see where the law requires something, and where it is your call.";
export const RULES_TITLE = "High-Risk Countries: UK, EU and US Rules Compared | RegActions";
export const RULES_DESCRIPTION = "Which countries trigger enhanced due diligence by law in the UK, the EU and the US, what each rule says, and how crime risk differs from weak controls.";

const count = (place: Place) => dutyCountries(place).length;
export const placeHeading: Record<Place, string> = {
  UK: "High-risk countries under UK rules",
  EU: "High-risk countries under EU rules",
  US: "High-risk countries under US rules",
};
export const placeTitle: Record<Place, string> = {
  UK: "UK High-Risk Countries: Enhanced Due Diligence Rules | RegActions",
  EU: "EU High-Risk Third Countries: List and Rules | RegActions",
  US: "US High-Risk Countries: Section 311 and Sanctions | RegActions",
};
export const placeIntro = (place: Place): string => ({
  UK: `UK law requires enhanced checks because of the country alone for ${count("UK")} countries. For every other country, you decide from your own risk assessment.`,
  EU: `EU law requires enhanced checks because of the country alone for ${count("EU")} countries, those on the EU high-risk list.`,
  US: `US law has no general list of countries that forces enhanced checks on every customer. ${count("US")} countries have special rules about bank accounts, and sanctions apply separately.`,
})[place];

export const SANCTION_LABELS: Record<Measure, string> = {
  "broad-sanctions": "Broad", "partial-sanctions": "Some business", "arms-embargo": "Arms embargo", "named-targets": "Named people or firms", "old-claims": "Old claims only",
};
const SEVERITY = Object.keys(SANCTION_LABELS) as Measure[];

export const CRIME_AND_CONTROLS_HEADING = "Crime and controls are two different things";
export const CRIME_AND_CONTROLS: readonly string[] = [
  "Crime exposure asks how much cybercrime and fraud is linked to a country. Controls ask how good its laws are and how well they work, from its FATF evaluation.",
  "A country can score well on one and badly on the other. The United Kingdom has strong controls and high crime exposure. So a good control rating never means there is nothing to look for.",
  "Neither column is the risk score. Crime exposure never changes the score. Controls count for 65% of it where FATF has evaluated the country, and some scores are raised to a minimum.",
  "Not rated means too few experts named the country to rate it. It does not mean low.",
];

export interface RulesRow extends CrimeAndControls {
  iso2: string;
  name: string;
  href: string;
  status: DutyStatus;
  duty: string;
  dutySummary: string;
  sanctions: string;
  sanctioned: boolean;
  score: number | null;
}

const DUTY_ORDER: DutyStatus[] = ["enhanced-checks", "bank-accounts", "none"];
/** Countries with a legal duty first, then those this place has sanctions on, then the rest by score. */
export function rulesRows(place: Place): RulesRow[] {
  return pageCountries().map((country): RulesRow => {
    const result = computeCountryRiskV3(country.iso2);
    const duty = countryDuty(country.iso2, place);
    const { programs } = result.overlays.sanctions;
    // The same test as the country page: out-of-date evidence never reads as "None".
    const complete = buildCountryHubView(country).sanctionsCoverageComplete;
    const regional = REGIONAL_LIMITS[country.iso2]?.short;
    const measures = ownProgrammes(programs, place).map(measureOf).sort((a, b) => SEVERITY.indexOf(a) - SEVERITY.indexOf(b));
    return {
      iso2: country.iso2, name: country.name, href: `/countries/${countrySlug(country)}`, status: duty.status, duty: duty.label, dutySummary: duty.summary,
      sanctions: measures.length ? SANCTION_LABELS[measures[0]] : regional ?? (complete ? "No country sanctions" : "Check not finished"),
      sanctioned: measures.length > 0 || Boolean(regional), score: result.score, ...crimeAndControls(country.iso2),
    };
  }).sort((a, b) => DUTY_ORDER.indexOf(a.status) - DUTY_ORDER.indexOf(b.status) || Number(b.sanctioned) - Number(a.sanctioned)
    || (b.score ?? -1) - (a.score ?? -1) || a.name.localeCompare(b.name));
}

export const dutyNames = (place: Place) => dutyCountries(place).map((iso2) => getCountryByIso2(iso2)!);
export const RULES_LIMITS = "This is a plain summary, not legal advice. Sanctions here means country programmes. You still need to screen the names of people and companies: some lists name people linked to a country, such as the EU’s on Moldova, without being sanctions on it.";
