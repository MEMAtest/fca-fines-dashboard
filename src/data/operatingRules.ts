/**
 * What the law requires because of a country alone, for a firm that follows UK,
 * EU or US rules. The three differ, so one answer for everybody is wrong for
 * somebody. Everything else is the firm's own risk assessment.
 *
 * Read from the law itself on RULES_CHECKED_AT:
 *  - UK: Money Laundering Regulations 2017, reg 33(1)(b), (3) and (3A), as amended by SI 2026/621.
 *  - EU: Directive (EU) 2015/849, Article 18a, and Delegated Regulation (EU) 2016/1675.
 *  - US: 31 CFR Part 1010 Subpart F (sections 1010.651, 1010.659, 1010.661) and 1010.610.
 */
import { getCountryByIso2 } from "./countries.js";
import { getCrimeExposure, type CrimeExposureLevel } from "./crimeExposure.js";
import { computeCountryRiskV3, COUNTRY_RISK_V3_PILLAR_WEIGHTS } from "./countryRiskV3.js";
import { EU_HIGH_RISK_LIST, EU_HIGH_RISK_PENDING, isEuHighRiskListed } from "./euHighRiskList.js";
import { getFatfStatus } from "./fatfStatus.js";
import type { ApprovedSanctionsProgram } from "./sanctionsApprovedData.js";
import { inSentence } from "../utils/countryName.js";

export type Place = "UK" | "EU" | "US";
export const PLACES: readonly Place[] = ["UK", "EU", "US"];
export const RULES_CHECKED_AT = "2026-12-28";
export const PLACE_NAMES: Record<Place, string> = { UK: "United Kingdom", EU: "European Union", US: "United States" };

export interface RuleSource { name: string; url: string }
interface PlaceRule {
  /** What makes the rule apply. */
  trigger: string;
  /** What a firm must then do. */
  duty: string;
  /** What the rule does not say, so nobody reads more into it. */
  limit: string;
  sources: RuleSource[];
}

export const PLACE_RULES: Record<Place, PlaceRule> = {
  UK: {
    trigger: "The customer, or either party to a transaction that needs customer checks, is established in a country on the FATF black list.",
    duty: "Do enhanced checks and monitor more closely. That includes finding out more about the customer and its owners, the reason for the business, and where the money and wealth come from. A senior manager must approve it.",
    limit: "“Established” means where a company is registered or mainly run, or where a person lives. Being born there, or holding its passport, does not count. The FATF grey list and the EU list do not trigger this rule, but you should weigh them in your own risk assessment.",
    sources: [
      { name: "Money Laundering Regulations 2017, regulation 33", url: "https://www.legislation.gov.uk/uksi/2017/692/regulation/33" },
      { name: "HM Treasury notice on high-risk countries", url: "https://www.gov.uk/government/publications/money-laundering-advisory-notice-high-risk-third-countries--2" },
    ],
  },
  EU: {
    trigger: "A business relationship or a transaction involves a country on the EU high-risk list.",
    duty: "Do enhanced checks. That includes finding out more about the customer and its owners, the reason for the business, and where the money and wealth come from. A senior manager must approve it, and you must monitor more closely.",
    limit: "“Involves” is wider than the UK rule. Each EU country writes the rule into its own law, so check yours for anything extra. One EU regulation replaces these national rules from 10 July 2027.",
    sources: [
      { name: "Directive (EU) 2015/849, Article 18a", url: "https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:02015L0849-20241230" },
      { name: "EU high-risk list, Regulation (EU) 2016/1675", url: "https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:02016R1675-20260129" },
    ],
  },
  US: {
    trigger: "A US bank or similar firm holds, or could give access to, an account for a bank from North Korea, Iran or Myanmar.",
    duty: "Do not hold accounts for North Korean or Iranian banks, and take reasonable steps to stop them reaching you through another bank. For Myanmar, a 2016 exception allows an account only with special due diligence on the bank.",
    limit: "These rules are about accounts for foreign banks. US law has no general list of countries that forces enhanced checks on every customer. US sanctions apply separately and often go much further. Other US rules limit some technology investment linked to China, and some sharing of Americans’ personal data with China, Cuba, Iran, North Korea, Russia and Venezuela.",
    sources: [
      { name: "US rules on North Korea, Iran and Myanmar (31 CFR 1010, Subpart F)", url: "https://www.ecfr.gov/current/title-31/part-1010/subpart-F" },
      { name: "FinCEN exception for banks from Myanmar, 2016", url: "https://www.fincen.gov/news/news-releases/fincen-issues-exception-prohibition-imposed-section-311-action-against-burma" },
      { name: "US due diligence on foreign bank accounts (31 CFR 1010.610)", url: "https://www.ecfr.gov/current/title-31/section-1010.610" },
    ],
  },
};

/** Country-wide section 311 rules. Other entries in that part of the rules name single banks or groups. */
const US_BANK_ACCOUNT_RULES: Readonly<Record<string, string>> = {
  KP: "US banks must not hold accounts for North Korean banks, and must take reasonable steps to stop them getting access through another bank.",
  IR: "US banks must not hold accounts for Iranian banks, and must take reasonable steps to stop them getting access through another bank, unless US sanctions rules allow it.",
  MM: "US banks may hold an account for a bank from Myanmar only with special due diligence on that bank, under a 2016 exception that can be withdrawn.",
};

export type DutyStatus = "enhanced-checks" | "bank-accounts" | "none";
export interface CountryDuty {
  place: Place;
  status: DutyStatus;
  /** Two or three words for a table. */
  label: string;
  /** One or two sentences. */
  summary: string;
}

export function countryDuty(code: string, place: Place): CountryDuty {
  const iso2 = code.toUpperCase();
  const name = inSentence(getCountryByIso2(iso2)?.name ?? iso2);
  const listing = getFatfStatus(iso2)?.listing;
  const none = (summary: string): CountryDuty => ({ place, status: "none", label: "No automatic checks", summary });
  if (place === "UK") {
    if (listing === "call-for-action") return { place, status: "enhanced-checks", label: "Enhanced checks required", summary: `UK law requires enhanced checks when the customer, or the other party to a transaction, is established in ${name}.` };
    return none(`UK law does not require enhanced checks because of ${name} alone.${listing ? " It is on the FATF grey list, so weigh that in your own risk assessment." : ""}`);
  }
  if (place === "EU") {
    const pending = (EU_HIGH_RISK_PENDING.removed as readonly string[]).includes(iso2) ? " The EU has agreed to take it off the list, but the rule applies until that takes effect."
      : (EU_HIGH_RISK_PENDING.added as readonly string[]).includes(iso2) ? " The EU has agreed to add it to the list, but that has not taken effect yet." : "";
    if (isEuHighRiskListed(iso2)) return { place, status: "enhanced-checks", label: "Enhanced checks required", summary: `EU law requires enhanced checks for any business relationship or transaction that involves ${name}.${pending}` };
    return none(`EU law does not require enhanced checks because of ${name} alone.${pending}`);
  }
  const rule = US_BANK_ACCOUNT_RULES[iso2];
  if (rule) return { place, status: "bank-accounts", label: "Bank account rules", summary: rule };
  return none(`US law does not require enhanced checks because of ${name} alone.`);
}

/**
 * Whether one kind of link is enough for the rule to apply. "yes" when the rule
 * turns on exactly that fact, "depends" when it may but we cannot tell from the
 * link, and "no" when the rule is about something else.
 */
export function linkTriggers(place: Place, type: string): "yes" | "depends" | "no" {
  if (type === "owner_nationality") return "no";
  // The rule is about accounts for foreign banks, so only a bank there can matter.
  if (place === "US") return type === "bank_location" ? "depends" : "no";
  // UK: where the customer or the other party is established. EU: the relationship or a transaction involves the country.
  return (place === "UK" ? ["incorporation"] : ["incorporation", "source_of_funds", "payment_destination"]).includes(type) ? "yes" : "depends";
}

/** What to say when we cannot tell from the link alone. */
export function dependsSummary(code: string, place: Place): string {
  const name = inSentence(getCountryByIso2(code)?.name ?? code);
  if (place === "UK") return `UK law requires enhanced checks if the customer, or the other party to a transaction, is established in ${name}. Find out whether that is so.`;
  if (place === "EU") return `EU law requires enhanced checks if the business relationship or a transaction involves ${name}. Find out whether that is so.`;
  return countryDuty(code, place).summary;
}

/** Countries where the law of this place requires something because of the country alone, by name. */
export function dutyCountries(place: Place): string[] {
  const candidates = place === "EU" ? Object.keys(EU_HIGH_RISK_LIST) : ["KP", "IR", "MM"];
  return candidates.filter((iso2) => countryDuty(iso2, place).status !== "none")
    .sort((a, b) => getCountryByIso2(a)!.name.localeCompare(getCountryByIso2(b)!.name));
}

const IMPOSER: Record<Place, ApprovedSanctionsProgram["imposer"]> = { UK: "UK", EU: "EU", US: "OFAC" };
/** The programmes that bind a firm in this place: its own, not those of the other two. */
export const ownProgrammes = (programs: ApprovedSanctionsProgram[], place: Place) => programs.filter((item) => item.imposer === IMPOSER[place]);

export type ControlRating = "strong" | "fair" | "weak" | "very-weak" | "not-evaluated";
export const CONTROL_LABELS: Record<ControlRating, string> = { strong: "Strong", fair: "Fair", weak: "Weak", "very-weak": "Very weak", "not-evaluated": "Not evaluated" };

/**
 * How good a country's controls are, from its FATF evaluation only: its laws and
 * how well they work, in the same proportions as the score. It says nothing
 * about how much crime there is.
 */
export function controlRating(iso2: string): ControlRating {
  const { effectiveness, safeguards } = computeCountryRiskV3(iso2).pillars;
  if (effectiveness.score === null || safeguards.score === null) return "not-evaluated";
  const { effectiveness: a, safeguards: b } = COUNTRY_RISK_V3_PILLAR_WEIGHTS;
  const risk = (effectiveness.score * a + safeguards.score * b) / (a + b);
  return risk < 3 ? "strong" : risk < 5 ? "fair" : risk < 7 ? "weak" : "very-weak";
}

export interface CrimeAndControls { crime: CrimeExposureLevel; crimeLabel: string; controls: ControlRating; controlsLabel: string }
export function crimeAndControls(iso2: string): CrimeAndControls {
  const crime = getCrimeExposure(iso2);
  const controls = controlRating(iso2);
  return { crime: crime.level, crimeLabel: crime.level === "not-rated" ? "Not rated" : crime.label, controls, controlsLabel: CONTROL_LABELS[controls] };
}
