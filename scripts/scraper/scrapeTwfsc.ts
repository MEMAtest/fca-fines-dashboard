/**
 * Taiwan FSC Scraper — Securities and Futures Bureau "Administrative Sanction" feed
 *
 * Strategy: The FSC's English enforcement (administrative sanctions / fines) are
 *   published by its Securities and Futures Bureau. The listing is server-paginated
 *   via GET query params (no JavaScript required), and each row links to a detail
 *   ("view") page that carries the NT$ fine amount.
 *
 * List: https://www.sfb.gov.tw/en/home.jsp?id=100&parentpath=0,4&mcustomize=lawnew_list.jsp&page=N&pagesize=15
 * View: https://www.sfb.gov.tw/en/home.jsp?id=100&parentpath=0,4&mcustomize=lawnew_view.jsp&dataserno=NNN
 *
 * Difficulty: 5/10 (Medium) — list + detail enrichment, windowed pager with no total.
 * Language: English (official EN site).
 *
 * Run: npx tsx scripts/scraper/scrapeTwfsc.ts --dry-run
 */

import { MARKET_ABUSE_WORDS } from "./lib/accusingLabels.js";
import "dotenv/config";
import * as cheerio from "cheerio";
import { fileURLToPath } from "node:url";
import {
  buildEuFineRecord,
  fetchText,
  getCliFlags,
  makeAbsoluteUrl,
  mapWithConcurrency,
  normalizeWhitespace,
  parseScaledAmount,
  type DbReadyRecord,
} from "./lib/euFineHelpers.js";
import { assessEntityName, unnamedParty, UNNAMED_PARTY_CATEGORY } from "./lib/entityName.js";
import { runScraper } from "./lib/runScraper.js";

const TWFSC_BASE_URL = "https://www.sfb.gov.tw/en/";
const TWFSC_LIST_BASE =
  "https://www.sfb.gov.tw/en/home.jsp?id=100&parentpath=0,4&mcustomize=lawnew_list.jsp";
const TWFSC_PAGE_SIZE = 15;
const TWFSC_MAX_PAGES = Number.parseInt(process.env.TWFSC_MAX_PAGES || "70", 10);
const TWFSC_ENRICH_LIMIT = Number.parseInt(
  process.env.TWFSC_ENRICH_LIMIT || "0",
  10,
); // 0 = enrich all listed rows
const TWFSC_CONCURRENCY = Number.parseInt(process.env.TWFSC_CONCURRENCY || "6", 10);

export interface TwfscListingRow {
  dataserno: string;
  title: string;
  dateIssued: string;
  detailUrl: string;
}

function buildTwfscListUrl(page: number) {
  return `${TWFSC_LIST_BASE}&page=${page}&pagesize=${TWFSC_PAGE_SIZE}`;
}

export function parseTwfscDate(value: string): string | null {
  const match = normalizeWhitespace(value).match(/(\d{4})-(\d{2})-(\d{2})/);
  return match ? `${match[1]}-${match[2]}-${match[3]}` : null;
}

export function parseTwfscListingHtml(
  html: string,
  pageUrl = TWFSC_BASE_URL,
): TwfscListingRow[] {
  const $ = cheerio.load(html);
  const rows: TwfscListingRow[] = [];

  $("div.whitebackground").each((_, element) => {
    const link = $(element).find("a[href*='lawnew_view']").first();
    const href = normalizeWhitespace(link.attr("href") || "");
    if (!href) {
      return;
    }

    const detailUrl = makeAbsoluteUrl(pageUrl, href);
    const dataserno = new URL(detailUrl).searchParams.get("dataserno") || "";
    // The full untruncated title lives in the anchor's title attribute.
    const title = normalizeWhitespace(link.attr("title") || link.text());
    const dateIssued = parseTwfscDate(
      $(element).find(".pdate1").first().text(),
    );

    if (!dataserno || !title || !dateIssued) {
      return;
    }

    rows.push({ dataserno, title, dateIssued, detailUrl });
  });

  return rows;
}

/**
 * Extract the NT$ penalty amount from a detail ("view") page.
 *
 * TWFSC detail pages frequently quote *other* NT$ figures far larger than the
 * penalty itself — e.g. "The mediation amount reached NT$20,699,582 thousand"
 * on the Shinfox Energy notice, whose actual fine is only NT$240,000. Taking the
 * largest currency figure on the page (the generic helper's behaviour) produces
 * a bogus multi-billion "fine". So this extractor is strictly keyword-anchored:
 * only NT$ amounts that directly follow a fine/penalty keyword are considered,
 * and figures introduced by disqualifying words (mediation, compensation,
 * capital, revenue, damages) are ignored even if a keyword appears elsewhere.
 */
const TWFSC_FINE_KEYWORDS = "fine|fined|penalty|penalties";
const TWFSC_DISQUALIFYING_CONTEXT =
  /mediation|compensation|damages|capital|paid-?in|revenue|turnover|market value|net worth/i;

export function parseTwfscAmountFromDetail(html: string): number | null {
  const $ = cheerio.load(html);
  const text = normalizeWhitespace($("body").text());

  // Require the amount to be introduced by a fine keyword within a short window
  // (no intervening sentence break), so unrelated NT$ figures are excluded.
  const pattern = new RegExp(
    `(?:${TWFSC_FINE_KEYWORDS})[^.]{0,40}?(?:NT\\$|NTD|\\$)\\s*([\\d,]+(?:\\.\\d+)?)\\s*(thousand|million|billion)?`,
    "gi",
  );

  const amounts: number[] = [];
  for (const match of text.matchAll(pattern)) {
    // Guard against disqualifying context BOTH just before the keyword and
    // inside the matched span itself ("the fine relates to the mediation
    // amount of NT$X" puts the disqualifier between keyword and figure).
    const before = text.slice(Math.max(0, match.index - 60), match.index);
    if (
      TWFSC_DISQUALIFYING_CONTEXT.test(before) ||
      TWFSC_DISQUALIFYING_CONTEXT.test(match[0])
    ) {
      continue;
    }

    const amount = parseScaledAmount(match[1], match[2]);
    if (amount !== null && amount > 0) {
      amounts.push(amount);
    }
  }

  return amounts.length > 0 ? Math.max(...amounts) : null;
}

/** Extractor as stored rows were hashed; content-hash identity ONLY (identityFirm). */
export function legacyExtractTwfscFirm(title: string): string {
  const cleaned = normalizeWhitespace(title)
    .replace(/[（(]\s*(?:listed company|otc company)[^)）]*[)）]/gi, "")
    .trim();

  const patterns = [
    /^Administrative Fine Imposed on (?:the )?(?:Responsible Person of )?(.+?)(?:\s+for\b.*)?$/i,
    /^Sanctions? on (?:Employee of )?(.+?)(?:\s+for\b.*)?$/i,
    /^Disciplinary (?:Action|Case) [Aa]gainst (.+?)(?:\s+for\b.*)?$/i,
    /^Punishment(?: Imposed)? (?:of|on) (.+?)(?:\s+(?:for|and)\b.*)?$/i,
    /^Imposing Fines on (?:the )?(?:Person Responsible for the Behavior of )?(.+?)(?:\s+for\b.*)?$/i,
    /^(.+?)\s+was Sanctioned(?:\s+for\b.*)?$/i,
    /^(.+?)\s+for (?:the )?Violation of\b.*$/i,
  ];

  for (const pattern of patterns) {
    const match = cleaned.match(pattern);
    if (match?.[1]) {
      const candidate = normalizeWhitespace(match[1]).replace(/[.,;:]+$/g, "");
      if (candidate && candidate.length <= 180) {
        return candidate;
      }
    }
  }

  return cleaned.length <= 180 ? cleaned : cleaned.slice(0, 180);
}

const TWFSC_LEFTOVER_LEAD = /\b(?:responsible|person|employees?|personnel|associated|representative|fines?|sanctions?|sanctioned|disciplinary|penalty|imposed|disposition|violat\w*|infractions?|punishment|former)\b/i;

const TWFSC_TERMINATOR =
  /\s*(?:\(|\[|,?\s+and\s+(?:its|their|employees?|personnel|former)\b|\s+(?:for|as the|in violation|in case|in connection|violating|sanctioned|fined|disciplined)\b|\.\s*\d\.|\s+\d\.\s).*$/i;
const TWFSC_TERMINATOR_PROBE = new RegExp(TWFSC_TERMINATOR.source.replace(/\.\*\$$/, ""), "i");

const TWFSC_LEAD_PATTERNS = [
  // who is sanctioned: roles inside a company
  String.raw`(?:the\s+)?(?:former\s+)?(?:(?:responsible|statutory)\s+)?(?:persons?\s+(?:responsible|in charge)|responsible\s+persons?|person[- ]in[- ]charge|representative|associated person|an? employee|employees?|personnel)\s+(?:of|at)\s+(?:the\s+)?(?:(?:corporate\s+)?(?:act|conduct)s?\s+(?:of|by)\s+)?`,
  String.raw`(?:the\s+)?(?:person\s+responsible|responsible\s+person)\s+for\s+(?:the\s+)?(?:(?:act|conduct)s?\s+(?:of|by)\s+|violations?\s+of\s+(?:the\s+)?law\s+at\s+)`,
  // what was done
  String.raw`(?:imposed|issued|is imposed|was imposed)\s+(?:on|against|to)\s+`,
  String.raw`(?:sanctions?|penalt(?:y|ies)|fines?)\s+(?:imposed\s+)?(?:on|against|for)\s+`,
  String.raw`sanctions? imposed in case of violation of [\w\s,&'-]+? by\s+`,
  String.raw`disciplinary (?:actions?|procedures)\s+(?:imposed\s+)?(?:on|against)\s+`,
  String.raw`disposition\s+(?:imposed on|issued to)\s+`,
  String.raw`(?:decision against )?violations? of [\w\s,&'-]+? by\s+(?:an?\s+)?`,
  String.raw`infractions by\s+`,
  String.raw`pecuniary fine for the statutory representative of\s+`,
].join("|");

/**
 * Party named in a TWFSC sanction title, or null when the title only describes a
 * role ("Administrative fine imposed on the person responsible") or a batch of
 * firms. Display only; identity uses legacyExtractTwfscFirm.
 */
export function extractTwfscParty(title: string): string | null {
  // A legacy extraction that is already a clean company name is kept as it was stored.
  const legacy = legacyExtractTwfscFirm(title);
  if (assessEntityName(legacy).ok && !TWFSC_LEFTOVER_LEAD.test(legacy)) return legacy;

  let t = normalizeWhitespace(title)
    .replace(/^Financial Supervisory Commission\s*\(Press Release\)\s*/i, "")
    .replace(/^(?:The\s+)?Punishment of\s+/i, "")
    .replace(/(Ltd\.|Corp\.|Inc\.|Limited|Corporation)for\b/g, "$1 for");

  if (/\b\d+\s+Securities Firms\b/i.test(t) || /^The FSC Imposed\b/i.test(t)) return null;
  const subjectFirst = t.match(/^(.+?(?:Corporation|Corp\.?|Co\.,? Ltd\.?|Limited|Inc\.?))\s+(?:Penalty|Sanctions?|Fines?)\s+on\b/i);
  if (subjectFirst) t = subjectFirst[1];

  const leadRe = () => new RegExp(`\\b(?:${TWFSC_LEAD_PATTERNS})`, "gi");
  let isEmployeeRole = false;
  let rest = t;
  for (let guard = 0; guard < 5; guard += 1) {
    const next = leadRe().exec(rest);
    if (!next) break;
    // A terminator before the next lead means the lead belongs to the tail
    // ("... Co., Ltd. and employee for violation ...").
    if (guard > 0 && TWFSC_TERMINATOR_PROBE.test(rest.slice(0, next.index))) break;
    if (/\b(?:employees?|associated person|personnel)\b/i.test(next[0])) isEmployeeRole = true;
    rest = rest.slice(next.index + next[0].length);
  }
  t = rest === t ? t.replace(/^(?:sanctions?|fines?)\s+/i, "") : rest;

  // "Former associated Person of Yuanta Futures Mr. Guo": the individual is named.
  const honorific = t.match(/^(.*?)\s+((?:Mr|Ms|Mrs)\.?\s+[A-Z][\w-]+)\s*(?:Sanctioned.*)?$/);
  if (honorific) return `${honorific[2]} (${honorific[1].trim()})`;

  const tail = t.replace(TWFSC_TERMINATOR, "");
  t = tail.replace(/^the\s+/i, "");
  if (/\s+Employees?$/.test(t)) {
    isEmployeeRole = true;
    t = t.replace(/\s+Employees?$/, "");
  }
  const keepDot = /\b(?:Ltd|Co|Inc|Corp|Res|Tech|Ind)\.$/i.test(t.replace(/[\s,;:]+$/g, ""));
  t = normalizeWhitespace(t.replace(/[\s.,;:]+$/g, "")) + (keepDot ? "." : "");
  if (!t || t.length < 3) return null;
  if (isEmployeeRole && !/^employees?\b/i.test(t)) t = `Employee of ${t}`;
  return assessEntityName(t).ok ? t : null;
}

export function extractTwfscFirm(title: string): string {
  return extractTwfscParty(title) ?? unnamedParty("TWFSC").name;
}

export function categorizeTwfscTitle(title: string): string[] {
  const normalized = title.toLowerCase();
  const categories: string[] = [];

  if (/accountant|auditor|certified public|financial statement|disclosure|report/.test(normalized)) {
    categories.push("DISCLOSURE");
  }
  if (MARKET_ABUSE_WORDS.test(normalized)) {
    categories.push("MARKET_ABUSE");
  }
  if (/securities|futures|investment trust|portfolio|business/.test(normalized)) {
    categories.push("CONDUCT");
  }

  return categories.length > 0 ? [...new Set(categories)] : ["SUPERVISORY_SANCTION"];
}

export function buildTwfscRecord(
  row: TwfscListingRow,
  amount: number | null,
): DbReadyRecord {
  const twfscParty = extractTwfscParty(row.title);
  const twfscName = twfscParty ?? unnamedParty("TWFSC").name;
  return buildEuFineRecord({
    regulator: "TWFSC",
    regulatorFullName: "Financial Supervisory Commission",
    countryCode: "TW",
    countryName: "Taiwan",
    firmIndividual: twfscName,
    identityFirm: legacyExtractTwfscFirm(row.title),
    firmCategory: twfscParty === null ? UNNAMED_PARTY_CATEGORY : "Financial Entity",
    amount,
    currency: "TWD",
    dateIssued: row.dateIssued,
    breachType: row.title,
    breachCategories: categorizeTwfscTitle(row.title),
    summary: row.title,
    finalNoticeUrl: row.detailUrl,
    sourceUrl: row.detailUrl,
    dedupeKey: row.dataserno,
    rawPayload: row,
  });
}

async function fetchTwfscListingPage(page: number): Promise<TwfscListingRow[]> {
  try {
    const html = await fetchText(buildTwfscListUrl(page), { timeout: 45000 });
    return parseTwfscListingHtml(html);
  } catch {
    return [];
  }
}

async function enrichTwfscAmount(row: TwfscListingRow): Promise<number | null> {
  try {
    const html = await fetchText(row.detailUrl, { timeout: 45000 });
    return parseTwfscAmountFromDetail(html);
  } catch {
    return null;
  }
}

export async function loadTwfscLiveRecords(): Promise<DbReadyRecord[]> {
  const flags = getCliFlags();
  const rowsByKey = new Map<string, TwfscListingRow>();

  for (let page = 1; page <= TWFSC_MAX_PAGES; page += 1) {
    const rows = await fetchTwfscListingPage(page);
    if (rows.length === 0) {
      break; // windowed pager returns an empty list block past the end
    }

    let newRows = 0;
    for (const row of rows) {
      if (!rowsByKey.has(row.dataserno)) {
        rowsByKey.set(row.dataserno, row);
        newRows += 1;
      }
    }

    if (newRows === 0) {
      break; // guard against a pager that clamps to the last page
    }
  }

  let listingRows = [...rowsByKey.values()];
  if (flags.limit && flags.limit > 0) {
    listingRows = listingRows.slice(0, flags.limit);
  }

  const enrichBudget =
    TWFSC_ENRICH_LIMIT > 0
      ? Math.min(TWFSC_ENRICH_LIMIT, listingRows.length)
      : listingRows.length;

  const amounts = await mapWithConcurrency(
    listingRows,
    Math.max(1, TWFSC_CONCURRENCY),
    async (row, index) =>
      index < enrichBudget ? enrichTwfscAmount(row) : null,
  );

  return listingRows
    .map((row, index) => buildTwfscRecord(row, amounts[index]))
    .sort((left, right) => right.dateIssued.localeCompare(left.dateIssued));
}

export async function main() {
  await runScraper({
    name: "🇹🇼 TWFSC Administrative Sanction Scraper",
    region: "APAC",
    regulatorCode: "TWFSC",
    liveLoader: loadTwfscLiveRecords,
    testLoader: loadTwfscLiveRecords,
  });
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main().catch((error) => {
    console.error("❌ TWFSC scraper failed:", error);
    process.exit(1);
  });
}
