/**
 * What the law where a firm is based asks of it because of one country: the
 * duties set off by a country being on a list, not the duties that apply to
 * every customer. Each line names its provision and the official page.
 *
 * Read from the official texts on 28 December 2026, and the US investment and
 * data rules and the occupied regions of Ukraine on 29 December. The French statute itself
 * could not be read, so the French lines rest on what the French regulators and
 * tax authority publish, and say so. Change a line only after reading the
 * current text, then move RULES_CHECKED_AT.
 */
import { isEuHighRiskListed } from "./euHighRiskList.js";
import { EU_MEMBERS } from "./domesticSanctionsRegimes.js";
import { capital } from "./nameInSentence.js";
import { isEuTaxListed } from "./euTaxList.js";
import { getFatfStatus } from "./fatfStatus.js";
import { OCCUPIED_RULES, REGIONAL_LIMITS } from "./occupiedRegions.js";
import { FRENCH_TAX_LIST } from "./frenchTaxList.js";
import { US_DRUG_LIST, US_TERRORISM_LIST } from "./usCountryLists.js";

export const RULES_CHECKED_AT = "2026-12-28";
export const FIRM_HOMES = [
  { id: "uk", label: "United Kingdom", short: "UK", law: "UK law" },
  { id: "eu", label: "European Union", short: "EU", law: "EU law" },
  { id: "fr", label: "France", short: "France", law: "French or EU law" },
  { id: "us", label: "United States", short: "US", law: "US law" },
] as const;
export type FirmHome = (typeof FIRM_HOMES)[number]["id"];
export const isFirmHome = (value: unknown): value is FirmHome => FIRM_HOMES.some((home) => home.id === value);

export interface CountryRule {
  title: string;
  /** Why this country sets it off. */
  because: string;
  what: string;
  /** Who it binds, when that is not every regulated firm. */
  who: string;
  provision: string;
  url: string;
}
export interface CountryRules {
  /** False when we could not check that home's sanctions, so "no duty" must not be said. */
  sanctionsChecked: boolean;
  /** Duties that apply now, for any firm the law covers. */
  must: CountryRule[];
  /** Duties only for a firm that does this kind of business. */
  business: CountryRule[];
  /** Listings with no duty of their own, said plainly so nobody has to wonder. */
  know: string[];
}

/** One authority's country sanctions, as the country page already holds them. */
export interface Imposer { imposer: string; active: boolean; tierLabel?: string; program?: string; sourceUrl?: string; oldClaimsOnly?: boolean }
/** `name` as it reads inside a sentence: "the Bahamas". */
export interface CountryFacts { iso2: string; name: string; sanctionsComplete: boolean; imposers: readonly Imposer[] }

const MLR = (reg: number) => `https://www.legislation.gov.uk/uksi/2017/692/regulation/${reg}`;
const EURLEX = (id: string) => `https://eur-lex.europa.eu/legal-content/EN/TXT/HTML/?uri=CELEX:${id}`;
const CFR = (section: string) => `https://www.ecfr.gov/current/title-31/section-${section}`;
const AMLD = EURLEX("02015L0849-20241230");
const SIX = "Get more information on the customer and its owners, and on why they want the relationship. Establish where their money and wealth come from. Ask the reasons for transactions. Get senior management approval. Monitor more closely.";

const OFFICIAL_LIST = {
  UK: { name: "UK sanctions regimes, on GOV.UK", url: "https://www.gov.uk/government/collections/uk-sanctions-regimes-under-the-sanctions-act" },
  EU: { name: "EU sanctions map", url: "https://www.sanctionsmap.eu/" },
  US: { name: "OFAC sanctions programmes", url: "https://ofac.treasury.gov/sanctions-programs-and-country-information" },
} as const;

/** The place itself is not under its own sanctions, so that is not worth saying. */
const HOME_ISO: Record<"UK" | "EU" | "US", readonly string[]> = { UK: ["GB"], EU: EU_MEMBERS, US: ["US"] };

function sanctions({ iso2, name, sanctionsComplete, imposers }: CountryFacts, imposer: "UK" | "EU" | "US", who: string): { checked: boolean; rule?: CountryRule; note?: string } {
  const the = `The ${imposer}`;
  const found = imposers.find((item) => item.imposer === imposer);
  if (!sanctionsComplete || !found) return {
    checked: false,
    rule: {
      title: `Check the ${imposer} sanctions yourself`, because: `We have not finished our own check of ${imposer} sanctions on ${name}.`,
      what: "There may be sanctions in force. Read the official page before you do business, and screen everyone involved.", who, provision: OFFICIAL_LIST[imposer].name, url: OFFICIAL_LIST[imposer].url,
    },
  };
  if (!found.active && REGIONAL_LIMITS[iso2]) {
    const { where, provision, url } = OCCUPIED_RULES[imposer];
    return {
      checked: true,
      rule: {
        title: "Find out if the business touches the occupied regions", because: `${the} bans most trade and investment with ${where}.`,
        what: `The rest of ${name} is not under these bans. Ask for the exact place. If it is in those regions, stop and check: buying goods from there, investing there and many exports and services are banned unless an exception or licence applies.`, who, provision, url,
      },
      note: `${the} has no sanctions on ${name} as a whole. Named people and companies still need screening.`,
    };
  }
  if (!found.active || !found.sourceUrl) return { checked: true, note: `${HOME_ISO[imposer]?.includes(iso2) ? "" : `${the} has no country sanctions on ${name}. `}Named people and companies still need screening.` };
  // Read on 1 January 2027: Regulation (EC) No 1733/94 is in force and bans only the paying of claims made by,
  // or for, parties in Serbia and Montenegro under contracts that the UN sanctions of 1992 stopped (Article 2).
  if (found.oldClaimsOnly) return {
    checked: true,
    rule: {
      title: "Do not pay certain old claims", because: `${the} still bars paying claims under contracts that UN sanctions of the 1990s stopped.`,
      what: `This does not restrict ordinary business with ${name}. Check the rule before paying a claim that goes back to those sanctions, and screen everyone involved.`, who, provision: found.program ?? `${imposer} sanctions`, url: found.sourceUrl,
    },
    note: `${the} has no other country sanctions on ${name}. Named people and companies still need screening.`,
  };
  return {
    checked: true,
    rule: {
      title: "Follow the sanctions before you do business", because: `${the} has sanctions on ${name}${found.tierLabel ? ` (${found.tierLabel.toLowerCase()})` : ""}.`,
      what: "Check what is banned or restricted, and screen everyone involved. A licence or exemption may be needed.", who, provision: found.program ?? `${imposer} sanctions`, url: found.sourceUrl,
    },
  };
}

function uk(facts: CountryFacts): CountryRules {
  const { iso2, name } = facts;
  const fatf = getFatfStatus(iso2)?.listing;
  const held = sanctions(facts, "UK", "Everyone in the UK, and UK people and companies anywhere");
  const black = fatf === "call-for-action";
  const because = `${capital(name)} is on the FATF black list.`;
  const others = [isEuHighRiskListed(iso2) && "EU high-risk list", isEuTaxListed(iso2) && "EU tax blacklist", FRENCH_TAX_LIST.listed.includes(iso2) && "French tax blacklist", (US_DRUG_LIST.listed as readonly string[]).includes(iso2) && "US drug list", US_TERRORISM_LIST.listed[iso2] && "US terrorism sponsor list"].filter((item): item is string => Boolean(item));
  return {
    sanctionsChecked: held.checked,
    must: [
      ...(held.rule ? [held.rule] : []),
      ...(black ? [
        { title: "Do enhanced checks on anyone established there", because, what: `${SIX} This covers every business relationship, and relevant transactions where either side is established there. For a person that means living there, not only being born there. Some branches and majority-owned subsidiaries of well-supervised groups are treated by risk instead.`, who: "Firms covered by the Money Laundering Regulations", provision: "Money Laundering Regulations 2017, regulation 33(1)(b), (2), (3) and (3A), as amended by S.I. 2026/621", url: MLR(33) },
        { title: "Do not rely on another firm’s checks from there", because, what: "You cannot use customer checks done by a third party established there in place of your own.", who: "Firms covered by the Money Laundering Regulations", provision: "Money Laundering Regulations 2017, regulation 39(4)", url: MLR(39) },
      ] : []),
    ],
    business: black ? [{ title: "Securitisation: no vehicle there", because, what: "Do not set up a securitisation vehicle there, and institutional investors must not invest in a securitisation that uses one.", who: "Originators, sponsors and institutional investors", provision: "Securitisation Regulations 2024 (S.I. 2024/102), regulation 8A", url: "https://www.legislation.gov.uk/uksi/2024/102" }] : [],
    know: [
      ...(held.note ? [held.note] : []),
      ...(fatf === "increased-monitoring" ? [`${capital(name)} is on the FATF grey list. That does not make enhanced checks automatic in the UK, but it is something to weigh in your risk assessment (regulation 33(6)).`] : []),
      ...(others.length ? [`${capital(name)} is ${fatf ? "also " : ""}on the ${new Intl.ListFormat("en-GB").format(others)}. We found no UK rule that sets a duty because of ${others.length === 1 ? "that list" : "those lists"} alone. You can still weigh ${others.length === 1 ? "it" : "them"} in your risk assessment.`] : []),
    ],
  };
}

function euOnly(facts: CountryFacts): Omit<CountryRules, "sanctionsChecked"> {
  const { iso2, name } = facts;
  const high = isEuHighRiskListed(iso2);
  const tax = isEuTaxListed(iso2);
  const because = `${capital(name)} is on the EU high-risk list.`;
  const eitherList = high && tax ? `${capital(name)} is on the EU high-risk list and the EU tax blacklist.` : high ? because : `${capital(name)} is on the EU tax blacklist.`;
  return {
    must: high ? [
      { title: "Do enhanced checks where the country is involved", because, what: `${SIX} This covers relationships and transactions involving ${name}. Branches and majority-owned subsidiaries of EU firms there that fully follow group rules can be treated by risk. Your member state can add more.`, who: "Banks, financial firms and others covered by national anti-money laundering law", provision: "Directive (EU) 2015/849, Articles 18(1) and 18a, through national law", url: AMLD },
      { title: "Do not rely on another firm’s checks from there", because, what: "You cannot use customer checks done by a third party established there. Your member state may allow it inside a group.", who: "The same firms", provision: "Directive (EU) 2015/849, Article 26(2), through national law", url: AMLD },
    ] : [],
    business: high || tax ? [
      { title: "Securitisation: no vehicle there", because: eitherList, what: "A securitisation vehicle must not be set up there.", who: "Anyone setting up or investing in an EU securitisation", provision: "Regulation (EU) 2017/2402, Article 4", url: EURLEX("02017R2402-20210409") },
      { title: "Funds: marketing and depositaries", because: eitherList, what: "A fund or manager from there cannot be marketed under the national rules for non-EU funds, and a depositary cannot be based there.", who: "Alternative investment fund managers", provision: "Directive 2011/61/EU, Articles 21(6), 36(1) and 42(1), through national law", url: EURLEX("02011L0061-20260416") },
      ...(tax ? [{ title: "Tax: report some payments between linked companies", because: `${capital(name)} is on the EU tax blacklist.`, what: "A cross-border arrangement can be reportable when it includes tax-deductible payments between linked companies and the recipient is tax resident there. The deadline is 30 days. It is a report, not a ban.", who: "Firms that design, sell or advise on the arrangement, or the taxpayer", provision: "Directive 2011/16/EU, Article 8ab and Annex IV, hallmark C1(b)(ii), through national law", url: EURLEX("02011L0016-20260101") }] : []),
    ] : [],
    know: [
      ...(high ? ["From 10 July 2027 Regulation (EU) 2024/1624 replaces the enhanced checks above. It can add measures written for one country."] : []),
      ...(getFatfStatus(iso2) && !high ? [`${capital(name)} is on a FATF list but not on the EU’s own list, which is the one EU law uses. Weigh it in your risk assessment.`] : []),
    ],
  };
}

function eu(facts: CountryFacts): CountryRules {
  const held = sanctions(facts, "EU", "Everyone in the EU, EU nationals and EU companies anywhere");
  const own = euOnly(facts);
  const { iso2, name } = facts;
  return {
    sanctionsChecked: held.checked,
    must: [...(held.rule ? [held.rule] : []), ...own.must], business: own.business,
    know: [...(held.note ? [held.note] : []), ...own.know, ...(FRENCH_TAX_LIST.listed.includes(iso2) && !isEuTaxListed(iso2) ? [`${capital(name)} is on the French tax blacklist. That matters for French tax. Choose France to see it.`] : [])],
  };
}

const ACPR = "https://acpr.banque-france.fr/system/files/2025-04/20250423_Lignes_directrices_obligations_Tracfin.pdf";
const BOFIP = (path: string) => `https://bofip.impots.gouv.fr/bofip/${path}`;

function france(facts: CountryFacts): CountryRules {
  const { iso2, name } = facts;
  const held = sanctions(facts, "EU", "Everyone in France, and French people and companies anywhere");
  const own = euOnly(facts);
  const fatf = getFatfStatus(iso2)?.listing;
  const high = isEuHighRiskListed(iso2);
  const taxed = FRENCH_TAX_LIST.listed.includes(iso2);
  const fewer = FRENCH_TAX_LIST.fewerMeasures.includes(iso2);
  const lists = [high && "the EU high-risk list", fatf === "call-for-action" && "the FATF black list"].filter(Boolean).join(" and ");
  return {
    sanctionsChecked: held.checked,
    must: [
      ...(held.rule ? [held.rule] : []),
      ...(lists ? [{ title: "Do the extra checks French law sets", because: `${capital(name)} is on ${lists}.`, what: "A senior manager decides whether to start or keep the relationship. Get more information on the customer, its owners, their money and the purpose of transactions, and monitor more often. By risk, add one more: further checks, stronger internal reporting, or limits on the business.", who: "Firms covered by French anti-money laundering law", provision: "Code monétaire et financier, articles L561-10 and R561-20-4, as set out in guidance from the French regulators", url: ACPR }] : []),
      ...own.must.slice(1),
    ],
    business: [
      ...(taxed ? [fewer
        ? { title: "Tax: some French measures apply", because: `${capital(name)} is on the French tax blacklist, on the shorter set of measures.`, what: "Payments there are not deductible unless you prove they are real, normal and not made mainly to use that place. Rules on foreign companies, trusts and transfer pricing apply too. The 75% tax does not.", who: "French taxpayers paying or owning something there", provision: "Code général des impôts, article 238-0 A, 2 bis 2°, as explained by the French tax authority", url: BOFIP("12816-PGP.html/identifiant=BOI-ANNX-000480-20210224") }
        : { title: "Tax: a 75% rate can apply to payments there", because: `${capital(name)} is on the French tax blacklist.`, what: "Interest, dividends, royalties and service fees paid there can be taxed at 75%, and payments are harder to deduct. A tax treaty can override this, and you can show the payment has a genuine purpose.", who: "French companies and paying agents", provision: "Code général des impôts, article 238-0 A and the articles that use it, as explained by the French tax authority", url: BOFIP("12857-PGP.html/identifiant=BOI-INT-DG-20-50-30-20220614") }] : []),
      ...own.business,
    ],
    know: [
      ...(held.note ? [held.note] : []),
      ...(fatf === "increased-monitoring" && !high ? [`${capital(name)} is on the FATF grey list. French guidance is not clear on whether that alone sets off the extra checks, so ask your adviser or the regulator.`] : []),
      ...own.know.filter((note) => !note.includes("not on the EU’s own list")),
      "We could not read the French codes themselves, so these lines rest on what the French regulators and tax authority publish.",
    ],
  };
}

const COVERED = "US banks, broker-dealers, futures brokers and mutual funds";
const SPECIAL: Record<string, CountryRule> = {
  IR: { title: "No US accounts for Iranian banks", because: "The US has named Iran a primary money laundering concern.", what: "Do not open or keep a correspondent account for an Iranian financial institution. Take reasonable steps not to process transactions through other foreign banks’ accounts that involve one. Limited exceptions follow US sanctions licences.", who: COVERED, provision: "31 CFR 1010.661", url: CFR("1010.661") },
  KP: { title: "No US accounts for North Korean banks", because: "The US has named North Korea a primary money laundering concern.", what: "Do not open or keep a correspondent account for a North Korean financial institution. Take reasonable steps not to process transactions through other foreign banks’ accounts that involve one.", who: COVERED, provision: "31 CFR 1010.659", url: CFR("1010.659") },
  MM: { title: "Accounts for Myanmar banks only with enhanced checks", because: "The US has named Myanmar (Burma) a primary money laundering concern, and it is on the FATF black list.", what: "The rule bans correspondent accounts for its banks. A 2016 exception allows them if you do the enhanced checks for foreign banks: closer monitoring, who uses the account, and who owns the bank.", who: COVERED, provision: "31 CFR 1010.651 and 1010.610(b) and (c), with FinCEN’s 2016 exception", url: CFR("1010.651") },
};

const CHINA = ["CN", "HK", "MO"];
const DATA_COUNTRIES = [...CHINA, "CU", "IR", "KP", "RU", "VE"];
const PROPOSED_INVESTMENT = ["CU", "IR", "KP", "RU"];
/** US rules set off by a country for a firm that invests there or handles Americans' data. */
const usBusiness = (iso2: string, name: string): CountryRule[] => [
  ...(CHINA.includes(iso2) ? [{ title: "Investing in chips, quantum or AI", because: `US limits on investing abroad cover ${iso2 === "CN" ? "China, including Hong Kong and Macau" : `${name}, as part of China`}.`, what: "Some investments in companies working on advanced chips, quantum computing or certain AI are banned. Others must be reported to the US Treasury. There are exceptions, including for publicly traded shares.", who: "US people and companies, for themselves and the foreign companies they control", provision: "31 CFR Part 850", url: "https://www.ecfr.gov/current/title-31/part-850" }] : []),
  ...(DATA_COUNTRIES.includes(iso2) ? [{ title: "Sharing Americans’ sensitive data", because: `The US names ${CHINA.includes(iso2) && iso2 !== "CN" ? "China, which here includes " : ""}${name} as a country of concern for data.`, what: "Do not sell or license large sets of Americans’ sensitive personal data, or US government-related data, to people or companies there or linked to there. Suppliers, staff and investors from there may only reach that data under set security rules. Some financial services are exempt.", who: "US people and companies that hold this data", provision: "28 CFR Part 202", url: "https://www.ecfr.gov/current/title-28/part-202" }] : []),
];

function us(facts: CountryFacts): CountryRules {
  const { iso2, name } = facts;
  const held = sanctions(facts, "US", "US people and companies anywhere, and anyone in the US");
  const fatf = getFatfStatus(iso2)?.listing;
  const terrorism = US_TERRORISM_LIST.listed[iso2];
  const outside = [isEuHighRiskListed(iso2) && "EU high-risk list", isEuTaxListed(iso2) && "EU tax blacklist"].filter((item): item is string => Boolean(item));
  return {
    sanctionsChecked: held.checked,
    must: [
      ...(held.rule ? [held.rule] : []),
      ...(terrorism ? [{ title: `No financial transactions with the government of ${name}`, because: `The US lists ${name} as a state sponsor of terrorism.`, what: "You must not take part in a financial transaction with that government unless US rules or a licence allow it.", who: "US people and companies", provision: "31 CFR Part 596", url: "https://www.ecfr.gov/current/title-31/part-596" }] : []),
      ...(SPECIAL[iso2] ? [SPECIAL[iso2]] : []),
    ],
    business: usBusiness(iso2, name),
    know: [
      ...(held.note ? [held.note] : []),
      ...(fatf === "increased-monitoring" ? [`${capital(name)} is on the FATF grey list. That alone does not set off enhanced checks on its banks under US rules. FinCEN expects you to weigh it in your normal risk-based checks on foreign banks.`] : []),
      ...((US_DRUG_LIST.listed as readonly string[]).includes(iso2) ? [`${capital(name)} is on the US drug list. That affects US government aid and puts no duty on private firms.`] : []),
      ...(PROPOSED_INVESTMENT.includes(iso2) ? [`In October 2026 the US Treasury proposed limits on some technology investment in ${name}. They were not final when we checked.`] : []),
      ...(outside.length ? [`${capital(name)} is on the ${new Intl.ListFormat("en-GB").format(outside)}. ${outside.length === 1 ? "That is" : "Those are"} EU law. Weigh ${outside.length === 1 ? "it" : "them"} in your own risk assessment.`] : []),
    ],
  };
}

const BY_HOME: Record<FirmHome, (facts: CountryFacts) => CountryRules> = { uk, eu, fr: france, us };
export const countryRules = (home: FirmHome, facts: CountryFacts): CountryRules => BY_HOME[home](facts);

export const homeOf = (id: FirmHome) => FIRM_HOMES.find((home) => home.id === id)!;

/** The answer in a sentence or two. Never says "no duty" when that home's sanctions could not be checked. */
export function rulesSummary(home: FirmHome, name: string, { must, business, sanctionsChecked }: CountryRules): string {
  const { law, short } = homeOf(home);
  const unchecked = sanctionsChecked ? "" : `We could not check ${home === "fr" ? "EU" : short} sanctions on ${name}, so check the official list before you act.`;
  const special = business.length === 1 ? "1 rule applies" : `${business.length} rules apply`;
  // "Check the sanctions yourself" is already the first sentence, so it is not counted again.
  const duties = must.length - (sanctionsChecked ? 0 : 1);
  const found = duties > 0
    ? `${duties} ${duties === 1 ? "thing" : "things"} you must do because of ${name}${business.length ? `, and ${business.length} more for certain kinds of business` : ""}.`
    : business.length ? `${special} to certain kinds of business because of ${name}.` : "";
  if (unchecked) return `${unchecked}${found ? ` Apart from sanctions: ${found.charAt(0).toLowerCase()}${found.slice(1)}` : ""}`;
  if (must.length) return found;
  if (business.length) return `${found} We found no duty for every firm.`;
  return `We found no duty in ${law} because of ${name} alone. Your usual checks and our risk advice still apply.`;
}

export const RULES_SCOPE = "These are the rules a country sets off by itself, such as sanctions and official lists. They are not every rule you have to follow, and they are not legal advice.";
