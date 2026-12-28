/**
 * Customer check: the countries linked to one customer in, one explained result out.
 *
 * It takes countries only, never a name or any other personal detail. The riskiest
 * link sets the level, because an average would let three safe countries hide one that
 * matters. Nationality alone never sets it. Legal restrictions are reported beside the
 * level, not inside it: Cuba scores as moderate and is still under full US sanctions.
 */
import { EU_HIGH_RISK_CHECKED_AT, EU_HIGH_RISK_SOURCE_URL, isEuHighRiskListed } from "./euHighRiskList.js";
import { NARROW_MEASURE } from "./countryDecision.js";
import { computeCountryRiskV3, COUNTRY_RISK_V3_METHODOLOGY_VERSION, type CountryRiskV3Result } from "./countryRiskV3.js";
import { countrySlug, getCountryByIso2, type Country } from "./countries.js";
import { FATF_SOURCE_URL, FATF_VERIFIED_AT } from "./fatfStatus.js";

export const CUSTOMER_CHECK_VERSION = "1.0.0";
export const MAX_LINKS = 20;

interface LinkRule {
  label: string;
  /** Reads after a country: "Russia, where the money comes from". */
  where: string;
  /** False for a link that prompts a question but can never raise the level. */
  setsLevel: boolean;
  /** What to do when this link is the one that matters. */
  check: (country: string) => string;
}

export const LINK_TYPES = {
  incorporation: { label: "Company registered in", where: "where the company is registered", setsLevel: true, check: (c) => `Get the company's record from the official register in ${c}, and confirm who owns and controls it.` },
  tax_residence: { label: "Pays tax in", where: "where the customer pays tax", setsLevel: true, check: (c) => `Ask for proof of tax residence in ${c}, and why the customer pays tax there.` },
  owner_residence: { label: "Owner lives in", where: "where the owner lives", setsLevel: true, check: (c) => `Confirm the owner's identity and address in ${c}, and how they made their wealth.` },
  owner_nationality: { label: "Owner's nationality", where: "the owner's nationality", setsLevel: false, check: (c) => `Screen the owner against sanctions lists, because of the sanctions linked to ${c}. Nationality does not raise the risk level.` },
  source_of_funds: { label: "Money comes from", where: "where the money comes from", setsLevel: true, check: (c) => `Get evidence of how the money from ${c} was earned, and which banks it passed through.` },
  payment_destination: { label: "Sends payments to", where: "where payments go", setsLevel: true, check: (c) => `Ask who is paid in ${c} and why, and screen them and their bank.` },
  operating_market: { label: "Does business in", where: "where the customer does business", setsLevel: true, check: (c) => `Ask what the customer does in ${c}, with whom, and how much of the business it is.` },
  bank_location: { label: "Banks in", where: "where the customer banks", setsLevel: true, check: (c) => `Confirm the bank in ${c} is licensed and properly supervised, and that the account is in the customer's name.` },
} as const satisfies Record<string, LinkRule>;

export type LinkType = keyof typeof LINK_TYPES;
export type CheckLevel = "low" | "moderate" | "high" | "very-high";
export type Restriction = "broad-sanctions" | "partial-sanctions" | "named-targets" | "not-confirmed" | "none";
export type HumanReview = "required" | "recommended" | "not-indicated";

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

export interface CustomerCheckResult {
  checkVersion: string;
  methodologyVersion: string;
  checkedAt: string;
  /** Null when a link that sets the level has no score, unless another link is already very high. */
  level: CheckLevel | null;
  /** The links that set the level; more than one when they tie. */
  drivenBy: Array<{ type: LinkType; country: string }>;
  legalRestrictions: Array<{ country: string; restriction: Exclude<Restriction, "none">; summary: string }>;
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

export const LEVEL_LABELS: Record<CheckLevel, string> = { low: "Low risk", moderate: "Moderate risk", high: "High risk", "very-high": "Very high risk" };
export const NEXT_STEPS: Record<HumanReview, string> = {
  required: "A person should review this customer before you go ahead.",
  recommended: "A person should look at this customer.",
  "not-indicated": "Nothing here calls for an extra review.",
};

export class CustomerCheckInputError extends Error {}

const ORDER: CheckLevel[] = ["low", "moderate", "high", "very-high"];
const WORDS: Record<CheckLevel, string> = { low: "low", moderate: "moderate", high: "high", "very-high": "very high" };
const IMPOSERS: Record<string, string> = { OFAC: "US", UK: "UK", EU: "EU", UN: "UN" };
const list = (items: string[]) => (items.length < 2 ? items.join("") : `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`);
/** "the United Kingdom", but "Russia". */
const the = (name: string) => (/^(United |Netherlands|Philippines|Bahamas|Gambia|Maldives|Marshall|Solomon|Comoros|Seychelles|Democratic Republic|Republic of|Dominican Republic|Central African|Cayman|British Virgin|Turks|Cook Islands|Faroe|Isle of Man|US Virgin)/.test(name) ? `the ${name}` : name);
const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
const unique = <T>(items: T[]) => [...new Set(items)];

/** Turns a request body into links, or explains in one sentence what is wrong with it. */
export function readCustomerLinks(body: unknown): CustomerLink[] {
  const example = 'Send {"links":[{"type":"incorporation","country":"GB"}]}.';
  if (!body || typeof body !== "object" || Array.isArray(body)) throw new CustomerCheckInputError(`The request needs a JSON object. ${example}`);
  const extra = Object.keys(body).filter((key) => key !== "links");
  if (extra.length) throw new CustomerCheckInputError(`Only "links" is accepted. Do not send names or other personal details.`);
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

function restrictionFor(result: CountryRiskV3Result): { restriction: Restriction; by: string[] } {
  const { programs, coverageComplete } = result.overlays.sanctions;
  const by = (items: typeof programs) => Object.keys(IMPOSERS).filter((key) => items.some((item) => item.imposer === key)).map((key) => IMPOSERS[key]);
  const full = programs.filter((item) => item.tier === "comprehensive");
  if (full.length) return { restriction: "broad-sanctions", by: by(full) };
  const sectoral = programs.filter((item) => item.tier === "sectoral" && !NARROW_MEASURE.test(item.program));
  if (sectoral.length) return { restriction: "partial-sanctions", by: by(sectoral) };
  if (!coverageComplete) return { restriction: "not-confirmed", by: [] };
  return programs.length ? { restriction: "named-targets", by: by(programs) } : { restriction: "none", by: [] };
}

function restrictionSummary(country: string, restriction: Restriction, by: string[]): string {
  if (restriction === "broad-sanctions") return `${capital(country)} is under broad sanctions from the ${list(by)}. Get legal or sanctions advice before going ahead.`;
  if (restriction === "partial-sanctions") return `${capital(country)} is under sanctions from the ${list(by)} on parts of its economy. Check whether this business, payment or bank is covered.`;
  if (restriction === "named-targets") return `The ${list(by)} sanction${by.length === 1 ? "s" : ""} named people, companies or goods linked to ${country}. Screen everyone involved.`;
  return `We have not finished checking sanctions on ${country}. Check the official lists before relying on this result.`;
}

export function runCustomerCheck(links: CustomerLink[], asOf: Date = new Date()): CustomerCheckResult {
  const results = new Map<string, CountryRiskV3Result>();
  const checked: CheckedLink[] = unique(links.map((link) => `${link.type}:${link.country}`)).map((key) => {
    const [type, iso2] = key.split(":") as [LinkType, string];
    const country = getCountryByIso2(iso2) as Country;
    const result = results.get(iso2) ?? computeCountryRiskV3(iso2, { asOf });
    results.set(iso2, result);
    const { restriction, by } = restrictionFor(result);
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
  const drivers = level ? deciding.filter((link) => link.level === level) : [];

  // One entry per country, the most restrictive first. Nationality is left out: a passport
  // is a reason to screen a person, not a legal restriction on the customer.
  const severity: Restriction[] = ["broad-sanctions", "partial-sanctions", "not-confirmed", "named-targets"];
  const countries = [...new Map(deciding.map((link) => [link.country.iso2, link])).values()];
  const legalRestrictions = countries
    .filter((link) => link.restriction !== "none")
    .sort((a, b) => severity.indexOf(a.restriction) - severity.indexOf(b.restriction))
    .map((link) => ({ country: link.country.iso2, restriction: link.restriction as Exclude<Restriction, "none">, summary: restrictionSummary(the(link.country.name), link.restriction, link.sanctionsBy) }));

  const reasons: string[] = [];
  if (level) {
    const names = drivers.map((link) => `${the(link.country.name)}, ${link.where} (${link.score!.toFixed(1)} out of 10)`);
    reasons.push(level === "low" ? "Every country that counts towards the level has a low score." : `The level is ${WORDS[level]} because of ${names.join("; and ")}.`);
  } else if (deciding.length === 0) {
    reasons.push("Nationality alone does not set a risk level. Add where the customer is based, does business or gets its money.");
  } else {
    reasons.push(`We cannot give an overall level, because we have no score for ${list(unique(deciding.filter((link) => !link.level).map((link) => the(link.country.name))))}.`);
  }
  for (const link of countries) {
    if (link.fatf === "black-list") reasons.push(`${capital(the(link.country.name))} is on the FATF black list.`);
    if (link.fatf === "grey-list") reasons.push(`${capital(the(link.country.name))} is on the FATF grey list.`);
    if (link.euHighRiskList) reasons.push(`${capital(the(link.country.name))} is on the EU list of high-risk countries for money laundering.`);
    if (link.provisional) reasons.push(`The score for ${the(link.country.name)} is provisional, because less data is available.`);
  }

  const legal = (kinds: Restriction[]) => deciding.some((link) => kinds.includes(link.restriction));
  const needsReview = level === null || level === "very-high" || legal(["broad-sanctions", "partial-sanctions", "not-confirmed"]) || deciding.some((link) => link.fatf === "black-list");
  const worthReview = level === "high" || legal(["named-targets"]) || deciding.some((link) => link.fatf === "grey-list" || link.euHighRiskList || link.provisional)
    || checked.some((link) => !link.setsLevel && link.restriction !== "none");

  const matters = (link: CheckedLink) =>
    link.restriction !== "none" || (link.setsLevel && (link.level === null || link.level === "high" || link.level === "very-high" || link.fatf !== "not-listed" || link.euHighRiskList));
  const checks = legalRestrictions.map((item) => item.summary);
  checks.push(...checked.filter(matters).sort((a, b) => (b.score ?? 11) - (a.score ?? 11)).map((link) => LINK_TYPES[link.type].check(the(link.country.name))));
  if (new Set(deciding.map((link) => link.country.iso2)).size >= 3) checks.push("Ask why the customer is spread across these countries, and check that the answer makes business sense.");
  if (checks.length === 0) checks.push("Carry out your normal customer checks.");

  const programmes = [...results.values()].flatMap((result) => result.overlays.sanctions.programs);
  const sources = [
    { name: "RegActions country risk method", url: "https://regactions.com/countries/methodology", checkedAt: asOf.toISOString().slice(0, 10) as string | null },
    { name: "FATF black and grey lists", url: FATF_SOURCE_URL, checkedAt: FATF_VERIFIED_AT },
    { name: "EU list of high-risk countries", url: EU_HIGH_RISK_SOURCE_URL, checkedAt: EU_HIGH_RISK_CHECKED_AT },
    ...programmes.map((item) => ({ name: `${IMPOSERS[item.imposer] ?? item.imposer}: ${item.program}`, url: item.sourceUrl, checkedAt: item.reviewed ?? null })),
  ];

  const humanReview: HumanReview = needsReview ? "required" : worthReview ? "recommended" : "not-indicated";
  return {
    checkVersion: CUSTOMER_CHECK_VERSION,
    methodologyVersion: COUNTRY_RISK_V3_METHODOLOGY_VERSION,
    checkedAt: asOf.toISOString(),
    level,
    drivenBy: drivers.map((link) => ({ type: link.type, country: link.country.iso2 })),
    legalRestrictions,
    humanReview,
    nextStep: NEXT_STEPS[humanReview],
    reasons,
    checks: unique(checks),
    links: checked,
    sources: [...new Map(sources.map((source) => [source.url, source])).values()],
    limits: CUSTOMER_CHECK_LIMITS,
  };
}
