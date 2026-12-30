/**
 * The fines of the Payment Systems Regulator and The Pensions Regulator: one record per company and case, from
 * lists read by hand against the regulators' own pages.
 *
 * Headlines gave one record for "five companies", one for "small defined contribution schemes" and none at all
 * from the pension penalty tables. The nightly run saves the lists in data/psrCases.json and data/tprCases.json,
 * then compares them with the live pages and reports anything new so that somebody can read it.
 */
import * as cheerio from "cheerio";
import type { UKEnforcementSeedRecord } from "../data/ukEnforcementSeed.js";
import psrCases from "../data/psrCases.json" with { type: "json" };
import tprCases from "../data/tprCases.json" with { type: "json" };
import { fetchText, normalizeWhitespace } from "./euFineHelpers.js";
import { recordRunWarning } from "./runWarnings.js";
import { parseGbpAmount, REGULATORS, toRecord } from "./ukEnforcementCommon.js";

export interface ReviewedCase {
  party: string;
  date: string;
  /** This company's own fine, never a total for several. */
  amount: number;
  kind: keyof typeof BREACH;
  summary: string;
  industry: string;
  url: string;
  /** The name as the regulator's table prints it, where it differs. */
  listed?: string;
  quote: string;
}

const BREACH = {
  payments: { type: "Fine for breaking payment system rules", topic: "PAYMENTS" },
  competition: { type: "Competition law fine", topic: "COMPETITION" },
  paid: { type: "Workplace pension fine", topic: "PENSIONS" },
  court: { type: "Workplace pension fine", topic: "PENSIONS" },
  return: { type: "Pension scheme return fine", topic: "PENSIONS" },
  climate: { type: "Pension scheme climate reporting fine", topic: "PENSIONS" },
  value: { type: "Pension scheme value assessment fine", topic: "PENSIONS" },
  reporting: { type: "Pension scheme reporting fine", topic: "PENSIONS" },
};

const PENALTY_PAGE = "https://www.thepensionsregulator.gov.uk/en/document-library/enforcement-activity/penalty-notices";
const PENALTY_PAGES = [PENALTY_PAGE, `${PENALTY_PAGE}/historic-penalty-notices`];
const PSR_PAGE = "https://www.psr.org.uk/information-for-firms/enforcement/enforcement-cases/";
export const PSR_CASES = psrCases.cases as ReviewedCase[];
export const TPR_CASES = tprCases.cases as ReviewedCase[];

const records = (code: "PSR" | "TPR", cases: readonly ReviewedCase[]): UKEnforcementSeedRecord[] => cases.map((item) => ({
  ...toRecord({
    ...REGULATORS[code],
    firmIndividual: item.party,
    firmCategory: item.industry,
    amount: item.amount,
    dateIssued: item.date,
    breachType: BREACH[item.kind].type,
    breachCategories: [BREACH[item.kind].topic, "MONETARY_PENALTY"],
    summary: item.summary,
    noticeUrl: item.url,
    sourceUrl: code === "PSR" ? PSR_PAGE : PENALTY_PAGE,
    sourceWindowNote: "Read from the regulator's own page.",
  }),
  // One page can name a company twice, and one list page carries every company on it.
  identityFirm: `${item.party} ${item.date}`,
}));
export const psrRecords = () => records("PSR", PSR_CASES);
export const tprRecords = () => records("TPR", TPR_CASES);

/** What the last run found to read, by regulator. Kept on the run record so it is not lost quietly. */
export const unreadCases: Record<"PSR" | "TPR", string[]> = { PSR: [], TPR: [] };
const report = (code: "PSR" | "TPR", found: string[]) => {
  unreadCases[code] = found;
  if (found.length) recordRunWarning(`${code}: ${found.length} fine(s) to read and add to data/${code.toLowerCase()}Cases.json: ${found.slice(0, 8).join("; ")}`);
};

/** Announcements of a fine on the PSR's case page that the list does not have. */
export function newPsrFines(html: string, cases = PSR_CASES) {
  const $ = cheerio.load(html);
  const links = $("a[href]").toArray().map((link) => ({ title: normalizeWhitespace($(link).text()), href: new URL($(link).attr("href")!, PSR_PAGE).href }))
    .filter(({ title }) => /\bfine[sd]?\b/i.test(title));
  if (links.length === 0) throw new Error("PSR case page lists no fines; its layout may have changed");
  return [...new Set(links.filter(({ href }) => !cases.some((item) => item.url === href)).map(({ title, href }) => `${title} (${href})`))];
}

/** Rows in the TPR's penalty tables. The name is a row heading, so it is not a plain cell. */
export function tprPenaltyRows(html: string) {
  const $ = cheerio.load(html);
  return $("table tr").toArray().flatMap((row) => {
    const cells = $(row).find("th,td").toArray().map((cell) => normalizeWhitespace($(cell).text()));
    const amount = parseGbpAmount(cells[cells.length - 1] ?? "");
    return cells.length > 1 && amount !== null ? [{ name: cells[0], amount }] : [];
  });
}

/** People trading in their own name, left out on purpose, and one fine listed again once it was paid. */
const LEFT_OUT = (tprCases.leftOut as string[]).map((name) => name.toLowerCase());

export function newTprFines(pages: string[], cases = TPR_CASES) {
  // The same name and amount again can be a new fine or the old one now paid, so a person decides which.
  const unmatched = [...cases.map((item) => `${(item.listed ?? item.party).toLowerCase()} ${item.amount}`), ...LEFT_OUT];
  return pages.flatMap((html) => {
    const rows = tprPenaltyRows(html);
    if (rows.length === 0) throw new Error("TPR penalty page has no table rows; its layout may have changed");
    return rows.filter(({ name, amount }) => {
      const at = unmatched.indexOf(`${name.toLowerCase()} ${amount}`);
      if (at >= 0) unmatched.splice(at, 1);
      return at < 0;
    });
  }).map(({ name, amount }) => `${name}, £${amount.toLocaleString("en-GB")}`);
}

export async function scrapePsrEnforcement() {
  report("PSR", newPsrFines(await fetchText(PSR_PAGE)));
  return psrRecords();
}

/** Press releases about a fine or penalty that nobody has read yet. */
export function newTprReleases(html: string, cases = TPR_CASES) {
  const $ = cheerio.load(html);
  const read = new Set([...cases.map((item) => item.url), ...(tprCases.readReleases as string[])]);
  return [...new Set($("a[href*='/press-releases/']").toArray()
    .map((link) => ({ title: normalizeWhitespace($(link).text()), href: new URL($(link).attr("href")!, PENALTY_PAGE).href }))
    .filter(({ title, href }) => /\b(?:fine[sd]?|penalt(?:y|ies))\b/i.test(title) && !read.has(href))
    .map(({ title, href }) => `${title} (${href})`))];
}

export async function scrapeTprEnforcement(year = new Date().getUTCFullYear()) {
  const pages = await Promise.all(PENALTY_PAGES.map((url) => fetchText(url)));
  // A new year's page does not exist until its first press release.
  const releases = await Promise.all([year, year - 1].map((each) => fetchText(`https://www.thepensionsregulator.gov.uk/en/media-hub/press-releases/${each}-press-releases`).catch(() => "")));
  report("TPR", [...newTprFines(pages), ...releases.flatMap((html) => newTprReleases(html))]);
  return tprRecords();
}
