/**
 * Customer check: the countries linked to one customer in, one explained result out.
 *
 * It takes countries only, never a name or any other personal detail. The riskiest
 * link sets the level, because an average would let three safe countries hide one that
 * matters. Nationality alone never sets it. Legal restrictions are reported beside the
 * level, not inside it. The review and checks may be stricter than the current
 * rating, including where a change of method lowered that rating.
 */
import { EU_HIGH_RISK_CHECKED_AT, EU_HIGH_RISK_SOURCE_URL, isEuHighRiskListed } from "./euHighRiskList.js";
import { REGIONAL_LIMITS } from "./occupiedRegions.js";
import { countryDuty, dependsSummary, linkTriggers, PLACE_RULES, PLACES, RULES_CHECKED_AT, type CountryDuty, type Place } from "./operatingRules.js";
import { inSentence as the } from "../utils/countryName.js";
import type { EnhancedScope } from "./countryDecision.js";
import { countryTreatmentPolicy } from "./countryTreatmentPolicy.js";
import { reviewRoute } from "./countrySanctionsReview.js";
import { renewalText } from "./euSanctionsRenewal.js";
import { buildCountryHubView } from "./countryView.js";
import { computeCountryRiskV3, COUNTRY_RISK_V3_METHODOLOGY_VERSION, type CountryRiskV3Result } from "./countryRiskV3.js";
import { countrySlug, getCountryByIso2, type Country } from "./countries.js";
import { FATF_SOURCE_URL, FATF_VERIFIED_AT } from "./fatfStatus.js";
import type { ApprovedSanctionsProgram } from "./sanctionsApprovedData.js";

export const CUSTOMER_CHECK_VERSION = "1.3.0";
export const MAX_LINKS = 20;
/** How many countries the first sentence names before it says "and N more". */
const MAX_NAMED = 3;

interface LinkRule {
  label: string;
  /** Reads after a country: "Russia, where the money comes from". */
  where: string;
  /** False for a link that prompts a question but can never raise the level. */
  setsLevel: boolean;
  /** What to do when this link matters. `country` may be several, joined with "and". */
  check: (country: string) => string;
}

export const LINK_TYPES = {
  incorporation: { label: "Company registered in", where: "where the company is registered", setsLevel: true, check: (c) => `Get the company record from the official register in ${c}, and confirm who owns and controls it.` },
  tax_residence: { label: "Pays tax in", where: "where the customer pays tax", setsLevel: true, check: (c) => `Ask for proof of tax residence in ${c}, and why the customer pays tax there.` },
  owner_residence: { label: "Owner lives in", where: "where the owner lives", setsLevel: true, check: (c) => `Confirm the owner's identity and address in ${c}, and how they made their wealth.` },
  owner_nationality: { label: "Owner's nationality", where: "the owner's nationality", setsLevel: false, check: (c) => `Screen the owner against sanctions lists, because of the sanctions linked to ${c}. Nationality does not raise the risk level.` },
  source_of_funds: { label: "Money comes from", where: "where the money comes from", setsLevel: true, check: (c) => `Get evidence of how the money from ${c} was earned, and which banks it passed through.` },
  payment_destination: { label: "Sends payments to", where: "where payments go", setsLevel: true, check: (c) => `Ask who is paid in ${c} and why, and screen them and their bank.` },
  operating_market: { label: "Does business in", where: "where the customer does business", setsLevel: true, check: (c) => `Ask what the customer does in ${c}, with whom, and how much of the business it is.` },
  bank_location: { label: "Banks in", where: "where the customer banks", setsLevel: true, check: (c) => `Confirm that any bank in ${c} is licensed and properly supervised, and that the account is in the customer's name.` },
} as const satisfies Record<string, LinkRule>;

export type LinkType = keyof typeof LINK_TYPES;
export type CheckLevel = "low" | "moderate" | "high" | "very-high";
/** From most to least restrictive. "old-claims" bars settling certain old claims and leaves ordinary business alone. */
export type Restriction = "broad-sanctions" | "partial-sanctions" | "not-confirmed" | "occupied-regions" | "arms-embargo" | "named-targets" | "old-claims" | "none";
export type HumanReview = "required" | "recommended" | "not-indicated" | "more-information-needed";

export interface CustomerLink { type: LinkType; country: string }

export interface CheckedLink {
  type: LinkType;
  label: string;
  where: string;
  setsLevel: boolean;
  country: { iso2: string; name: string; profileUrl: string };
  score: number | null;
  level: CheckLevel | null;
  provisional: boolean;
  fatf: "black-list" | "grey-list" | "not-listed";
  euHighRiskList: boolean;
  restriction: Restriction;
  sanctionsBy: string[];
}

/** What the law requires because of the countries alone, for a firm under one set of rules. */
export interface RulesResult {
  place: Place;
  /** True only when a link is of the kind the law turns on. */
  dutyApplies: boolean;
  /** One line for each country with a duty, or one line saying there is none. */
  summary: string[];
  /** `applies` is "depends" when the law may apply but the link alone does not settle it. */
  duties: Array<{ country: string; applies: "yes" | "depends"; status: Exclude<CountryDuty["status"], "none">; summary: string }>;
}

export interface CustomerCheckResult {
  checkVersion: string;
  methodologyVersion: string;
  checkedAt: string;
  /** Null when a link that sets the level has no score, unless another link is already very high. */
  level: CheckLevel | null;
  /** The links that set the level; more than one when they tie. */
  drivenBy: Array<{ type: LinkType; country: string }>;
  legalRestrictions: Array<{ country: string; restriction: Exclude<Restriction, "none">; summary: string }>;
  /** Null unless the rules to follow were chosen. */
  rules: RulesResult | null;
  humanReview: HumanReview;
  /** `humanReview` in one sentence, ready to show. */
  nextStep: string;
  reasons: string[];
  checks: string[];
  links: CheckedLink[];
  sources: Array<{ name: string; url: string; checkedAt: string | null }>;
  limits: string;
}

export const CUSTOMER_CHECK_LIMITS =
  "This result covers countries only. It does not screen people or companies against sanctions lists, and it is not a decision to accept or refuse a customer.";

export const LEVEL_LABELS: Record<CheckLevel, string> = { low: "Lower risk", moderate: "Moderate risk", high: "High risk", "very-high": "Very high risk" };
export const NEXT_STEPS: Record<HumanReview, string> = {
  required: "A person should review this customer before you go ahead.",
  recommended: "A person should look at this customer.",
  "not-indicated": "Nothing here calls for an extra review.",
  "more-information-needed": "Add where the customer is based, does business or gets its money.",
};

export class CustomerCheckInputError extends Error {}

const ORDER: CheckLevel[] = ["low", "moderate", "high", "very-high"];
const WORDS: Record<CheckLevel, string> = { low: "lower", moderate: "moderate", high: "high", "very-high": "very high" };
const IMPOSERS: Record<string, string> = { OFAC: "US", UK: "UK", EU: "EU", UN: "UN" };
const list = (items: string[]) => (items.length < 2 ? items.join("") : `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`);
const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
const unique = <T>(items: T[]) => [...new Set(items)];

/** Turns a request body into links, or explains in one sentence what is wrong with it. */
export function readCustomerLinks(body: unknown): CustomerLink[] {
  const example = 'Send {"links":[{"type":"incorporation","country":"GB"}]}.';
  if (!body || typeof body !== "object" || Array.isArray(body)) throw new CustomerCheckInputError(`The request needs a JSON object. ${example}`);
  const extra = Object.keys(body).filter((key) => key !== "links" && key !== "rules");
  if (extra.length) throw new CustomerCheckInputError(`Only "links" and "rules" are accepted. Do not send names or other personal details.`);
  const links = (body as { links?: unknown }).links;
  if (!Array.isArray(links) || links.length === 0) throw new CustomerCheckInputError(`Send at least one link. ${example}`);
  if (links.length > MAX_LINKS) throw new CustomerCheckInputError(`Send ${MAX_LINKS} links or fewer.`);
  return links.map((link: unknown, index) => {
    const at = `Link ${index + 1}`;
    if (!link || typeof link !== "object" || Array.isArray(link)) throw new CustomerCheckInputError(`${at} needs a type and a country.`);
    if (Object.keys(link).some((key) => key !== "type" && key !== "country")) throw new CustomerCheckInputError(`${at} accepts only "type" and "country". Do not send names or other personal details.`);
    const { type, country } = link as { type?: unknown; country?: unknown };
    if (typeof type !== "string" || !Object.keys(LINK_TYPES).includes(type)) throw new CustomerCheckInputError(`${at} has an unknown type. Use one of: ${Object.keys(LINK_TYPES).join(", ")}.`);
    const iso2 = typeof country === "string" ? country.trim().toUpperCase() : "";
    if (!/^[A-Z]{2}$/.test(iso2) || !getCountryByIso2(iso2)) throw new CustomerCheckInputError(`${at} has a country we do not cover. Use a two-letter ISO code, such as GB.`);
    return { type: type as LinkType, country: iso2 };
  });
}

/** The rules the caller's firm follows, or null to see what matters under all three. */
export function readPlace(body: unknown): Place | null {
  const value = (body as { rules?: unknown } | null)?.rules;
  if (value === undefined || value === null) return null;
  if (typeof value !== "string" || !PLACES.includes(value as Place)) throw new CustomerCheckInputError(`"rules" must be one of: ${PLACES.join(", ")}. Leave it out to see all three.`);
  return value as Place;
}

export type Measure = Exclude<Restriction, "not-confirmed" | "occupied-regions" | "none">;
const SEVERITY: Restriction[] = ["broad-sanctions", "partial-sanctions", "not-confirmed", "occupied-regions", "arms-embargo", "named-targets", "old-claims", "none"];
const PHRASES: Record<Measure, (by: string) => string> = {
  "broad-sanctions": (by) => `broad sanctions from the ${by}`,
  "partial-sanctions": (by) => `sanctions from the ${by} that restrict some kinds of business`,
  "arms-embargo": (by) => `an arms embargo from the ${by}`,
  "named-targets": (by) => `sanctions from the ${by} on named people or companies`,
  "old-claims": (by) => `a bar from the ${by} on settling certain old claims`,
};
const ACTIONS: Record<Measure, string> = {
  "broad-sanctions": "Get legal or sanctions advice before going ahead, and screen everyone involved.",
  "partial-sanctions": "Check whether this business, payment or bank is covered, and screen everyone involved.",
  "arms-embargo": "Check for military or related goods, and screen everyone involved.",
  "named-targets": "Screen everyone involved.",
  "old-claims": "This does not restrict ordinary business.",
};

/** What a programme does, read from its recorded measures. The catalogue files arms embargoes and claims clauses as "sectoral". */
export function measureOf({ tier, program, measures }: ApprovedSanctionsProgram): Measure {
  if (tier === "comprehensive") return "broad-sanctions";
  if (/satisfying of certain claims/i.test(program)) return "old-claims";
  if (tier === "targeted") return "named-targets";
  const wider = measures.some((measure) => ["asset-freeze", "commodity-restriction", "import-restriction"].includes(measure));
  return measures.includes("arms-embargo") && !wider ? "arms-embargo" : "partial-sanctions";
}

/** Names everyone who imposes something, each once, under the most restrictive thing it does. */
function restrictionFor(country: string, result: CountryRiskV3Result, asOf: Date): { restriction: Restriction; by: string[]; summary: string } {
  const { programs } = result.overlays.sanctions;
  // The same test as the country page: evidence that is unfinished or out of date is never "no sanctions".
  const { route, renewal } = reviewRoute(result.overlays.sanctions, asOf, result.iso2);
  const complete = !route.startsWith("verify-");
  const strongest = Object.keys(IMPOSERS).flatMap((key) => {
    const measures = programs.filter((item) => item.imposer === key).map(measureOf).sort((a, b) => SEVERITY.indexOf(a) - SEVERITY.indexOf(b));
    return measures.length ? [{ by: IMPOSERS[key], measure: measures[0] }] : [];
  });
  const kinds = (Object.keys(PHRASES) as Measure[]).filter((kind) => strongest.some((item) => item.measure === kind));
  const top = kinds[0];
  if (!complete && top !== "broad-sanctions" && top !== "partial-sanctions") {
    const action = top && top !== "old-claims" ? ` ${ACTIONS[top]}` : "";
    if (renewal) return { restriction: "not-confirmed", by: strongest.map(item => item.by), summary: renewalText(renewal) + action };
    return { restriction: "not-confirmed", by: strongest.map((item) => item.by), summary: `We have not finished checking sanctions on ${country}. Check the official lists before relying on this result.${action}` };
  }
  if (!top && REGIONAL_LIMITS[result.iso2]) {
    return { restriction: "occupied-regions", by: ["UK", "EU", "US"], summary: `${capital(country)} itself is not under sanctions, but ${REGIONAL_LIMITS[result.iso2].clause}. Find out which region the customer or payment is in.` };
  }
  if (!top) return { restriction: "none", by: [], summary: "" };
  const phrases = kinds.map((kind) => PHRASES[kind](list(strongest.filter((item) => item.measure === kind).map((item) => item.by))));
  const lead = complete ? `${capital(country)} is under`
    : renewal ? `${renewalText(renewal)} Check the scope of these recorded measures:`
    : `We have not finished checking sanctions on ${country}. Confirm the dates and scope of these recorded measures before proceeding:`;
  return { restriction: top, by: strongest.map((item) => item.by), summary: `${lead} ${phrases.join(", plus ")}. ${ACTIONS[top]}` };
}

export function runCustomerCheck(links: CustomerLink[], asOf: Date = new Date(), place: Place | null = null): CustomerCheckResult {
  const results = new Map<string, CountryRiskV3Result>();
  const scopes = new Map<string, EnhancedScope>();
  const summaries = new Map<string, string>();
  const checked: CheckedLink[] = unique(links.map((link) => `${link.type}:${link.country}`)).map((key) => {
    const [type, iso2] = key.split(":") as [LinkType, string];
    const country = getCountryByIso2(iso2) as Country;
    const result = results.get(iso2) ?? computeCountryRiskV3(iso2, { asOf });
    const { restriction, by, summary } = restrictionFor(the(country.name), result, asOf);
    if (!results.has(iso2)) {
      results.set(iso2, result);
      summaries.set(iso2, summary);
      // The published country report decides who needs enhanced checks, so the two can never disagree.
      const { decision } = buildCountryHubView(country, asOf);
      scopes.set(iso2, place === null || place === "EU" ? decision.enhancedScope : decision.enhancedScopeOutsideEu);
    }
    const listing = result.overlays.fatf.listing;
    return {
      type, label: LINK_TYPES[type].label, where: LINK_TYPES[type].where, setsLevel: LINK_TYPES[type].setsLevel,
      country: { iso2, name: country.name, profileUrl: `https://regactions.com/countries/${countrySlug(country)}` },
      score: result.score, level: result.band, provisional: result.status !== "complete",
      fatf: listing === "call-for-action" ? "black-list" : listing ? "grey-list" : "not-listed",
      euHighRiskList: isEuHighRiskListed(iso2), restriction, sanctionsBy: by,
    };
  });

  const deciding = checked.filter((link) => link.setsLevel);
  const top = Math.max(-1, ...deciding.map((link) => (link.level ? ORDER.indexOf(link.level) : -1)));
  const unscored = deciding.some((link) => link.level === null);
  const level = top < 0 || (unscored && ORDER[top] !== "very-high") ? null : ORDER[top];
  const drivers = level ? deciding.filter((link) => link.level === level).sort((x, y) => y.score! - x.score!) : [];

  // One entry per country, the most restrictive first. Nationality is left out: a passport
  // is a reason to screen a person, not a legal restriction on the customer.
  const countries = [...new Map(deciding.map((link) => [link.country.iso2, link])).values()];
  // Only links which set the level can trigger the treatment minimum. Keep the
  // published level, driver selection and legal restrictions independent of it.
  const controls = (link: CheckedLink) => countryTreatmentPolicy(link.country.iso2, link.level);
  const retained = countries.filter((link) => controls(link).retained);
  const high = countries.some((link) => controls(link).controlBand === "high");
  const veryHigh = countries.some((link) => controls(link).controlBand === "very-high");
  const legalRestrictions = countries
    .filter((link) => link.restriction !== "none")
    .sort((a, b) => SEVERITY.indexOf(a.restriction) - SEVERITY.indexOf(b.restriction))
    .map((link) => ({ country: link.country.iso2, restriction: link.restriction as Exclude<Restriction, "none">, summary: summaries.get(link.country.iso2)! }));
  const names = (links: CheckedLink[]) => list(unique(links.map((link) => the(link.country.name))));
  const areOn = (links: CheckedLink[]) => `${capital(names(links))} ${links.length === 1 ? "is" : "are"} on`;

  const reasons: string[] = [];
  if (level === "low") {
    reasons.push("Every country that counts towards the level is in the Lower risk band.");
  } else if (level) {
    const shown = drivers.slice(0, MAX_NAMED).map((link) => `${the(link.country.name)}, ${link.where} (${link.score!.toFixed(1)} out of 10)`);
    if (drivers.length > MAX_NAMED) shown.push(`${drivers.length - MAX_NAMED} more, listed under the countries checked`);
    reasons.push(`The level is ${WORDS[level]} because of ${shown.length > 1 ? `${shown.slice(0, -1).join("; ")}; and ${shown[shown.length - 1]}` : shown[0]}.`);
  } else if (deciding.length === 0) {
    reasons.push("Nationality alone does not set a risk level. Add where the customer is based, does business or gets its money.");
  } else {
    reasons.push(`We cannot give an overall level, because we have no score for ${names(deciding.filter((link) => !link.level))}.`);
  }
  const black = countries.filter((link) => link.fatf === "black-list");
  const grey = countries.filter((link) => link.fatf === "grey-list");
  const euListed = countries.filter((link) => link.euHighRiskList);
  const provisional = countries.filter((link) => link.provisional);
  if (black.length) reasons.push(`${areOn(black)} the FATF black list.`);
  if (grey.length) reasons.push(`${areOn(grey)} the FATF grey list.`);
  if (euListed.length) reasons.push(`${areOn(euListed)} the EU list of high-risk countries for money laundering.`);
  if (provisional.length) reasons.push(`Less data is available for ${names(provisional)}, so ${provisional.length === 1 ? "that score is" : "those scores are"} provisional.`);
  if (retained.length) reasons.push(`Keep the existing checks for ${names(retained)}. A lower rating under the revised method is not evidence that controls have improved.`);
  reasons.push(...legalRestrictions.filter((item) => item.restriction === "old-claims").map((item) => item.summary));

  const legal = (kinds: Restriction[]) => deciding.some((link) => kinds.includes(link.restriction));
  const screenOwner = checked.filter((link) => !link.setsLevel && link.restriction !== "none" && link.restriction !== "old-claims");
  const needsReview = level === null || veryHigh || black.length > 0 || legal(["broad-sanctions", "partial-sanctions", "not-confirmed"]);
  const worthReview = high || grey.length + euListed.length + provisional.length + screenOwner.length > 0 || legal(["arms-embargo", "named-targets"]);

  const checks = legalRestrictions.filter((item) => item.restriction !== "old-claims").map((item) => item.summary);
  const enhanced = countries.filter((link) => scopes.get(link.country.iso2) === "every");
  if (enhanced.length) checks.push(`Carry out enhanced due diligence, because of ${names(enhanced)}.`);
  else if (high) checks.push("Decide whether this customer needs enhanced due diligence, and record why.");
  if (black.length) checks.push(`FATF calls for enhanced due diligence on ${names(black)}${place === null ? ", and UK rules require it when the customer or the other party is based there" : ""}.`);
  const countermeasures = black.filter((link) => results.get(link.country.iso2)!.overlays.fatf.requiredAction === "countermeasures");
  if (countermeasures.length) checks.push(`FATF also calls for countermeasures against ${names(countermeasures)}, so check whether you can deal with this customer at all.`);
  if (euListed.length && place === null) checks.push(`EU firms must apply enhanced checks because of ${names(euListed)}.`);

  const matters = (link: CheckedLink) => {
    const { controlBand } = controls(link);
    return controlBand === null || controlBand === "high" || controlBand === "very-high" || link.fatf !== "not-listed" || link.euHighRiskList || !["none", "old-claims"].includes(link.restriction);
  };
  // One line for each kind of link, starting with the riskiest country, however many countries were sent.
  const worst = [...deciding].filter(matters).concat(screenOwner).sort((a, b) => (b.score ?? 11) - (a.score ?? 11));
  checks.push(...unique(worst.map((link) => link.type)).map((type) => LINK_TYPES[type].check(names(worst.filter((link) => link.type === type)))));
  if (countries.length >= 3) checks.push("Ask why the customer is spread across these countries, and check that the answer makes business sense.");
  if (deciding.length && !checks.length) checks.push(countries.every((link) => controls(link).controlBand === "low") ? "Carry out your normal customer checks." : "Carry out your normal customer checks, and go further if anything looks unusual.");

  const duties = place === null ? [] : countries.flatMap((link) => {
    const duty = countryDuty(link.country.iso2, place);
    const triggers = deciding.filter((item) => item.country.iso2 === link.country.iso2).map((item) => linkTriggers(place, item.type));
    if (duty.status === "none" || triggers.every((item) => item === "no")) return [];
    const applies = triggers.includes("yes") ? "yes" as const : "depends" as const;
    return [{ country: link.country.iso2, applies, status: duty.status, summary: applies === "yes" ? duty.summary : dependsSummary(link.country.iso2, place) }];
  });
  const rules: RulesResult | null = place === null || !countries.length ? null : {
    place, duties, dutyApplies: duties.some((duty) => duty.applies === "yes"),
    summary: duties.length ? duties.map((duty) => duty.summary)
      : [`${place} law does not require enhanced checks because of ${countries.length === 1 ? "this country" : "these countries"} alone. Decide from your own risk assessment.`],
  };

  const programmes = [...results.values()].flatMap((result) => result.overlays.sanctions.programs);
  const sources = [
    { name: "RegActions country risk method", url: "https://regactions.com/countries/methodology", checkedAt: asOf.toISOString().slice(0, 10) as string | null },
    { name: "FATF black and grey lists", url: FATF_SOURCE_URL, checkedAt: FATF_VERIFIED_AT },
    { name: "EU list of high-risk countries", url: EU_HIGH_RISK_SOURCE_URL, checkedAt: EU_HIGH_RISK_CHECKED_AT },
    ...(place ? PLACE_RULES[place].sources.map((source) => ({ ...source, checkedAt: RULES_CHECKED_AT as string | null })) : []),
    ...programmes.map((item) => ({
      name: `${IMPOSERS[item.imposer] ?? item.imposer}: ${item.program}`,
      // The UN records share one general source page; the committee page is the one about this country.
      url: (item.imposer === "UN" && item.officialGuidanceUrl) || item.sourceUrl, checkedAt: item.reviewed ?? null,
    })),
  ];

  const humanReview: HumanReview = !deciding.length && !screenOwner.length ? "more-information-needed" : !deciding.length ? "recommended" : needsReview ? "required" : worthReview ? "recommended" : "not-indicated";
  return {
    checkVersion: CUSTOMER_CHECK_VERSION,
    methodologyVersion: COUNTRY_RISK_V3_METHODOLOGY_VERSION,
    checkedAt: asOf.toISOString(),
    level,
    drivenBy: drivers.map((link) => ({ type: link.type, country: link.country.iso2 })),
    legalRestrictions,
    rules,
    humanReview,
    nextStep: NEXT_STEPS[humanReview],
    reasons,
    checks: unique(checks),
    links: checked,
    sources: [...new Map(sources.map((source) => [`${source.name} ${source.url}`, source])).values()],
    limits: CUSTOMER_CHECK_LIMITS,
  };
}
