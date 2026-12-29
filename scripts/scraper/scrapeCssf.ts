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
  parseMonthNameDate,
} from "./lib/euFineHelpers.js";
import { cssfSubjects } from "./lib/nationalNoticeSubject.js";
import { readCssfFine } from "./lib/rulingFines.js";
import { runScraper } from "./lib/runScraper.js";
import { UNNAMED_PARTY_CATEGORY } from "./lib/entityName.js";

const CSSF_BASE_URL = "https://www.cssf.lu";
const CSSF_SEARCH_URL = "https://www.cssf.lu/en/search/sanction";

export interface CssfSearchEntry {
  title: string;
  detailUrl: string;
}

interface CssfSearchPage {
  entries: CssfSearchEntry[];
  nextPageUrl: string | null;
}

export interface CssfDetail {
  title: string;
  subtitle: string;
  pdfUrl: string | null;
}

export function parseCssfSearchPage(
  html: string,
  pageUrl: string,
): CssfSearchPage {
  const $ = cheerio.load(html);
  const entries = new Map<string, CssfSearchEntry>();

  $("h3.library-element__title a[href*='/en/Document/']").each((_, element) => {
    const title = normalizeWhitespace($(element).text());
    const href = normalizeWhitespace($(element).attr("href") || "");
    if (!title || !href || !/^Administrative sanction/i.test(title)) {
      return;
    }

    const detailUrl = makeAbsoluteUrl(CSSF_BASE_URL, href);
    entries.set(detailUrl, { title, detailUrl });
  });

  const nextHref = normalizeWhitespace(
    $("nav[aria-label='Pagination'] a[title='Next page']").first().attr("href")
      || "",
  );

  return {
    entries: [...entries.values()],
    nextPageUrl: nextHref ? makeAbsoluteUrl(pageUrl, nextHref) : null,
  };
}

export function parseCssfDetailHtml(html: string, detailUrl: string): CssfDetail {
  const $ = cheerio.load(html);
  const pdfLinks = $("a.doc-link-title[href$='.pdf']");

  let englishPdfUrl: string | null = null;
  let fallbackPdfUrl: string | null = null;
  pdfLinks.each((_, element) => {
    const href = normalizeWhitespace($(element).attr("href") || "");
    if (!href) {
      return;
    }

    const absolute = makeAbsoluteUrl(CSSF_BASE_URL, href);
    fallbackPdfUrl ||= absolute;

    const text = normalizeWhitespace($(element).text()).toLowerCase();
    if (text.includes("english") || href.toLowerCase().includes("_en.")) {
      englishPdfUrl = absolute;
    }
  });

  return {
    title: normalizeWhitespace($("h1.single-news__title").text()),
    subtitle: normalizeWhitespace($(".single-news__subtitle p").first().text()),
    pdfUrl: englishPdfUrl || fallbackPdfUrl,
  };
}

export function extractCssfDate(title: string) {
  const normalized = normalizeWhitespace(title)
    .replace(/^Administrative sanctions?\s+of\s+/i, "");
  const singleDate = parseMonthNameDate(normalized);
  if (singleDate) {
    return singleDate;
  }

  const multiDateMatch = normalized.match(
    /^(\d{1,2}(?:\s*,\s*\d{1,2})*(?:\s+and\s+\d{1,2})?)\s+([A-Za-z]+)\s+(\d{4})$/i,
  );
  if (!multiDateMatch) {
    return null;
  }

  const days = multiDateMatch[1]
    .split(/(?:,|\band\b)/i)
    .map((part) => Number.parseInt(part.trim(), 10))
    .filter((day) => Number.isFinite(day));
  if (days.length === 0) {
    return null;
  }

  return parseMonthNameDate(
    `${Math.max(...days)} ${multiDateMatch[2]} ${multiDateMatch[3]}`,
  );
}

export function extractCssfFirm(subtitle: string) {
  const normalized = normalizeWhitespace(subtitle);
  const match = normalized.match(/imposed on (.+)$/i);
  if (match) return normalizeWhitespace(match[1]);

  // Anonymised decisions name a class, not a firm: "Administrative sanction on
  // a réviseur d'entreprises agréé ("approved statutory auditor")". Keep the
  // class so the row is promoted as an unnamed subject rather than aborting.
  const anonymised = normalized.match(/\bsanctions?\s+(?:on|against)\s+(?:an?|the)?\s*(.+)$/i);
  if (anonymised) {
    const descriptor = normalizeWhitespace(
      anonymised[1].replace(/[“”"]/g, "").replace(/\s*\(\s*/g, " (").replace(/\.$/, ""),
    );
    if (descriptor.length >= 3) return `Unnamed ${descriptor}`;
  }
  return null;
}

const CSSF_ENTITY_CLASS =
  /^the (?:credit institution|investment firm|(?:alternative )?investment fund manager|electronic money institution|payment institution|(?:specialised|support) PFS|réviseur d[’']entreprises agréé(?: \([^)]*\))?,?) +/i;
const CSSF_COUNTED_CLASS = /^([Tt]wo|[Tt]hree|[Ff]our|[Ff]ive|[Ss]ix|[Ss]even|[Ee]ight|[Nn]ine|[Tt]en) +([a-zé].*)$/;

/**
 * Party to display, from the value extractCssfFirm returns (which stays the
 * content-hash identity). CSSF writes "the <class of entity> <name>" for named
 * parties and "a <class of entity>" or "three <class>" when it names nobody.
 */
export function cssfParty(extracted: string): { name: string; unnamed: boolean } {
  // Register history ("(formerly ...)", "(deleted ...)") is not part of the name.
  const value = normalizeWhitespace(extracted).replace(/ *\((?:formerly|deleted) .*\)$/i, "");
  if (value.startsWith("Unnamed ")) return { name: value, unnamed: true };

  if (CSSF_ENTITY_CLASS.test(value)) {
    return { name: value.replace(CSSF_ENTITY_CLASS, ""), unnamed: false };
  }

  const describe = (text: string) =>
    normalizeWhitespace(text.replace(/[“”"]/g, "").replace(/\.$/, ""));
  const counted = value.match(CSSF_COUNTED_CLASS);
  if (counted) return { name: `Unnamed ${describe(counted[2])} (${counted[1].toLowerCase()})`, unnamed: true };
  const classOnly = value.match(/^(?:an?|the(?= members\b)) +([a-zé].*)$/);
  if (classOnly) return { name: `Unnamed ${describe(classOnly[1])}`, unnamed: true };
  return { name: value, unnamed: false };
}

function categorizeCssfRecord(text: string) {
  const normalized = text.toLowerCase();
  const categories: string[] = [];

  if (normalized.includes("transaction reporting")) {
    categories.push("REPORTING");
  }
  if (normalized.includes("market abuse")) {
    categories.push("MARKET_ABUSE");
  }
  if (normalized.includes("aml") || normalized.includes("anti-money laundering")) {
    categories.push("AML");
  }
  if (normalized.includes("governance")) {
    categories.push("GOVERNANCE");
  }

  return categories.length > 0 ? categories : ["SUPERVISORY_SANCTION"];
}

async function loadCssfEntries(limit: number | null) {
  const entries = new Map<string, CssfSearchEntry>();
  let nextPageUrl: string | null = CSSF_SEARCH_URL;

  while (nextPageUrl) {
    const html = await fetchText(nextPageUrl, { timeout: 120_000 });
    const page = parseCssfSearchPage(html, nextPageUrl);

    for (const entry of page.entries) {
      entries.set(entry.detailUrl, entry);
      if (limit && entries.size >= limit) {
        return [...entries.values()];
      }
    }

    nextPageUrl = page.nextPageUrl;
  }

  return [...entries.values()];
}

async function enrichCssfEntry(entry: CssfSearchEntry) {
  const detailHtml = await fetchText(entry.detailUrl, { timeout: 120_000 });
  const detail = parseCssfDetailHtml(detailHtml, entry.detailUrl);
  const dateIssued = extractCssfDate(detail.title || entry.title);
  const extractedFirm = extractCssfFirm(detail.subtitle);

  if (!dateIssued || !extractedFirm) {
    throw new Error(`Unable to parse CSSF detail entry: ${entry.detailUrl}`);
  }

  let pdfText = "";
  if (detail.pdfUrl) {
    try {
      pdfText = await extractPdfTextFromUrl(detail.pdfUrl);
    } catch {
      pdfText = "";
    }
  }

  // The notice's own heading says what the case was about; one word further down does not.
  const subjects = cssfSubjects(pdfText);
  const textCorpus = `${detail.title} ${detail.subtitle} `;
  const amount = pdfText ? readCssfFine(pdfText) : null;

  const party = cssfParty(extractedFirm);

  return buildEuFineRecord({
    regulator: "CSSF",
    regulatorFullName: "Commission de Surveillance du Secteur Financier",
    countryCode: "LU",
    countryName: "Luxembourg",
    firmIndividual: party.name,
    identityFirm: extractedFirm,
    firmCategory: party.unnamed ? UNNAMED_PARTY_CATEGORY : "Financial Institution",
    amount,
    // The server had no PDF reader until December 2026, so every stored row was saved without an amount.
    legacyAmountIdentity: null,
    currency: "EUR",
    dateIssued,
    breachType: detail.subtitle || detail.title,
    breachCategories: subjects.length ? subjects : categorizeCssfRecord(textCorpus),
    subjectFromNotice: pdfText.trim().length >= 400,
    summary: `${detail.title}. ${detail.subtitle}${amount ? `. The CSSF imposed a fine of EUR ${amount.toLocaleString("en-GB")}.` : ""}`.trim(),
    finalNoticeUrl: detail.pdfUrl,
    sourceUrl: entry.detailUrl,
    rawPayload: {
      entry,
      detail,
      pdfTextPreview: pdfText.slice(0, 500),
    },
  });
}

export async function loadCssfLiveRecords() {
  const flags = getCliFlags();
  const entries = await loadCssfEntries(flags.limit && flags.limit > 0 ? flags.limit : null);
  // One unparseable detail page must not discard the whole run: log and skip.
  const results = await mapWithConcurrency(entries, 4, async (entry) => {
    try {
      return await enrichCssfEntry(entry);
    } catch (error) {
      console.warn(
        `⚠️ Skipping CSSF entry ${entry.detailUrl}: ${error instanceof Error ? error.message : String(error)}`,
      );
      return null;
    }
  });
  return results.filter((record): record is NonNullable<typeof record> => record !== null);
}

export async function main() {
  await runScraper({
    name: "🇱🇺 CSSF Administrative Sanctions Scraper",
    liveLoader: loadCssfLiveRecords,
    testLoader: loadCssfLiveRecords,
    matchStoredByNotice: true,
    // A night when a PDF cannot be read must not blank an amount already read from it.
    preserveExistingEnrichmentWhenIncomingAmountNull: true,
  });
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main().catch((error) => {
    console.error("❌ CSSF scraper failed:", error);
    process.exit(1);
  });
}
