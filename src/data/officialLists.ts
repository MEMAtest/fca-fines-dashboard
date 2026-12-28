/**
 * The official lists a compliance team is asked about, in one place: is this
 * country on it, since when, which edition we read and when we last checked.
 *
 * Only the FATF and EU high-risk lists affect a score or a treatment, and that
 * happens elsewhere. This file is for showing, so adding a list here can never
 * change a rating.
 */
import { EU_HIGH_RISK_CHECKED_AT, EU_HIGH_RISK_LIST, EU_HIGH_RISK_PENDING, EU_HIGH_RISK_SOURCE_URL, isEuHighRiskListed } from "./euHighRiskList.js";
import { EU_TAX_COMMITMENTS, EU_TAX_LIST_RETRIEVED, EU_TAX_LIST_REVIEWED, EU_TAX_LIST_SOURCE_URL, isEuTaxListed } from "./euTaxList.js";
import { FATF_LAST_PLENARY, FATF_SOURCE_URL, FATF_VERIFIED_AT, getFatfStatus } from "./fatfStatus.js";
import { FRENCH_TAX_LIST } from "./frenchTaxList.js";
import { US_DRUG_LIST, US_TERRORISM_LIST } from "./usCountryLists.js";

export type OfficialListId = "fatf" | "eu-high-risk" | "eu-tax" | "fr-tax" | "us-drugs" | "us-terrorism";

export interface OfficialListRow {
  id: OfficialListId;
  /** The list, in the words people use for it. */
  name: string;
  publisher: string;
  about: string;
  listed: boolean;
  /** "Black list", "Listed", "Not listed" and so on. */
  status: string;
  /** What to call the listing in a sentence or a headline, when there is one. */
  short: string | null;
  /** Date of the edition we hold. Null when the authority puts no date on its list. */
  edition: string | null;
  checkedAt: string;
  sourceUrl: string;
  /** Anything a reader should know about this entry. */
  note?: string;
  since?: string;
}

const has = (codes: readonly string[], iso2: string) => codes.includes(iso2);
/** The newest change to the EU list that is in force. */
const EU_HIGH_RISK_EDITION = Object.values(EU_HIGH_RISK_LIST).sort().reverse()[0];

export function officialListsFor(code: string): OfficialListRow[] {
  const iso2 = code.toUpperCase();
  const fatf = getFatfStatus(iso2);
  const euRisk = isEuHighRiskListed(iso2);
  const euTax = isEuTaxListed(iso2);
  const euWatch = EU_TAX_COMMITMENTS.has(iso2);
  const french = FRENCH_TAX_LIST.listed.includes(iso2);
  const drugs = has(US_DRUG_LIST.listed, iso2);
  const failed = has(US_DRUG_LIST.failed, iso2);
  const terrorism = US_TERRORISM_LIST.listed[iso2];
  const black = fatf?.listing === "call-for-action";
  return [
    {
      id: "fatf", name: "FATF black and grey lists", publisher: "FATF",
      about: "Countries with weak controls against money laundering and terrorist financing.",
      listed: Boolean(fatf), status: !fatf ? "Not listed" : black ? "Black list" : "Grey list",
      short: !fatf ? null : black ? "FATF black list" : "FATF grey list",
      edition: FATF_LAST_PLENARY, checkedAt: FATF_VERIFIED_AT, sourceUrl: FATF_SOURCE_URL, since: fatf?.since,
    },
    {
      id: "eu-high-risk", name: "EU high-risk countries", publisher: "European Commission",
      about: "Countries the EU says have weak controls against money laundering and terrorist financing.",
      listed: euRisk, status: euRisk ? "Listed" : "Not listed", short: euRisk ? "EU high-risk list" : null,
      edition: EU_HIGH_RISK_EDITION, checkedAt: EU_HIGH_RISK_CHECKED_AT, sourceUrl: EU_HIGH_RISK_SOURCE_URL, since: EU_HIGH_RISK_LIST[iso2],
      note: has(EU_HIGH_RISK_PENDING.removed, iso2) ? "The EU has agreed to take it off the list, but that is not in force yet."
        : has(EU_HIGH_RISK_PENDING.added, iso2) ? "The EU has agreed to add it to the list, but that is not in force yet." : undefined,
    },
    {
      id: "eu-tax", name: "EU tax blacklist", publisher: "Council of the EU",
      about: "Places the EU says do not cooperate on tax.",
      listed: euTax, status: euTax ? "Listed" : euWatch ? "Watch list" : "Not listed", short: euTax ? "EU tax blacklist" : null,
      edition: EU_TAX_LIST_REVIEWED, checkedAt: EU_TAX_LIST_RETRIEVED, sourceUrl: EU_TAX_LIST_SOURCE_URL,
      note: euWatch && !euTax ? "Not on the blacklist. It has promised the EU changes that are still being checked." : undefined,
    },
    {
      id: "fr-tax", name: "French tax blacklist", publisher: "French government",
      about: "Places France says do not cooperate on tax. Extra French taxes can apply to payments there.",
      listed: french, status: french ? "Listed" : "Not listed", short: french ? "French tax blacklist" : null,
      edition: FRENCH_TAX_LIST.publishedAt, checkedAt: FRENCH_TAX_LIST.checkedAt, sourceUrl: FRENCH_TAX_LIST.sourceUrl,
      note: FRENCH_TAX_LIST.fewerMeasures.includes(iso2) ? "Only some of the extra French taxes apply here." : undefined,
    },
    {
      id: "us-drugs", name: "US drug list", publisher: "President of the United States",
      about: "Countries where illegal drugs are produced or pass through on a large scale.",
      listed: drugs, status: drugs ? "Listed" : "Not listed", short: drugs ? "US drug list" : null,
      edition: US_DRUG_LIST.publishedAt, checkedAt: US_DRUG_LIST.checkedAt, sourceUrl: US_DRUG_LIST.sourceUrl,
      note: failed ? "The US also says it failed to meet its drug control commitments."
        : drugs ? "The US says being on this list is not in itself a criticism of the government." : undefined,
    },
    {
      id: "us-terrorism", name: "US State Sponsors of Terrorism", publisher: "US Department of State",
      about: "Countries the US says have repeatedly supported acts of international terrorism.",
      listed: Boolean(terrorism), status: terrorism ? "Listed" : "Not listed", short: terrorism ? "US terrorism sponsor list" : null,
      edition: null, checkedAt: US_TERRORISM_LIST.checkedAt, sourceUrl: US_TERRORISM_LIST.sourceUrl, since: terrorism,
    },
  ];
}

/** Every list the country is on, named as in a sentence: "FATF grey list, US drug list". */
export const officialListNames = (iso2: string): string[] =>
  officialListsFor(iso2).flatMap((row) => row.short ?? []);

/** Said wherever the table is shown, so nobody reads a tax or drug listing as part of the score. */
export const LISTS_AND_SCORE = "The FATF and EU high-risk lists can change the score or the recommended treatment. The tax, drug and terrorism lists are shown for information and never do.";
