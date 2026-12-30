/**
 * The Federal Reserve's list stopped giving the sum of a civil money penalty in 2018. The sum is in the order attached
 * to the release, and sometimes in the release itself. Read from there, and left empty when the two do not agree on one.
 */
import * as cheerio from "cheerio";
import { fetchText, normalizeWhitespace } from "./euFineHelpers.js";
import { fetchPdfText } from "./politePdf.js";

const plain = (text: string) => normalizeWhitespace(text).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const COMMON = new Set(["bank", "the", "first", "national", "trust", "company", "state", "new", "york", "and", "group", "inc", "corporation", "community", "financial"]);

/** The words that tell this party from the others in the same release. */
function nameWords(party: string): string[] {
  const words = plain(party.split(",")[0]).match(/[a-z&]{3,}/g) ?? [];
  const own = words.filter((word) => !COMMON.has(word));
  return own.length ? own.slice(0, 3) : words;
}

const sum = (digits: string, scale?: string) => Number(digits.replace(/[,.]+$/, "").replace(/,/g, "")) * (/^m/i.test(scale ?? "") ? 1_000_000 : 1);
const SUM = String.raw`(?:US)?\$\s?([\d,]+(?:\.\d+)?)\s*(million)?`;

export function readFrbPenalty(party: string, release: string, orders: string[]): number | null {
  const words = nameWords(party);
  const names = (text: string) => words.every((word) => plain(text).includes(word));
  const found = new Set<number>();
  for (const order of orders) {
    const text = normalizeWhitespace(order);
    if (!names(text.slice(0, 2500))) continue;
    for (const match of text.matchAll(new RegExp(String.raw`civil money penalt(?:y|ies)\b[^$]{0,160}?\bof\s+${SUM}`, "gi"))) found.add(sum(match[1], match[2]));
  }
  if (found.size) return found.size === 1 ? [...found][0] : null;
  for (const sentence of normalizeWhitespace(release).split(/(?<=[a-z)\d])\.\s+(?=[A-Z])/)) {
    const match = sentence.match(new RegExp(String.raw`\b(?:fined|assessed)\b[^$]{0,120}?${SUM}`, "i"));
    if (match && names(sentence) && !/\bapproximately\s+(?:US)?\$/i.test(match[0])) found.add(sum(match[1], match[2]));
  }
  return found.size === 1 ? [...found][0] : null;
}

/** Reads the release a list entry links to, with the orders attached to it. */
export async function fetchFrbPenalty(party: string, url: string): Promise<number | null> {
  if (/\.pdf$/i.test(url)) return readFrbPenalty(party, "", [await fetchPdfText(url)]);
  const $ = cheerio.load(await fetchText(url));
  const article = $("#article");
  const links = [...new Set(article.find("a[href$='.pdf']").map((_, a) => new URL($(a).attr("href")!, url).href).get())].slice(0, 6);
  const orders: string[] = [];
  for (const link of links) orders.push(await fetchPdfText(link));
  return readFrbPenalty(party, article.text(), orders);
}
