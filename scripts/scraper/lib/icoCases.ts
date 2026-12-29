/**
 * The ICO's enforcement cases: one record per party and case, saying what the ICO actually did.
 *
 * The ICO's list mixes fines, reprimands, enforcement notices and prosecutions, and gives one case two
 * pages when the party got both a fine and an enforcement notice. Everything used to be stored as a
 * "monetary penalty", and both pages were counted.
 */
import type { UKEnforcementSeedRecord } from "../data/ukEnforcementSeed.js";
import { extractPdfTextFromUrl, fetchText, makeAbsoluteUrl, normalizeWhitespace } from "./euFineHelpers.js";
import { classifyBlocked, SourceBlockedError } from "./sourceFetchGuard.js";
import { categoriesForText, dedupeRecords, parseFirstGbpAmount, parseIsoFromDateText, REGULATORS, toRecord } from "./ukEnforcementCommon.js";

/** Every page works out "Non-monetary" or "Amount not disclosed" from these words (src/data/enforcementOutcomes.ts). */
export const ICO_ACTIONS = {
  fine: "Data protection monetary penalty",
  notice: "Data protection enforcement action: enforcement notice",
  reprimand: "Data protection reprimand",
  prosecution: "Data protection prosecution",
  unstated: "Data protection case, outcome not stated",
} as const;
export type IcoAction = keyof typeof ICO_ACTIONS;

export interface IcoSearchResponse {
  results?: Array<{ title?: string; url?: string; description?: string; filterItemMetaData?: string }>;
  pagination?: { totalPages?: number; hasMore?: boolean };
}

const LABELS: Record<string, IcoAction> = {
  "monetary penalties": "fine", "enforcement notices": "notice", reprimands: "reprimand", prosecutions: "prosecution",
};
const FINED = /\b(?:was|were|been|has|have|also|ICO|Office\)?|Commissioner)\s+(?:been\s+)?fined\b|\b(?:monetary )?penalty (?:of|imposed|issued|notice)\b|\bissued (?:with )?an? (?:MPN|monetary penalty)|\bMPN\b|£[\d,.]+\s?(?:m|million|k)?\s+(?:fine|penalty)\b|\bfine of £/i;

/** What the ICO did. The list's own label wins, then the page's address, then the wording. */
export function icoAction(url: string, text: string, label = ""): IcoAction {
  const known = LABELS[label.trim().toLowerCase()];
  if (known) return known;
  if (/(?:-mpn|-monetary-penalty-notice)(?:-\d+)?\/?$/i.test(url)) return "fine";
  if (/(?:-en|-enforcement-notice)(?:-\d+)?\/?$/i.test(url)) return "notice";
  if (/-reprimand(?:-\d+)?\/?$/i.test(url)) return "reprimand";
  // A court's sentence or confiscation order is not an ICO fine.
  if (/proceeds-of-crime/i.test(url) || /\b(?:been convicted|sentenced for|suspended sentence|confiscation orders?|pleaded guilty|fined for refusing)\b/i.test(text)) return "prosecution";
  if (FINED.test(text)) return "fine";
  if (/\breprimand/i.test(text)) return "reprimand";
  if (/\benforcement notices?\b/i.test(text)) return "notice";
  return "unstated";
}

/** The ICO states the fine first; later sums are turnover, or the figure before a reduction. */
export const icoFine = (action: IcoAction, text: string) =>
  action === "fine" ? parseFirstGbpAmount(text) : null;

/** "Money Bubble Ltd MPN" is the page's title; the party is Money Bubble Ltd. */
export const icoParty = (title: string) => normalizeWhitespace(title).replace(/\s+(?:MPN|EN)$/, "").replace(/\s+[-–]\s+Proceeds of Crime Act$/i, "");

/** A fine is always marked as one, and nothing else is. */
export const icoCategories = (action: IcoAction, stored: readonly string[]) => [
  ...new Set([...stored.filter((item) => item !== "MONETARY_PENALTY" && item !== "OTHER"), "DATA_PROTECTION", ...(action === "fine" ? ["MONETARY_PENALTY"] : [])]),
];

export interface IcoPage { party: string; date: string; url: string; text: string; action: IcoAction }
const nameKey = (name: string) => icoParty(name).toLowerCase().replace(/&amp;/g, "&").replace(/\b(?:ltd|limited|plc|the)\b/g, "").replace(/[^a-z0-9]/g, "");
const RANK: Record<IcoAction, number> = { fine: 0, notice: 1, reprimand: 2, prosecution: 3, unstated: 4 };

/** Pages about the same party on the same day are one case. The fine stands for it, then the enforcement notice. */
export function pairIcoPages<T extends IcoPage>(pages: T[]) {
  const cases = new Map<string, T[]>();
  for (const page of pages) {
    const key = `${page.date}|${nameKey(page.party)}`;
    cases.set(key, [...(cases.get(key) ?? []), page]);
  }
  return [...cases.values()].map((group) => {
    const [keep, ...hide] = [...group].sort((a, b) => RANK[a.action] - RANK[b.action] || a.url.localeCompare(b.url));
    return { keep, hide };
  });
}

export function parseIcoSearchResponse(response: IcoSearchResponse): UKEnforcementSeedRecord[] {
  const pages = (response.results || []).flatMap((item) => {
    const meta = normalizeWhitespace(item.filterItemMetaData || "");
    const date = parseIsoFromDateText(meta);
    const title = normalizeWhitespace(item.title || "");
    if (!date || !title || !item.url) return [];
    const [, label, sector] = meta.split(",").map((part) => normalizeWhitespace(part));
    const text = normalizeWhitespace(item.description || title);
    return [{ party: title, date, url: makeAbsoluteUrl("https://ico.org.uk", item.url), text, sector: sector || null, action: icoAction(item.url, text, label) }];
  });
  return pairIcoPages(pages).map(({ keep }) => ({
    ...toRecord({
      ...REGULATORS.ICO,
      firmIndividual: icoParty(keep.party),
      firmCategory: keep.sector,
      amount: icoFine(keep.action, keep.text),
      dateIssued: keep.date,
      breachType: ICO_ACTIONS[keep.action],
      breachCategories: icoCategories(keep.action, categoriesForText(keep.text)),
      summary: keep.text,
      noticeUrl: keep.url,
      sourceUrl: "https://ico.org.uk/action-weve-taken/enforcement/",
      sourceWindowNote: "Read from the ICO's enforcement list.",
    }),
    // The row keeps the identity it was first stored under.
    ...(icoParty(keep.party) === keep.party ? {} : { identityFirm: keep.party }),
  }));
}

/** ico.org.uk/robots.txt asks for six seconds between requests. */
const PAUSE_MS = 6_000;

/** "... a monetary penalty in the sum of £ 240, 000 (two hundred and forty thousand pounds)": the notice's own decision. */
export function icoNoticeSum(text: string): number | null {
  const sums = [...normalizeWhitespace(text).matchAll(/\bpenalty\b[^£.]{0,140}?\bin the sum of £\s?(\d{1,3}(?:,\s?\d{3})+|\d+)/gi)].map((match) => Number(match[1].replace(/\D/g, "")));
  return new Set(sums).size === 1 && sums[0] > 0 ? sums[0] : null;
}

const RECENT_DAYS = 90;

/** The list often leaves the sum to the notice. New fines without one are opened; older ones are already stored. */
export async function withNoticeSums(
  records: UKEnforcementSeedRecord[],
  read: { page: (url: string) => Promise<string>; pdf: (url: string) => Promise<string> } = { page: fetchText, pdf: extractPdfTextFromUrl },
  today = new Date(),
  pauseMs = PAUSE_MS,
): Promise<UKEnforcementSeedRecord[]> {
  const since = new Date(today.getTime() - RECENT_DAYS * 86_400_000).toISOString().slice(0, 10);
  const out: UKEnforcementSeedRecord[] = [];
  for (const record of records) {
    let amount = record.amount;
    if (amount === null && record.breachType === ICO_ACTIONS.fine && record.dateIssued >= since) {
      try {
        const pause = () => new Promise((resolve) => setTimeout(resolve, pauseMs));
        await pause();
        const notice = (await read.page(record.noticeUrl)).match(/href="([^"]*penalty[^"]*\.pdf)"/i)?.[1];
        if (notice) {
          await pause();
          amount = icoNoticeSum(await read.pdf(makeAbsoluteUrl("https://ico.org.uk", notice)));
        }
      } catch (error) {
        console.warn(`ICO: notice not read: ${record.noticeUrl} (${error instanceof Error ? error.message : error})`);
      }
    }
    out.push(amount === record.amount ? record : { ...record, amount });
  }
  return out;
}

async function fetchIcoSearchPage(pageNumber: number) {
  const response = await fetch("https://ico.org.uk/api/search", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      accept: "application/json",
      "user-agent": "Mozilla/5.0 (compatible; MEMA-Regulatory-Scraper/1.0; +https://regactions.com)",
    },
    body: JSON.stringify({ filters: [{ key: "entype", values: ["monetary-penalties"] }], pageNumber, order: "newest", rootPageId: 17222 }),
  });
  const refused = classifyBlocked(response.status);
  if (refused) throw new SourceBlockedError(refused, "ico.org.uk");
  if (!response.ok) throw new Error(`ICO search API failed with ${response.status}`);
  return (await response.json()) as IcoSearchResponse;
}

export async function scrapeIcoEnforcement() {
  const first = await fetchIcoSearchPage(1);
  const results = [...(first.results ?? [])];
  for (let page = 2; page <= Math.max(first.pagination?.totalPages || 1, 1); page += 1) {
    await new Promise((resolve) => setTimeout(resolve, PAUSE_MS));
    results.push(...((await fetchIcoSearchPage(page)).results ?? []));
  }
  // A case's two pages can fall on different result pages, so they are paired once all are read.
  return withNoticeSums(dedupeRecords(parseIcoSearchResponse({ results })));
}
