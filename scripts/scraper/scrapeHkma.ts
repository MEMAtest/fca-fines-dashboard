import "dotenv/config";
import axios from "axios";
import * as cheerio from "cheerio";
import { fileURLToPath } from "node:url";
import {
  buildEuFineRecord,
  type DbReadyRecord,
  getCliFlags,
  mapWithConcurrency,
  normalizeWhitespace,
  parseLargestAmountFromText,
  legacyIdentity,
  parseMonthNameDate,
} from "./lib/euFineHelpers.js";
import { runScraper } from "./lib/runScraper.js";

const HKMA_API_URL = "https://api.hkma.gov.hk/public/press-releases";
// The API is HKMA's canonical machine-readable source.  The regulator also
// publishes the same enforcement category as an official HTML listing; use it
// only as a fail-closed availability fallback when the API is unavailable.
const HKMA_ENFORCEMENT_PAGE_URL =
  "https://www.hkma.gov.hk/eng/news-and-media/press-releases/enforcement/";
const HKMA_ENFORCEMENT_LISTING_API_URL =
  "https://www.hkma.gov.hk/eng/news-and-media/press-releases/api";
const HKMA_OFFICIAL_ORIGIN = "https://www.hkma.gov.hk";
const HKMA_PRESS_RELEASE_PATH = "/eng/news-and-media/press-releases/";
// Keep the request at HKMA's validated 100-row response size; larger requests
// were silently capped and made the first page look like the whole archive.
export const HKMA_LIST_PAGE_SIZE = 100;
const HKMA_API_RETRY_ATTEMPTS =
  Number.parseInt(process.env.HKMA_API_RETRY_ATTEMPTS || "", 10) || 4;

interface HkmaApiRecord {
  title?: string;
  link?: string;
  date?: string;
}

interface HkmaApiResponse {
  result?: {
    records?: HkmaApiRecord[];
  };
}

interface HkmaOfficialListingRecord {
  publish_date?: string;
  title?: string;
  url?: string;
}

interface HkmaOfficialListingResponse {
  datasize?: number;
  data?: HkmaOfficialListingRecord[];
}

export interface HkmaEntry {
  title: string;
  detailUrl: string;
  dateIssued: string;
}

interface HkmaDetail {
  title: string;
  dateIssued: string | null;
  summary: string;
  body: string;
}

const HKMA_TITLE_POSITIVE_PATTERNS = [
  /takes disciplinary action/i,
  /takes disciplinary actions/i,
  /reprimands and fines/i,
  /suspends registration/i,
  /\bbans?\b/i,
  /orders a fine/i,
];

const HKMA_TITLE_NEGATIVE_PATTERNS = [
  /finetech/i,
  /regtech lab/i,
  /launches/i,
  /seminar/i,
  /forum/i,
  /joint sfc\/hkma enforcement action/i,
  /enforcement collaboration between hkma and sfc/i,
  /enforcement collaboration between ia and hkma/i,
];

function firstSentence(text: string) {
  const normalized = normalizeWhitespace(text);
  if (!normalized) {
    return "";
  }

  return normalized.split(/(?<=[.!?])\s+/)[0] || normalized;
}

function parseHkmaDate(input: string | null | undefined) {
  const cleaned = normalizeWhitespace(input || "");
  if (!cleaned) {
    return null;
  }

  const isoMatch = cleaned.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (isoMatch) {
    return `${isoMatch[1]}-${isoMatch[2]}-${isoMatch[3]}`;
  }

  return parseMonthNameDate(cleaned);
}

export function isHkmaEnforcementTitle(title: string) {
  const normalized = normalizeWhitespace(title);
  if (!normalized) {
    return false;
  }

  if (HKMA_TITLE_NEGATIVE_PATTERNS.some((pattern) => pattern.test(normalized))) {
    return false;
  }

  return HKMA_TITLE_POSITIVE_PATTERNS.some((pattern) => pattern.test(normalized));
}

export function parseHkmaAmount(text: string) {
  return parseLargestAmountFromText(text, {
    currency: "HKD",
    symbols: ["HK$"],
    keywords: [
      "fine",
      "fines",
      "fined",
      "penalty",
      "disciplinary action",
      "orders a fine",
    ],
  });
}

function buildHkmaRecord(
  entry: HkmaEntry,
  detail: HkmaDetail,
  textCorpus: string,
  firmIndividual: string,
  amountOverride: number | null = parseHkmaAmount(textCorpus),
  summaryOverride: string | null = null,
  legacyAmountIdentity: number | null = legacyIdentity(() => parseHkmaAmount(textCorpus)),
) {
  return buildEuFineRecord({
    regulator: "HKMA",
    regulatorFullName: "Hong Kong Monetary Authority",
    countryCode: "HK",
    countryName: "Hong Kong",
    firmIndividual,
    firmCategory: "Financial Institution",
    amount: amountOverride,
    legacyAmountIdentity,
    currency: "HKD",
    dateIssued: detail.dateIssued || entry.dateIssued,
    breachType: detail.title || entry.title,
    breachCategories: categorizeHkmaRecord(textCorpus),
    summary: summaryOverride || detail.summary || firstSentence(textCorpus) || entry.title,
    finalNoticeUrl: entry.detailUrl,
    sourceUrl: entry.detailUrl,
    rawPayload: {
      entry,
      detail,
    },
  });
}

function extractHkmaSentence(text: string, pattern: RegExp) {
  const match = text.match(pattern);
  return normalizeWhitespace(match?.[0] || "");
}

function parseHkmaPenaltySnippet(snippet: string) {
  return parseHkmaAmount(snippet);
}

function legacyHkmaPenaltySnippet(snippet: string) {
  return legacyIdentity(() => parseHkmaAmount(snippet));
}

export function extractHkmaActionFragments(body: string) {
  const normalizedBody = normalizeWhitespace(body);

  const threeBankSentence =
    extractHkmaSentence(
      normalizedBody,
      /The Hong Kong Monetary Authority \(HKMA\) announced today .*? BCOM Hong Kong Branch\./i,
    ) || normalizedBody;
  const threeBankPenaltySentence = extractHkmaSentence(
    normalizedBody,
    /Separately, the MA has imposed pecuniary penalties of HK\$[\d,]+\s+on BCOM\(HK\)\s+and HK\$[\d,]+\s+on BCOM Hong Kong Branch\./i,
  );
  const threeBankPrimarySentence = extractHkmaSentence(
    normalizedBody,
    /The Monetary Authority \(MA\) has: \(i\) reprimanded IOBHK;.*?HK\$[\d,]+\s+on IOBHK\./i,
  );
  const threeBankMatch = threeBankSentence.match(
    /in relation to three banks:\s*(.+?)\s+\(IOBHK\),\s*(.+?)\s+\(BCOM\(HK\)\)\s+and\s+(.+?)\s+\(BCOM Hong Kong Branch\)\./i,
  );
  if (threeBankMatch) {
    return [
      {
        firmIndividual: normalizeWhitespace(threeBankMatch[1]),
        amount: parseHkmaPenaltySnippet(threeBankPrimarySentence),
        legacyAmountIdentity: legacyHkmaPenaltySnippet(threeBankPrimarySentence),
        summary: threeBankPrimarySentence,
      },
      {
        firmIndividual: normalizeWhitespace(threeBankMatch[2]),
        amount: parseHkmaPenaltySnippet(threeBankPenaltySentence),
        legacyAmountIdentity: legacyHkmaPenaltySnippet(threeBankPenaltySentence),
        summary: threeBankPenaltySentence,
      },
      {
        firmIndividual: normalizeWhitespace(threeBankMatch[3]),
        amount: parseHkmaPenaltySnippet(
          extractHkmaSentence(threeBankPenaltySentence, /and HK\$[\d,]+\s+on BCOM Hong Kong Branch\./i),
        ),
        legacyAmountIdentity: legacyHkmaPenaltySnippet(
          extractHkmaSentence(threeBankPenaltySentence, /and HK\$[\d,]+\s+on BCOM Hong Kong Branch\./i),
        ),
        summary: threeBankPenaltySentence,
      },
    ];
  }

  const fourBankStartMarker =
    "The Monetary Authority (MA) has imposed pecuniary penalties of a total of HK$";
  const fourBankSnippet = normalizedBody.includes(fourBankStartMarker)
    ? normalizedBody.slice(normalizedBody.indexOf(fourBankStartMarker))
    : normalizedBody;
  const fourBankMatch = fourBankSnippet.match(
    /The Monetary Authority \(MA\) has imposed pecuniary penalties of a total of HK\$[\d,]+\s+against\s+(.+?)\s+\(CCBA\),\s+(.+?)\s+\(CTBCHK\),\s+(.+?)\s+\(ICBCA\)\s+and\s+(.+?)\s+\(UBSHK\),\s+as well as issued orders/i,
  );
  if (fourBankMatch) {
    return fourBankMatch.slice(1, 5).map((firmIndividual) => ({
      firmIndividual: normalizeWhitespace(firmIndividual),
      amount: null,
      legacyAmountIdentity: null,
      summary: firstSentence(fourBankSnippet),
    }));
  }

  return null;
}

export function parseHkmaApiPayload(payload: HkmaApiResponse) {
  const entries = new Map<string, HkmaEntry>();

  for (const item of payload.result?.records || []) {
    const title = normalizeWhitespace(item.title || "");
    const detailUrl = normalizeWhitespace(item.link || "");
    const dateIssued = parseHkmaDate(item.date);

    if (!title || !detailUrl || !dateIssued || !isHkmaEnforcementTitle(title)) {
      continue;
    }

    entries.set(detailUrl, {
      title,
      detailUrl,
      dateIssued,
    });
  }

  return [...entries.values()];
}

/**
 * Parse the official HKMA enforcement-category HTML listing.
 *
 * This deliberately accepts only the regulator's `#press-release-result`
 * links and the same enforcement-title predicate used by the API parser. It
 * is an availability fallback, not a second source or a broader search.
 */
export function parseHkmaEnforcementListingHtml(html: string) {
  return parseHkmaEnforcementListingRecords(html).filter((entry) =>
    isHkmaEnforcementTitle(entry.title),
  );
}

function parseHkmaEnforcementListingRecords(html: string) {
  const $ = cheerio.load(html);
  const entries = new Map<string, HkmaEntry>();

  $("#press-release-result > ul").each((_, element) => {
    const item = $(element);
    const dateIssued = parseHkmaDate(item.find("li").first().text());
    const link = item.find("a[href]").first();
    const title = normalizeWhitespace(link.attr("title") || link.text() || "");
    const href = normalizeWhitespace(link.attr("href") || "");

    if (!title || !href || !dateIssued) {
      return;
    }

    const detailUrl = canonicalizeHkmaDetailUrl(href);
    entries.set(detailUrl, { title, detailUrl, dateIssued });
  });

  return [...entries.values()];
}

function getHkmaInitialListingSize(html: string, entries: HkmaEntry[]) {
  const $ = cheerio.load(html);
  const rowCount = $("#press-release-result > ul").length;
  if (rowCount === 0 || entries.length !== rowCount) {
    throw new Error("HKMA enforcement listing contained missing, malformed, or duplicate initial records");
  }
  return rowCount;
}

function canonicalizeHkmaDetailUrl(input: string) {
  let url: URL;
  try {
    url = new URL(input, HKMA_ENFORCEMENT_PAGE_URL);
  } catch {
    throw new Error("HKMA listing returned an invalid record URL");
  }
  if (url.origin !== HKMA_OFFICIAL_ORIGIN || !url.pathname.startsWith(HKMA_PRESS_RELEASE_PATH)) {
    throw new Error("HKMA listing returned a non-official press release URL");
  }
  return url.toString();
}

export function parseHkmaOfficialListingPayload(
  payload: HkmaOfficialListingResponse,
): HkmaEntry[] {
  if (
    !Number.isInteger(payload.datasize) ||
    (payload.datasize || 0) < 0 ||
    !Array.isArray(payload.data)
  ) {
    throw new Error("HKMA official listing API returned an invalid archive payload");
  }

  const entries = new Map<string, HkmaEntry>();
  for (const item of payload.data) {
    if (!item || typeof item !== "object") {
      throw new Error("HKMA official listing API returned a malformed archive record");
    }
    const title = normalizeWhitespace(item.title || "");
    const dateIssued = parseHkmaDate(item.publish_date);
    const url = normalizeWhitespace(item.url || "");
    if (!title || !dateIssued || !url) {
      throw new Error("HKMA official listing API returned a malformed archive record");
    }

    const detailUrl = canonicalizeHkmaDetailUrl(url);
    if (entries.has(detailUrl)) {
      throw new Error("HKMA official listing API repeated an archive record");
    }
    entries.set(detailUrl, { title, detailUrl, dateIssued });
  }

  return [...entries.values()];
}

export function getHkmaListingRequestContext(html: string, setCookie: string[] | undefined) {
  const $ = cheerio.load(html);
  const csrfToken =
    normalizeWhitespace($("meta[name='csrf-token']").attr("content") || "") ||
    normalizeWhitespace($("meta[name='csrf_token']").attr("content") || "");
  const cookies = (setCookie || [])
    .map((cookie) => cookie.split(";", 1)[0]?.trim())
    .filter(Boolean);
  if (!csrfToken || cookies.length === 0) {
    throw new Error("HKMA enforcement listing omitted its CSRF token or session cookie");
  }
  return { csrfToken, cookie: cookies.join("; ") };
}

export function mergeHkmaOfficialListingEntries(
  initialEntries: HkmaEntry[],
  archiveEntries: HkmaEntry[],
  archiveSize: number,
  initialSize: number,
) {
  if (
    !Number.isInteger(archiveSize) ||
    !Number.isInteger(initialSize) ||
    initialSize < 0 ||
    archiveSize < initialSize ||
    archiveEntries.length !== archiveSize - initialSize
  ) {
    throw new Error("HKMA official listing API returned an inconsistent or truncated archive");
  }

  const entries = new Map<string, HkmaEntry>();
  for (const entry of [...initialEntries, ...archiveEntries]) {
    // Dedupe defensively, then reject below if the unique total contradicts
    // HKMA's datasize (which catches unexpected overlap or repeated records).
    entries.set(entry.detailUrl, entry);
  }
  if (entries.size !== archiveSize) {
    throw new Error("HKMA official listing pages contain repeated or missing records");
  }
  return [...entries.values()].filter((entry) => isHkmaEnforcementTitle(entry.title));
}

export function parseHkmaDetailHtml(html: string) {
  const $ = cheerio.load(html);
  const title =
    normalizeWhitespace($("h1").first().text())
    || normalizeWhitespace($(".sub-page-heading").first().text());
  const container = $(".content-area").first();
  const paragraphs = container
    .find("p, li")
    .map((_, element) => normalizeWhitespace($(element).text()))
    .get()
    .filter(Boolean);
  const dateIssued =
    parseHkmaDate(
      $(".post-meta .date, .entry-date, time, .date").first().text(),
    );
  const body = normalizeWhitespace([title, ...paragraphs].join(" "));

  return {
    title,
    dateIssued,
    summary: paragraphs[0] || firstSentence(body),
    body,
  } satisfies HkmaDetail;
}

function extractHkmaFirm(title: string, body = "") {
  const normalizedTitle = normalizeWhitespace(title);
  const normalizedBody = normalizeWhitespace(body);
  const cleanCandidate = (value: string) =>
    normalizeWhitespace(
      value
        .replace(/\.\s+Monetary Authority takes disciplinary actions?.*$/i, "")
        .replace(/\.\s+The Hong Kong Monetary Authority .*$/i, ""),
    );
  const titlePatterns = [
    /fines?\s+(.+?)\s+HK\$/i,
    /against\s+(.+?)(?:\s+for|\s+under|\s+after|\s+in relation|\s+relating to|$)/i,
    /suspends registration of\s+(.+?)(?:\s+for|$)/i,
    /bans?\s+(.+?)(?:\s+for|$)/i,
  ];

  for (const pattern of titlePatterns) {
    const match = normalizedTitle.match(pattern);
    if (match?.[1]) {
      const candidate = cleanCandidate(match[1]);
      if (!/^(?:one|two|three|four|five|six|seven|eight|nine|ten)\s+\w+/i.test(candidate)) {
        return candidate;
      }
    }
  }

  const bodyPatterns = [
    /in relation to three banks:\s+(.+?)\s+The Monetary Authority \(MA\) has:/i,
    /disciplinary actions? against\s+(.+?)(?:\s+for|\s+under|$)/i,
    /reprimanded and fined\s+(.+?)(?:\s+HK\$| for |$)/i,
    /suspended registration of\s+(.+?)(?:\s+for|$)/i,
    /orders? a fine of .*? against\s+(.+?)(?:\s+for|$)/i,
  ];

  for (const pattern of bodyPatterns) {
    const match = normalizedBody.match(pattern);
    if (match?.[1]) {
      return cleanCandidate(match[1]);
    }
  }

  return null;
}

function categorizeHkmaRecord(text: string) {
  const corpus = text.toLowerCase();
  const categories: string[] = [];

  if (/anti-money laundering|counter-terrorist financing|\baml/.test(corpus)) {
    categories.push("AML");
  }
  if (/payment systems|stored value facilities/.test(corpus)) {
    categories.push("PAYMENTS");
  }
  if (/internal control|controls|record-keeping/.test(corpus)) {
    categories.push("CONTROLS");
  }
  if (/selling practices|disclosure|research reports/.test(corpus)) {
    categories.push("DISCLOSURE");
  }
  if (/registration|licen[cs]e|prohibition/.test(corpus)) {
    categories.push("LICENSING");
  }

  return categories.length > 0 ? categories : ["SUPERVISORY_SANCTION"];
}

async function loadHkmaEntries(limit: number | null) {
  const entries = new Map<string, HkmaEntry>();
  let apiUnavailable = false;
  const seenPageSignatures = new Set<string>();

  for (let offset = 0; ; offset += HKMA_LIST_PAGE_SIZE) {
    console.log(`📡 Fetching HKMA API page (offset: ${offset})...`);
    let response: HkmaApiResponse;
    try {
      response = await fetchHkmaApiPage(offset);
    } catch (error) {
      apiUnavailable = true;
      console.warn(
        `⚠️ HKMA API unavailable at offset ${offset}; falling back to the official enforcement listing.`,
      );
      if (axios.isAxiosError(error)) {
        console.warn(`   Error: ${error.code || "UNKNOWN"} - ${error.message}`);
        if (error.response?.status === 405 || error.response?.status === 403) {
          // api.hkma.gov.hk sits behind an Alibaba WAF that answers HTTP 405 to
          // datacenter and residential clients alike; the official enforcement
          // listing below is the working source (verified 2026-10-10: it lists
          // every HKMA disciplinary action, newest 2025-07-22).
          console.warn("   HKMA API host is WAF-blocked (HTTP " + error.response.status + "); this is expected, using the official listing.");
        }
      }
      break;
    }

    const records = response.result?.records || [];
    for (const entry of parseHkmaApiPayload(response)) {
      entries.set(entry.detailUrl, entry);
      if (limit && entries.size >= limit) {
        return [...entries.values()];
      }
    }

    if (!shouldFetchNextHkmaPage(records, HKMA_LIST_PAGE_SIZE, seenPageSignatures)) {
      break;
    }
  }

  if (apiUnavailable) {
    try {
      // The HKMA CDN caches the listing page (s-maxage) and can hand back a copy
      // without the per-session csrf meta tag or Set-Cookie header (seen from
      // GitHub-hosted runners, 2026-10-12). Retry with a cache-busting query so
      // the origin issues a fresh session, instead of failing on the first copy.
      let contextReady = false;
      let initialEntries: HkmaEntry[] = [];
      let initialSize = 0;
      let csrfToken = "";
      let cookie = "";
      let lastContextError: unknown = null;
      for (let attempt = 1; attempt <= HKMA_API_RETRY_ATTEMPTS; attempt += 1) {
        let pageResponse: Awaited<ReturnType<typeof axios.get<string>>>;
        try {
          pageResponse = await axios.get<string>(HKMA_ENFORCEMENT_PAGE_URL, {
          responseType: "text",
          timeout: 180000,
          params: attempt === 1 ? undefined : { _cb: `${Date.now()}-${attempt}` },
          headers: {
            "User-Agent":
              "Mozilla/5.0 (compatible; MEMA-Regulatory-Scraper/1.0; +https://regactions.com)",
            Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
            "Accept-Language": "en-US,en;q=0.9",
            "Cache-Control": "no-cache",
            Pragma: "no-cache",
          },
        });
        } catch (networkError) {
          lastContextError = networkError;
          console.warn(
            `   HKMA listing attempt ${attempt}/${HKMA_API_RETRY_ATTEMPTS} request failed: ${
              networkError instanceof Error ? networkError.message : String(networkError)
            }`,
          );
          if (attempt < HKMA_API_RETRY_ATTEMPTS) {
            await new Promise((resolve) => setTimeout(resolve, 1500 * attempt));
          }
          continue;
        }
        try {
          initialEntries = parseHkmaEnforcementListingRecords(pageResponse.data);
          initialSize = getHkmaInitialListingSize(pageResponse.data, initialEntries);
          ({ csrfToken, cookie } = getHkmaListingRequestContext(
            pageResponse.data,
            pageResponse.headers["set-cookie"],
          ));
          contextReady = true;
          break;
        } catch (contextError) {
          lastContextError = contextError;
          console.warn(
            `   HKMA listing attempt ${attempt}/${HKMA_API_RETRY_ATTEMPTS} unusable: ${
              contextError instanceof Error ? contextError.message : String(contextError)
            }`,
          );
          if (attempt < HKMA_API_RETRY_ATTEMPTS) {
            await new Promise((resolve) => setTimeout(resolve, 1500 * attempt));
          }
        }
      }
      if (!contextReady) {
        throw lastContextError instanceof Error
          ? lastContextError
          : new Error("HKMA enforcement listing was unusable");
      }
      const archiveResponse = await axios.get<HkmaOfficialListingResponse>(
        HKMA_ENFORCEMENT_LISTING_API_URL,
        {
          params: {
            pagesize: HKMA_LIST_PAGE_SIZE,
            currentcount: initialSize,
            year: "",
            month: "",
            "categories[]": "enforcement",
          },
          timeout: 180000,
          headers: {
            "User-Agent":
              "Mozilla/5.0 (compatible; MEMA-Regulatory-Scraper/1.0; +https://regactions.com)",
            Accept: "application/json, text/plain, */*",
            "Accept-Language": "en-US,en;q=0.9",
            "X-CSRF-TOKEN": csrfToken,
            "X-Requested-With": "XMLHttpRequest",
            Referer: HKMA_ENFORCEMENT_PAGE_URL,
            Cookie: cookie,
          },
        },
      );
      const archiveEntries = parseHkmaOfficialListingPayload(archiveResponse.data);
      const allEntries = mergeHkmaOfficialListingEntries(
        initialEntries,
        archiveEntries,
        archiveResponse.data.datasize as number,
        initialSize,
      );
      return limit ? allEntries.slice(0, limit) : allEntries;
    } catch (error) {
      throw new Error(
        `HKMA API and official enforcement listing both failed: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
    }
  }

  return [...entries.values()];
}

export function shouldFetchNextHkmaPage(
  records: HkmaApiRecord[],
  requestedPageSize: number,
  seenPageSignatures: Set<string>,
) {
  if (records.length < requestedPageSize) {
    return false;
  }

  const signature = records.map((record) => `${record.date || ""}|${record.link || ""}`).join("\n");
  if (seenPageSignatures.has(signature)) {
    return false;
  }

  seenPageSignatures.add(signature);
  return true;
}

async function fetchHkmaApiPage(offset: number) {
  let lastError: unknown;

  for (let attempt = 1; attempt <= HKMA_API_RETRY_ATTEMPTS; attempt += 1) {
    try {
      const response = await axios.get<HkmaApiResponse>(HKMA_API_URL, {
        params: {
          lang: "en",
          offset,
          pagesize: HKMA_LIST_PAGE_SIZE,
          sortby: "date",
          sortorder: "desc",
        },
        timeout: 180000,
        headers: {
          "User-Agent":
            "Mozilla/5.0 (compatible; MEMA-Regulatory-Scraper/1.0; +https://regactions.com)",
          Accept: "application/json, text/plain, */*",
          "Accept-Language": "en-US,en;q=0.9",
        },
      });

      return response.data;
    } catch (error) {
      lastError = error;
      const status = axios.isAxiosError(error) ? error.response?.status : null;
      const retryable = isRetryableHkmaApiFailure(
        status,
        axios.isAxiosError(error) ? error.code : null,
      );

      if (!retryable || attempt === HKMA_API_RETRY_ATTEMPTS) {
        throw error;
      }

      const delayMs = status === 429 ? 3_000 * attempt : 1_500 * attempt;
      console.warn(
        `⚠️ HKMA API page offset ${offset} failed on attempt ${attempt}/${HKMA_API_RETRY_ATTEMPTS}; retrying in ${delayMs}ms`,
      );
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }

  throw lastError;
}

export function isRetryableHkmaApiFailure(
  status: number | null | undefined,
  code: string | null | undefined,
) {
  return (
    status === 429 ||
    (typeof status === "number" && status >= 500) ||
    ["ECONNABORTED", "ECONNRESET", "ETIMEDOUT", "EAI_AGAIN", "ENOTFOUND"].includes(
      code || "",
    )
  );
}

async function enrichHkmaEntry(entry: HkmaEntry): Promise<DbReadyRecord[]> {
  try {
    const html = (
      await axios.get<string>(entry.detailUrl, {
        responseType: "text",
        timeout: 180000, // Increased from 120s to 180s (3 minutes)
        headers: {
          'User-Agent': 'Mozilla/5.0 (compatible; MEMA-Regulatory-Scraper/1.0; +https://regactions.com)',
          'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
          'Accept-Language': 'en-US,en;q=0.9',
        },
      })
    ).data;
  const detail = parseHkmaDetailHtml(html);
  const textCorpus = normalizeWhitespace(
    [entry.title, detail.summary, detail.body].filter(Boolean).join(" "),
  );
  const actionFragments = extractHkmaActionFragments(detail.body);

  if (actionFragments?.length) {
    return actionFragments.map((fragment) =>
      buildHkmaRecord(
        entry,
        detail,
        textCorpus,
        fragment.firmIndividual,
        fragment.amount,
        fragment.summary || null,
        fragment.legacyAmountIdentity,
      ),
    );
  }

  const firmIndividual = extractHkmaFirm(entry.title, textCorpus);

  if (!firmIndividual) {
    return [];
  }

  return [buildHkmaRecord(entry, detail, textCorpus, firmIndividual)];
  } catch (error) {
    console.warn(`⚠️ Failed to enrich HKMA entry: ${entry.title} (${entry.detailUrl})`);
    if (axios.isAxiosError(error)) {
      console.warn(`   Error: ${error.code || 'UNKNOWN'} - ${error.message}`);
    } else {
      console.warn(`   Error:`, error);
    }
    return [];
  }
}

export async function loadHkmaLiveRecords() {
  const flags = getCliFlags();
  const entries = await loadHkmaEntries(flags.limit && flags.limit > 0 ? flags.limit : null);
  const recordGroups = await mapWithConcurrency(entries, 4, enrichHkmaEntry);
  return recordGroups.flatMap((group) => group);
}

export async function main() {
  await runScraper({
    name: "🇭🇰 HKMA Enforcement Actions Scraper",
    liveLoader: loadHkmaLiveRecords,
    testLoader: loadHkmaLiveRecords,
  });
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main().catch((error) => {
    console.error("❌ HKMA scraper failed:", error);
    process.exit(1);
  });
}
