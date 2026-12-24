/**
 * FCA enforcement sources that the FCA publishes for automated readers.
 *
 * The job used to page through fca.org.uk/…/search-results. The FCA's robots.txt
 * disallows addresses with a query string, and since 9 December 2026 that page
 * answers automated visits with a bot check. Neither is ours to get around, so:
 *   - press releases come from the news RSS feed;
 *   - final notices come from the sitemap (explicitly allowed in robots.txt),
 *     and each name and date is read from the notice itself.
 */
import * as cheerio from "cheerio";
import { extractText, getDocumentProxy } from "unpdf";
import { fetchBinary, fetchText, normalizeWhitespace, parseMonthNameDate } from "./euFineHelpers.js";
import { politeMap } from "./politePdf.js";

export const FCA_NEWS_RSS_URL = "https://www.fca.org.uk/news/rss.xml";
export const FCA_SITEMAP_URL = "https://www.fca.org.uk/sitemap-main.xml";
const NOTICE_PATH = "https://www.fca.org.uk/publication/final-notices/";
const HEADERS = { "User-Agent": "RegActions/1.0 (+https://regactions.com)", Accept: "*/*" };

export interface FcaFeedResult {
  title: string;
  type: string;
  dateIssued: string;
  description: string;
  url: string;
}

/** "Friday, December 18, 2026 - 14:05" or an RFC 822 date, as an ISO date. */
export function parseFcaFeedDate(text: string): string | null {
  const long = text.match(/([A-Z][a-z]+)\s+(\d{1,2}),\s*(\d{4})/);
  if (long) return parseMonthNameDate(`${long[2]} ${long[1]} ${long[3]}`);
  const short = new Date(text);
  return Number.isNaN(short.getTime()) ? null : short.toISOString().slice(0, 10);
}

export function parseFcaNewsRss(xml: string): FcaFeedResult[] {
  const $ = cheerio.load(xml, { xmlMode: true });
  return $("item").toArray().flatMap((element) => {
    const item = $(element);
    const title = normalizeWhitespace(item.children("title").text());
    const url = normalizeWhitespace(item.children("link").text());
    const dateIssued = parseFcaFeedDate(item.children("pubDate").text());
    if (!title || !dateIssued || !url.startsWith("https://www.fca.org.uk/")) return [];
    return [{
      title,
      type: normalizeWhitespace(item.children("category").first().text()),
      dateIssued,
      description: normalizeWhitespace(cheerio.load(item.children("description").text()).text()).slice(0, 600),
      url,
    }];
  });
}

export function parseSitemapIndex(xml: string): string[] {
  const $ = cheerio.load(xml, { xmlMode: true });
  return $("sitemap > loc").toArray().map((element) => $(element).text().trim())
    .filter((url) => url.startsWith(FCA_SITEMAP_URL));
}

/** Final notices added or replaced on or after the cutoff. The date here is the upload date, not the notice date. */
export function parseNoticeSitemap(xml: string, cutoffIso: string): string[] {
  const $ = cheerio.load(xml, { xmlMode: true });
  return $("url").toArray().flatMap((element) => {
    const url = $(element).children("loc").text().trim();
    const uploaded = $(element).children("lastmod").text().trim().slice(0, 10);
    return url.startsWith(NOTICE_PATH) && url.endsWith(".pdf") && uploaded >= cutoffIso ? [url] : [];
  });
}

export interface FcaNoticeDetails { name: string; dateIssued: string; action: string }

/** Reads who a notice is addressed to, its date and what it does. Null when any of them is unclear. */
export function parseFinalNoticeText(raw: string): FcaNoticeDetails | null {
  const text = normalizeWhitespace(raw).slice(0, 6_000);
  if (!/FINAL NOTICE/i.test(text.slice(0, 600))) return null;
  const addressee = text.match(/\bTo:\s*(.+?)\s+(?:Address:|Addresses:|Of:|FRN:|IRN:|Firm Reference|Individual Reference|Individual Ref|Reference Number|IN:|Date of Birth:|Dated?:)/i)?.[1];
  // Some notices are laid out in columns, so the labels come first and the values after.
  const columns = text.match(/\bTo:\s*FRN:\s*Dated?:\s*(.{2,200}?)\s+\d{5,7}\s+(\d{1,2}\s+[A-Z][a-z]+\s+\d{4})/);
  const dateText = columns?.[2] ?? text.match(/\bDated?:\s*(\d{1,2}(?:st|nd|rd|th)?\s+[A-Z][a-z]+\s+\d{4})/)?.[1];
  const dateIssued = dateText ? parseMonthNameDate(dateText.replace(/(\d)(?:st|nd|rd|th)/, "$1")) : null;
  // The stored name is the person or firm, not its trading names.
  const name = (columns?.[1] ?? addressee)?.replace(/\s*\(?\b(?:t\/a|trading as|formerly)\b.*$/i, "").replace(/[\s,;]+$/, "").trim();
  if (!name || name.length > 140 || !dateIssued) return null;
  const action = text.match(/\b(?:For the reasons (?:given|set out)[^,]{0,80},\s*)(the (?:Authority|FCA) (?:hereby|has)[^.]{10,400}(?:\.(?=\d)[^.]{0,200})*\.)/i)?.[1] ?? "";
  return { name, dateIssued, action: normalizeWhitespace(action).replace(/^the /, "The ") };
}

async function readPdf(url: string): Promise<string> {
  const buffer = await fetchBinary(url, { headers: HEADERS, timeout: 60_000, maxContentLength: 60 * 1024 * 1024 });
  if (buffer.subarray(0, 4).toString("latin1") !== "%PDF") throw new Error(`Not a PDF response from ${url}`);
  const { text } = await extractText(await getDocumentProxy(new Uint8Array(buffer), { verbosity: 0 }), { mergePages: true });
  return text;
}

export async function fetchFcaPressReleases(cutoffIso: string): Promise<FcaFeedResult[]> {
  const items = parseFcaNewsRss(await fetchText(FCA_NEWS_RSS_URL, { headers: HEADERS }));
  if (items.length === 0) throw new Error("FCA news feed returned no items");
  return items.filter((item) => item.dateIssued >= cutoffIso);
}

/** Notices the last read could not make sense of. Kept on the run record so they are not lost quietly. */
export const unreadFcaNotices: string[] = [];

export async function fetchFcaFinalNotices(cutoffIso: string): Promise<FcaFeedResult[]> {
  const pages = parseSitemapIndex(await fetchText(FCA_SITEMAP_URL, { headers: HEADERS }));
  if (pages.length === 0) throw new Error("FCA sitemap listed no pages");
  const xml = await Promise.all(pages.map((page) => fetchText(page, { headers: HEADERS, timeout: 90_000 })));
  if (!xml.some((page) => page.includes(NOTICE_PATH))) throw new Error("FCA sitemap no longer lists final notices");
  const urls = [...new Set(xml.flatMap((page) => parseNoticeSitemap(page, cutoffIso)))];

  unreadFcaNotices.length = 0;
  const notices = await politeMap(urls, async (url) => {
    try {
      const details = parseFinalNoticeText(await readPdf(url));
      if (!details) {
        unreadFcaNotices.push(url);
        console.warn(`FCA final notice skipped, name or date not clear: ${url}`);
        return null;
      }
      // An old notice that was uploaded again keeps its own date, so it is not news.
      if (details.dateIssued < cutoffIso) return null;
      return {
        title: `Final Notice ${details.dateIssued.slice(0, 4)}: ${details.name}`,
        type: "Final notices",
        dateIssued: details.dateIssued,
        description: details.action,
        url,
      } satisfies FcaFeedResult;
    } catch (error) {
      unreadFcaNotices.push(url);
      console.warn(`FCA final notice could not be read: ${url} (${error instanceof Error ? error.message : String(error)})`);
      return null;
    }
  });
  const unread = unreadFcaNotices.length;
  // A few odd documents are normal. Losing most of them means the reader is broken.
  if (urls.length >= 2 && unread > urls.length / 2) {
    throw new Error(`FCA final notices: ${unread} of ${urls.length} could not be read`);
  }
  console.log(`[FCA enforcement] ${urls.length} final notices uploaded since ${cutoffIso}; ${unread} could not be read`);
  return notices.filter((notice): notice is FcaFeedResult => notice !== null);
}
