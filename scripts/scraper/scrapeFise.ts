import "dotenv/config";
import * as cheerio from "cheerio";
import { fileURLToPath } from "node:url";
import {
  buildEuFineRecord,
  extractPdfTextFromUrl,
  fetchText,
  getCliFlags,
  makeAbsoluteUrl,
  mapWithConcurrency,
  normalizeWhitespace,
  parseLargestAmountFromText,
  legacyIdentity,
} from "./lib/euFineHelpers.js";
import { runScraper } from "./lib/runScraper.js";

const FISE_BASE_URL = "https://www.fi.se";
const FISE_LIST_URL = "https://www.fi.se/en/published/sanctions/financial-firms/";

export interface FiseEntry {
  title: string;
  detailUrl: string;
  dateIssued: string;
  intro: string;
}

interface FiseListPage {
  entries: FiseEntry[];
  /** The "show more" endpoint behind the list, or null when the list is complete. */
  loadMoreUrl: string | null;
  lastPage: number;
}

interface FiseLoadMoreResponse {
  totalHits?: number;
  items?: Array<{ title?: string; url?: string; published?: string; ingress?: string }>;
}

interface FiseDetail {
  title: string;
  dateIssued: string | null;
  summary: string;
  categories: string[];
  pdfUrl: string | null;
}

export function parseFiseListPage(html: string, pageUrl: string): FiseListPage {
  const $ = cheerio.load(html);
  const entries = new Map<string, FiseEntry>();

  $(".list-item.extended-click-area").each((_, element) => {
    const item = $(element);
    const href = normalizeWhitespace(item.find("h2 a").attr("href") || "");
    const title = normalizeWhitespace(item.find("h2 a").text());
    const dateIssued = parseFiseDate(item.find(".date").text());
    const intro = normalizeWhitespace(item.find(".introduction").text());

    if (!href || !title || !dateIssued) {
      return;
    }

    const detailUrl = makeAbsoluteUrl(FISE_BASE_URL, href);
    entries.set(detailUrl, {
      title,
      detailUrl,
      dateIssued,
      intro,
    });
  });

  // "Show more" is script-driven: ?page=N on the HTML page always repeats the
  // first ten. The site's script reads <list>/loadmore?page=N (JSON) instead.
  const pager = $("#paging a[href]").first();
  const moreHref = normalizeWhitespace(pager.attr("href") || "");
  const loadMoreUrl = moreHref
    ? makeAbsoluteUrl(pageUrl, moreHref.replace(/\/\w*\?/, "/loadmore?"))
    : null;

  return {
    entries: [...entries.values()],
    loadMoreUrl,
    lastPage: Number.parseInt(pager.attr("data-last-page") || "1", 10) || 1,
  };
}

export function parseFiseLoadMore(payload: string): { entries: FiseEntry[]; totalHits: number } {
  const data = JSON.parse(payload) as FiseLoadMoreResponse;
  const entries = (data.items ?? []).flatMap((item) => {
    const title = normalizeWhitespace(item.title || "");
    const href = normalizeWhitespace(item.url || "");
    const dateIssued = parseFiseDate(item.published || "");
    if (!title || !href || !dateIssued) return [];
    return [{
      title,
      detailUrl: makeAbsoluteUrl(FISE_BASE_URL, href),
      dateIssued,
      // The JSON ingress can carry inline markup.
      intro: normalizeWhitespace(cheerio.load(item.ingress || "", null, false).text()),
    }];
  });
  return { entries, totalHits: data.totalHits ?? 0 };
}

export function parseFiseDate(input: string) {
  const cleaned = normalizeWhitespace(input);
  const match = cleaned.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) {
    return null;
  }

  return `${match[1]}-${match[2]}-${match[3]}`;
}

/** Extractor as some stored rows were hashed; content-hash identity ONLY. */
function legacyExtractFiseFirm(title: string) {
  return /[’']s authorisation is withdrawn$/i.test(normalizeWhitespace(title))
    ? "Finansinspektionen"
    : null;
}

export function extractFiseFirm(title: string, text = "") {
  const normalizedTitle = normalizeWhitespace(title);
  const normalizedText = normalizeWhitespace(text);
  const titlePatterns = [
    /^FI issues (.+?) a (?:remark|warning|caution)\b/i,
    /^FI withdraws(?: the)? authorisation (?:of|for) (.+)$/i,
    /^(.+?) rec(?:ei|ie)ves\b/i, // FI has published "recieves"
    /^(.+?)[’']s authorisation is withdrawn$/i,
    /^Withdrawn authorisation for (.+)$/i,
    /^(.+?) shall pay\b/i,
    /^([^:]+): adverse remark\b/i,
    /^(.+?) is issued\b/i,
    /^(.+?) gets\b/i,
    /^Warning issued to (.+)$/i,
  ];

  for (const pattern of titlePatterns) {
    const match = normalizedTitle.match(pattern);
    if (match?.[1]) {
      const titleCandidate = normalizeWhitespace(match[1]);

      // Some FI titles truncate the legal suffix, but the summary repeats the
      // full company name. Prefer that fuller name when the title ends with a
      // lowercase token and the text includes a legal-suffix variant.
      if ((/\b[a-zåäö]{2,}\b/.test(titleCandidate) || /^FI issues /i.test(normalizedTitle)) && normalizedText) {
        const escapedTitleCandidate = titleCandidate.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        const expandedMatch = normalizedText.match(
          new RegExp(
            `\\b(${escapedTitleCandidate}\\s+(?:AB|publ|Bank\\s+AB|S\\.A\\.|Ltd|Limited|LLC|GmbH))\\b`,
            "i",
          ),
        );
        if (expandedMatch?.[1]) {
          return normalizeWhitespace(expandedMatch[1]);
        }
      }

      return titleCandidate;
    }
  }

  const textPatterns = [
    /^(?:The Swedish Financial Supervisory Authority \(FI\)\s+)?Finansinspektionen issues ([A-ZÅÄÖ][^,.]{2,}?)(?:\s+\([^)]*\))?\s+(?:a remark|a warning|a caution)\b/i,
    /^([A-ZÅÄÖ][^.(]{2,}?)\s+\([^)]+\)\s+is\b/,
    /^([A-ZÅÄÖ][^,.]{2,}?)\s+is\b/,
    /^Finansinspektionen has investigated ([A-ZÅÄÖ][^,.]{2,}?)(?:\s|,)/i,
  ];

  for (const pattern of textPatterns) {
    const match = normalizedText.match(pattern);
    if (match?.[1]) {
      return normalizeWhitespace(match[1]);
    }
  }

  return null;
}

/**
 * FI has headlined a Folksam Liv decision "Folksam Sak". When the decision page
 * calls "the company" a sibling of the headline name (same first word, same
 * length, different rest), the decision text wins.
 */
export function correctFiseSibling(headlineName: string, detailText: string) {
  const alias = normalizeWhitespace(detailText).match(/\(([^()]{3,60}?) or the company\)/i)?.[1];
  if (!alias) return headlineName;
  const [a, b] = [headlineName.split(" "), alias.split(" ")];
  const sibling = a.length === 2 && b.length === 2 && a[0] === b[0] && a[1] !== b[1];
  return sibling ? alias : headlineName;
}

export function parseFiseDetailHtml(html: string, detailUrl: string): FiseDetail {
  const $ = cheerio.load(html);
  const dateBlock = normalizeWhitespace($(".date-and-category").first().text());
  const summary = normalizeWhitespace($(".editor-content").text());
  const pdfHref = normalizeWhitespace($('a[href$=".pdf"]').first().attr("href") || "");
  const categories = dateBlock
    .split("|")
    .slice(1)
    .map((part) => normalizeWhitespace(part))
    .filter(Boolean);

  return {
    title: normalizeWhitespace($("h1").first().text()),
    dateIssued: parseFiseDate(dateBlock.split("|")[0] || ""),
    summary,
    categories,
    pdfUrl: pdfHref ? makeAbsoluteUrl(FISE_BASE_URL, pdfHref) : null,
  };
}

function categorizeFiseRecord(text: string) {
  const normalized = text.toLowerCase();
  const categories: string[] = [];

  if (
    normalized.includes("anti-money laundering")
    || normalized.includes("money laundering")
    || normalized.includes("aml")
  ) {
    categories.push("AML");
  }
  if (normalized.includes("consumer credit")) {
    categories.push("CONSUMER_CREDIT");
  }
  if (
    normalized.includes("internal governance")
    || normalized.includes("governance")
    || normalized.includes("internal control")
  ) {
    categories.push("GOVERNANCE");
  }
  if (normalized.includes("insurance distribution") || normalized.includes("insurance")) {
    categories.push("INSURANCE");
  }
  if (
    normalized.includes("securities")
    || normalized.includes("market abuse")
    || normalized.includes("securities market")
  ) {
    categories.push("MARKETS_SUPERVISION");
  }

  return categories.length > 0 ? categories : ["SUPERVISORY_SANCTION"];
}

export async function loadFiseEntries(
  limit: number | null,
  getText: (url: string) => Promise<string> = fetchText,
) {
  const entries = new Map<string, FiseEntry>();
  const firstPage = parseFiseListPage(await getText(FISE_LIST_URL), FISE_LIST_URL);
  for (const entry of firstPage.entries) entries.set(entry.detailUrl, entry);

  // FI's list always runs over several pages. Without its pager we would store page one only.
  if (!limit && (!firstPage.loadMoreUrl || firstPage.lastPage < 2)) throw new Error("FISE list has no further pages; its layout has probably changed");

  let totalHits = 0;
  if (firstPage.loadMoreUrl) {
    for (let page = 2; page <= firstPage.lastPage && !(limit && entries.size >= limit); page += 1) {
      const url = new URL(firstPage.loadMoreUrl);
      url.searchParams.set("page", String(page));
      const more = parseFiseLoadMore(await getText(url.toString()));
      totalHits = Math.max(totalHits, more.totalHits);
      if (more.entries.length === 0) break;
      for (const entry of more.entries) entries.set(entry.detailUrl, entry);
    }
  }

  // A short list would look like a complete one, so say so instead.
  if (!limit && entries.size < totalHits * 0.9) {
    throw new Error(`FISE list incomplete: read ${entries.size} of ${totalHits} entries`);
  }
  const all = [...entries.values()];
  return limit ? all.slice(0, limit) : all;
}

async function enrichFiseEntry(entry: FiseEntry) {
  const detailHtml = await fetchText(entry.detailUrl);
  const detail = parseFiseDetailHtml(detailHtml, entry.detailUrl);

  let pdfText = "";
  if (detail.pdfUrl) {
    try {
      pdfText = await extractPdfTextFromUrl(detail.pdfUrl);
    } catch {
      pdfText = "";
    }
  }

  // The announcement states the fine. The decision behind it also quotes turnover, earlier fines and the legal maximum.
  const textCorpus = `${entry.title} ${entry.intro} ${detail.summary}`;
  const headlineName = extractFiseFirm(entry.title, `${entry.intro} ${detail.summary} ${pdfText}`);
  const firmIndividual = headlineName && correctFiseSibling(headlineName, `${entry.intro} ${detail.summary}`);

  // FI itself is never the sanctioned party.
  if (!firmIndividual || /^Finansinspektionen$/i.test(firmIndividual)) {
    console.warn(`⚠️ Skipping FISE entry with no single named party: ${entry.title} (${entry.detailUrl})`);
    return null;
  }

  const amount = parseLargestAmountFromText(textCorpus, {
    currency: "SEK",
    keywords: [
      "administrative fine",
      "fine",
      "sanction",
      "remark",
      "warning",
    ],
  });
  const legacyAmountIdentity = legacyIdentity(() =>
    parseLargestAmountFromText(textCorpus, {
    currency: "SEK",
    keywords: [
      "administrative fine",
      "fine",
      "sanction",
      "remark",
      "warning",
    ],
  }),
  );

  return buildEuFineRecord({
    regulator: "FISE",
    regulatorFullName: "Finansinspektionen",
    countryCode: "SE",
    countryName: "Sweden",
    firmIndividual,
    identityFirm: legacyExtractFiseFirm(entry.title) ?? firmIndividual,
    firmCategory: "Financial Institution",
    amount,
    legacyAmountIdentity,
    currency: "SEK",
    dateIssued: detail.dateIssued || entry.dateIssued,
    breachType: detail.title || entry.title,
    breachCategories: categorizeFiseRecord(textCorpus),
    summary: (entry.intro.length >= 10 ? entry.intro : detail.summary) || entry.title,
    finalNoticeUrl: detail.pdfUrl,
    sourceUrl: entry.detailUrl,
    rawPayload: {
      entry,
      detail,
      pdfTextPreview: pdfText.slice(0, 500),
    },
  });
}

export async function loadFiseLiveRecords() {
  const flags = getCliFlags();
  const entries = await loadFiseEntries(flags.limit && flags.limit > 0 ? flags.limit : null);
  const records = await mapWithConcurrency(entries, 2, enrichFiseEntry);
  return records.filter((record) => record !== null);
}

export async function main() {
  await runScraper({
    name: "🇸🇪 Finansinspektionen Sanctions Scraper",
    liveLoader: loadFiseLiveRecords,
    testLoader: loadFiseLiveRecords,
    matchStoredByNotice: true,
    preserveExistingEnrichmentWhenIncomingAmountNull: true,
  });
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main().catch((error) => {
    console.error("❌ FISE scraper failed:", error);
    process.exit(1);
  });
}
