/**
 * AUSTRAC moved its enforcement list to one page per type in December 2026, and one page per
 * court case. This reads a case page and finds the stored row for the same case, so a case that
 * was first stored when AUSTRAC applied to the court is updated, not stored twice, once decided.
 */
import * as cheerio from "cheerio";
import type postgres from "postgres";
import { normalizeWhitespace, parseMonthNameDate, type DbReadyRecord } from "./euFineHelpers.js";

export interface AustracCourtCase {
  firm: string;
  ordered: boolean;
  dateIssued: string;
  amount: number | null;
  summary: string;
}

interface Block {
  text: string;
  heading: string;
}

const LONG_DATE = /\b(\d{1,2}\s+[A-Z][a-z]+\s+\d{4})\b/g;
const PENALTY_ORDER =
  /\border(?:ed|\s+for)\s+(.{2,90}?)\s+to\s+pay\s+(.{0,30}?)A?\$\s*([\d,]+(?:\.\d+)?)\s*(billion|million|bn|m)?\b(.{0,30})/gi;
const COMPANY_WORDS = new Set([
  "pty", "ltd", "limited", "the", "and", "group", "corporation", "banking", "nsw", "qld",
  "of", "australia", "district", "community", "club",
]);

function lastDate(text: string): string | null {
  const found = [...text.matchAll(LONG_DATE)]
    .map((match) => parseMonthNameDate(match[1]!))
    .filter((value): value is string => Boolean(value));
  return found[found.length - 1] ?? null;
}

/** Castra and Princeton share a page but are two cases with two penalties. Crown's two casinos are one case. */
function partiesOf(heading: string, body: string): string[] {
  if (!/\bin separate proceedings\b/i.test(body)) return [heading];
  return heading.split(/\s+and\s+(?=[A-Z])/).map(normalizeWhitespace).filter(Boolean);
}

/** Names the page uses for the party: its own distinctive words, and the short form in brackets after it. */
function shortNames(firm: string, body: string): string[] {
  const words = (firm.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [])
    .filter((word) => word.length > 2 && !COMPANY_WORDS.has(word));
  const at = body.toLowerCase().indexOf(`${firm.toLowerCase()} (`);
  const bracket = at < 0 ? null : body.slice(at + firm.length).match(/^\s+\(([^)]{2,30})\)/)?.[1];
  return bracket ? [...words, bracket.toLowerCase()] : words;
}

function mentions(party: string, name: string): boolean {
  return ` ${party.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ")} `
    .includes(` ${name.replace(/[^\p{L}\p{N}]+/gu, " ")} `);
}

function orderFor(firm: string, blocks: Block[], body: string): { date: string; amount: number } | null {
  const names = shortNames(firm, body);
  for (const { text, heading } of blocks) {
    for (const match of text.matchAll(PENALTY_ORDER)) {
      if (!names.some((name) => mentions(match[1]!, name))) continue;
      if (!/penalt/i.test(`${match[2]}${match[5]}`)) continue;
      const unit = (match[4] ?? "").toLowerCase();
      const scale = unit.startsWith("b") ? 1e9 : unit.startsWith("m") ? 1e6 : 1;
      const amount = Math.round(Number.parseFloat(match[3]!.replace(/,/g, "")) * scale);
      const before = text.slice(0, match.index);
      const sentence = before.slice(before.lastIndexOf(". ") + 1);
      const date = /\btoday\b/i.test(sentence) ? lastDate(heading) : lastDate(before) ?? lastDate(heading);
      if (date && amount > 0) return { date, amount };
    }
  }
  return null;
}

const longDate = (iso: string) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

export function parseAustracCourtPage(html: string): AustracCourtCase[] {
  const $ = cheerio.load(html);
  const main = $("main").first();
  const heading = normalizeWhitespace(main.find("h1").first().text() || $("h1").first().text());
  const blocks: Block[] = [];
  let section = "";
  main.find("h2, h3, p").each((_, element) => {
    const text = normalizeWhitespace($(element).text());
    if (element.tagName.toLowerCase() !== "p") {
      if (/^Update\b/i.test(text)) section = text;
    } else if (text) {
      blocks.push({ text, heading: section });
    }
  });
  const body = blocks.map((block) => block.text).join(" ");
  const applied = blocks.find(({ text }) =>
    /\bapplied\b.*\bcivil penalty order/i.test(text) && /\b\d{4}\b/.test(text))?.text;
  if (!heading || !applied) return [];

  const fullDate = applied.match(/\b(\d{1,2}\s+[A-Z][a-z]+\s+\d{4})\b/)?.[1];
  const monthOnly = applied.match(/\b([A-Z][a-z]+\s+\d{4})\b/)?.[1];
  const started = fullDate ? parseMonthNameDate(fullDate) : monthOnly ? parseMonthNameDate(`1 ${monthOnly}`) : null;
  const opening = applied.replace(/\bwe applied\b/, "AUSTRAC applied").split(/(?<=\.)\s+(?=On \d)/)[0]!;

  return partiesOf(heading, body).flatMap((firm) => {
    const order = orderFor(firm, blocks, body);
    const dateIssued = order?.date ?? started;
    if (!dateIssued) return [];
    const result = order
      ? `On ${longDate(order.date)} the Federal Court of Australia ordered ${firm} to pay a penalty of A$${order.amount.toLocaleString("en-US")}. `
      : "";
    return [{ firm, ordered: Boolean(order), dateIssued, amount: order?.amount ?? null, summary: `${result}${opening}` }];
  });
}

export function austracCaseLinks(html: string, pageUrl: string): string[] {
  const $ = cheerio.load(html);
  const links = $("main a[href*='/court-proceedings/']")
    .map((_, link) => new URL($(link).attr("href")!, pageUrl).href.split(/[?#]/)[0])
    .get() as string[];
  return [...new Set(links)];
}

export interface StoredAustracRow {
  contentHash: string;
  firm: string;
  dateIssued: string;
  amount: number | null;
  summary: string;
  updatedAt: string;
}

export interface MovedAustracRow {
  contentHash: string;
  dateIssued: string;
}

const plain = (firm: string) => firm.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");

/** Court cases, undertakings, notices and directions are different actions against the same firm. */
function kindOf(summary: string): string {
  if (/enforceable undertaking/i.test(summary)) return "undertaking";
  if (/subject of an infringement notice/i.test(summary)) return "notice";
  if (/remedial direction/i.test(summary)) return "direction";
  return "court";
}

/** Gives each record the hash of the row already stored for it. Returns court cases whose date moved to the order. */
export function adoptAustracRows(records: DbReadyRecord[], stored: StoredAustracRow[]): MovedAustracRow[] {
  const moved: MovedAustracRow[] = [];
  const used = new Set<string>();
  // A row that already holds the penalty comes first, then the newest.
  const ordered = [...stored].sort((a, b) =>
    Number(b.amount !== null) - Number(a.amount !== null) || b.updatedAt.localeCompare(a.updatedAt));
  for (const record of records) {
    const kind = kindOf(record.summary);
    const name = plain(record.firmIndividual);
    const row = ordered.find((item) => {
      const held = plain(item.firm);
      return !used.has(item.contentHash) && kindOf(item.summary) === kind
        && (held.startsWith(name) || name.startsWith(held))
        && (kind === "court" || item.dateIssued.slice(0, 4) === record.dateIssued.slice(0, 4));
    });
    if (!row) continue;
    record.contentHash = row.contentHash;
    used.add(row.contentHash);
    if (kind === "court" && row.dateIssued !== record.dateIssued) {
      moved.push({ contentHash: row.contentHash, dateIssued: record.dateIssued });
    }
  }
  return moved;
}

export async function matchStoredAustracRows(sql: postgres.Sql, records: DbReadyRecord[]): Promise<MovedAustracRow[]> {
  const rows = await sql`
    SELECT content_hash, firm_individual, date_issued::date::text AS date_issued, amount::float AS amount,
      COALESCE(summary, '') AS summary, COALESCE(updated_at, created_at)::text AS updated_at
    FROM eu_fines e WHERE regulator = 'AUSTRAC'
      AND NOT EXISTS (SELECT 1 FROM regulatory_case_suppressions s WHERE s.source_row_id = e.id::text)`;
  return adoptAustracRows(records, rows.map((row) => ({
    contentHash: String(row.content_hash),
    firm: String(row.firm_individual),
    dateIssued: String(row.date_issued),
    amount: row.amount === null ? null : Number(row.amount),
    summary: String(row.summary),
    updatedAt: String(row.updated_at ?? ""),
  })));
}
