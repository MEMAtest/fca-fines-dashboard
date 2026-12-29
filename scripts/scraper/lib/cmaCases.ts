/**
 * The CMA's fines: one record per company and case, from a list read by hand against the official pages.
 *
 * A search for "fined" on GOV.UK returned news stories, so one case was stored up to four times under its
 * headline, with a group's total, a provisional sum or a fine a court had since overturned. The list in
 * data/cmaCases.json holds each company's own fine as it stands after any appeal. The nightly run saves that
 * list, and reports anything newer that mentions a fine or an appeal so that somebody can read it.
 */
import type { UKEnforcementSeedRecord } from "../data/ukEnforcementSeed.js";
import cmaCases from "../data/cmaCases.json" with { type: "json" };
import { normalizeWhitespace } from "./euFineHelpers.js";
import { recordRunWarning } from "./runWarnings.js";
import { REGULATORS, toRecord } from "./ukEnforcementCommon.js";

export interface CmaCase {
  party: string;
  date: string;
  /** This company's own fine after leniency, settlement and appeal. Null when it paid nothing. */
  amount: number | null;
  status: "in force" | "changed" | "under appeal" | "immunity";
  kind: "competition" | "order" | "consumer";
  consumerCase?: boolean;
  summary: string;
  industry: string;
  /** The CMA's own page about the case. */
  url: string;
  /** Where the amount is stated, in the source's words. */
  source: string;
  quote: string;
  note?: string;
}
export const CMA_CASES = cmaCases.cases as CmaCase[];
/** The day up to which every CMA announcement has been read. */
export const CMA_READ_TO = cmaCases.readTo;

const BREACH = {
  competition: "Competition law fine",
  order: "Fine for breaking a CMA order or information request",
  consumer: "Consumer law fine",
};
const pounds = (value: number) => `£${value.toLocaleString("en-GB")}`;
/** Read by describeFineAmount (src/utils/fineAmountLabel.ts) and Ask. In the same sentence as the amount, so neither is shown alone. */
export const UNDER_APPEAL = "which is still being appealed";

const outcome = ({ status, amount }: CmaCase) => {
  if (status === "immunity") return "It paid nothing because it reported the conduct to the CMA.";
  if (status === "under appeal") return `The CMA imposed a fine of ${pounds(amount!)}, ${UNDER_APPEAL}.`;
  return status === "changed" ? `The fine is ${pounds(amount!)} after an appeal.` : `The CMA imposed a fine of ${pounds(amount!)}.`;
};

export function cmaRecords(cases: readonly CmaCase[] = CMA_CASES): UKEnforcementSeedRecord[] {
  return cases.map((item) => {
    const fined = item.status !== "immunity";
    return {
      ...toRecord({
        ...REGULATORS.CMA,
        firmIndividual: item.party,
        firmCategory: item.industry,
        // A fine still before a court may never be paid, so it is described but not added up.
        amount: item.status === "in force" || item.status === "changed" ? item.amount : null,
        dateIssued: item.date,
        breachType: fined ? BREACH[item.kind] : "Competition enforcement action, leniency granted",
        breachCategories: [item.kind === "consumer" || item.consumerCase ? "CONSUMER_PROTECTION" : "COMPETITION", ...(fined ? ["MONETARY_PENALTY"] : [])],
        summary: `${item.summary} ${outcome(item)}`,
        noticeUrl: item.url,
        sourceUrl: "https://www.gov.uk/cma-cases",
        sourceWindowNote: "Read from the CMA's own case page and decision.",
      }),
      // One case page can carry two decisions against the same company.
      identityFirm: `${item.party} ${item.date}`,
    };
  });
}

interface GovUkItem { title?: string; link?: string; description?: string; public_timestamp?: string }

/** Announcements newer than the list that mention a fine, a penalty or an appeal. */
export function newCmaItems(items: readonly GovUkItem[], readTo = CMA_READ_TO) {
  const found = items.filter((item) => (item.public_timestamp ?? "").slice(0, 10) > readTo
    && /\b(?:fine[ds]?|penalt(?:y|ies)|appeals?|tribunal|infring\w+)\b/i.test(`${item.title} ${item.description}`));
  return [...new Map(found.map((item) => [item.link, `${normalizeWhitespace(item.title ?? "")} (https://www.gov.uk${item.link})`])).values()];
}

/** What the last run found to read. Kept on the run record so it is not lost quietly. */
export const unreadCmaItems: string[] = [];

async function latestCmaItems(): Promise<GovUkItem[]> {
  const url = new URL("https://www.gov.uk/api/search.json");
  for (const [name, value] of Object.entries({ filter_organisations: "competition-and-markets-authority", order: "-public_timestamp", count: "300", fields: "title,link,description,public_timestamp" })) url.searchParams.set(name, value);
  const response = await fetch(url, { headers: { accept: "application/json", "user-agent": "Mozilla/5.0 (compatible; MEMA-Regulatory-Scraper/1.0; +https://regactions.com)" } });
  if (!response.ok) throw new Error(`CMA GOV.UK search failed with ${response.status}`);
  return ((await response.json()) as { results?: GovUkItem[] }).results ?? [];
}

export async function scrapeCmaEnforcement() {
  const items = await latestCmaItems();
  if (items.length === 0) throw new Error("CMA GOV.UK search returned nothing");
  unreadCmaItems.splice(0, unreadCmaItems.length, ...newCmaItems(items));
  if (unreadCmaItems.length > 0) recordRunWarning(`CMA: ${unreadCmaItems.length} announcement(s) to read and add to data/cmaCases.json: ${unreadCmaItems.slice(0, 8).join("; ")}`);
  return cmaRecords();
}
