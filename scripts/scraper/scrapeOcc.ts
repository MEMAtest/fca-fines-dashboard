import "dotenv/config";
import { fileURLToPath } from "node:url";
import type postgres from "postgres";
import {
  buildEuFineRecord,
  fetchText,
  getCliFlags,
  normalizeWhitespace,
  type DbReadyRecord,
} from "./lib/euFineHelpers.js";
import { retireStaleRows } from "./lib/retireStaleRows.js";
import { runScraper } from "./lib/runScraper.js";
import { occShare, withNote, type Share } from "./lib/sharedAmounts.js";

const OCC_SEARCH_URL = "https://apps.occ.gov/EASearch";
const OCC_EXPORT_URL = `${OCC_SEARCH_URL}/Search/ExportToJSON?q=&cat=&srt=&pgsz=100`;
const OCC_TIMEOUT_MS = Number.parseInt(process.env.OCC_TIMEOUT_MS || "120000", 10);

export interface OccExportRow {
  Institution: string;
  CharterNumber: string;
  Company: string;
  Individual: string;
  Location: string;
  TypeCode: string;
  TypeDescription: string;
  Amount: string;
  StartDate: string;
  StartDocuments: string[];
  TerminationDate: string;
  TerminationDocuments: string[];
  DocketNumber: string;
  SubjectMatters: string[];
}

function parseUsSlashDate(input: string) {
  const match = normalizeWhitespace(input).match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (!match) {
    return null;
  }

  const month = Number.parseInt(match[1] || "0", 10);
  const day = Number.parseInt(match[2] || "0", 10);
  const year = Number.parseInt(match[3] || "0", 10);

  if (month < 1 || month > 12 || day < 1 || day > 31 || year < 1900) {
    return null;
  }

  return `${year.toString().padStart(4, "0")}-${month
    .toString()
    .padStart(2, "0")}-${day.toString().padStart(2, "0")}`;
}

/** The OCC export writes "0" for actions with no civil money penalty. That is
 * "no monetary amount", not a USD 0 fine. */
export function parseOccAmount(input: string) {
  const amount = Number.parseFloat(String(input || "").replace(/[$,\s]/g, ""));
  return Number.isFinite(amount) && amount > 0 ? amount : null;
}

const blank = (value: string | undefined) => {
  const text = normalizeWhitespace(value || "");
  return /^n\/a$/i.test(text) ? "" : text;
};

/** "Milligan, II, Gerald" and "Brown, Jr., Larry" become "Gerald Milligan II" and "Larry Brown Jr.". */
export function occPersonName(listed: string) {
  const parts = blank(listed).split(",").map((part) => part.trim()).filter(Boolean);
  if (parts.length < 2) return parts[0] ?? "";
  const given = parts[parts.length - 1]!;
  return [given, parts[0], ...parts.slice(1, -1)].join(" ");
}

/**
 * Who the order is against. The register gives the bank on every entry, but where it also names a
 * person or a company the order is against them, not the bank.
 */
export function occParty(row: OccExportRow): { name: string; category: string; bank: string } {
  const bank = blank(row.Institution);
  if (blank(row.Individual)) return { name: occPersonName(row.Individual), category: "Individual", bank };
  if (blank(row.Company)) return { name: blank(row.Company), category: "Financial Entity", bank };
  return { name: bank, category: "Bank", bank };
}

function buildOccSourceUrl(row: OccExportRow) {
  const query = encodeURIComponent(
    blank(row.Institution) || blank(row.Company) || blank(row.Individual) || normalizeWhitespace(row.DocketNumber) || "",
  );
  return query ? `${OCC_SEARCH_URL}?q=${query}&cat=&srt=&pgsz=100` : OCC_SEARCH_URL;
}

/**
 * The order itself. Every published document from 2002 on, every docket-numbered one and every
 * notice of charges opened when checked on 28 December 2026. Many earlier ones do not.
 */
const OCC_DOCUMENT = /^(?:\d{4}-\d{3}|20(?:0[2-9]|[1-9]\d)-\d{1,2}|AA-[A-Z]{2,3}-(?:\d{2}|\d{4})-\d{1,3}|N\d{2}-\d{3})$/;

export function buildOccFinalNoticeUrl(row: OccExportRow) {
  const code = normalizeWhitespace(row.StartDocuments?.[0] || "");
  return OCC_DOCUMENT.test(code) ? `https://occ.gov/static/enforcement-actions/ea${code}.pdf` : null;
}

export function parseOccExportJson(json: string) {
  const rows = JSON.parse(json) as OccExportRow[];
  return rows.filter((row) => {
    const { name } = occParty(row);
    const dateIssued = parseUsSlashDate(row.StartDate);
    return Boolean(name && dateIssued && normalizeWhitespace(row.TypeDescription));
  });
}

function categorizeOccRecord(row: OccExportRow) {
  const corpus = `${row.TypeDescription} ${row.SubjectMatters.join(" ")}`.toLowerCase();
  const categories: string[] = [];

  if (/bsa|aml|sar|ctr|due diligence/.test(corpus)) {
    categories.push("AML");
  }
  if (/consumer|fair lending|flood insurance|truth in lending/.test(corpus)) {
    categories.push("CONSUMER_PROTECTION");
  }
  if (/board|management|governance|strategic planning/.test(corpus)) {
    categories.push("GOVERNANCE");
  }
  if (/capital|liquidity|earnings|asset quality|camels/.test(corpus)) {
    categories.push("PRUDENTIAL");
  }
  if (/books and records|false statements|obstruction/.test(corpus)) {
    categories.push("DISCLOSURE");
  }

  return categories.length > 0 ? categories : ["SUPERVISORY_SANCTION"];
}

/** Most serious first: this one names an order that the register lists under several headings. */
const OCC_TYPE_ORDER = ["Prohibition", "Suspension", "1829", "CMP", "C&D", "SASO", "PCAD", "CD", "FA", "GLBA", "SEC", "Notice", "REST"];
const typeRank = (row: OccExportRow) => {
  const rank = OCC_TYPE_ORDER.indexOf(row.TypeCode);
  return rank === -1 ? OCC_TYPE_ORDER.length : rank;
};

function buildOccSummary(rows: OccExportRow[], amount: number | null, subjects: string[]) {
  const [main] = rows;
  const party = occParty(main!);
  const who = party.bank && party.bank !== party.name ? `${party.name} (${party.bank})` : party.name;
  const parts = [`${who} subject to OCC ${normalizeWhitespace(main!.TypeDescription)}`];
  const others = [...new Set(rows.map((row) => normalizeWhitespace(row.TypeDescription)))].slice(1);
  if (others.length) parts.push(`Also listed as: ${others.join("; ")}`);
  if (amount) parts.push(`Amount $${amount.toLocaleString("en-US")}`);
  if (subjects.length) parts.push(`Subject matters: ${subjects.join("; ")}`);
  const dockets = [...new Set(rows.map((row) => normalizeWhitespace(row.DocketNumber)).filter(Boolean))];
  if (dockets.length) parts.push(`Docket ${dockets.join(", ")}`);
  return parts.join(". ");
}

const nameWords = (value: string) =>
  value.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().match(/[a-z0-9]+/g) ?? [];

/** One line of the register. The order of a person's names does not matter: an old import turned them round. */
export function occEntryKey(row: OccExportRow) {
  return [
    row.StartDate, row.TypeCode, nameWords(blank(row.Institution)).join(" "), nameWords(blank(row.Company)).join(" "),
    nameWords(blank(row.Individual)).sort().join(" "), parseOccAmount(row.Amount) ?? 0,
    normalizeWhitespace(row.DocketNumber).toLowerCase(), (row.StartDocuments ?? []).join("+").toLowerCase(),
  ].join("|");
}

/** The parts of a line that stay the same when the OCC adds a docket, a document or an initial. */
export function occLooseKey(row: OccExportRow) {
  const person = nameWords(blank(row.Individual)).filter((word) => word.length > 1).sort().join(" ");
  return [row.StartDate, row.TypeCode, nameWords(blank(row.Institution)).join(" "), nameWords(blank(row.Company)).join(" "), person].join("|");
}

export type OccPayload = OccExportRow & { AlsoListed?: OccExportRow[] };

/**
 * One record per order and party. The register repeats an order for each heading (a prohibition that
 * also requires restitution) and each bank charter; those lines become one record.
 */
export function buildOccRecords(rows: OccExportRow[]): DbReadyRecord[] {
  const orders = new Map<string, Array<{ row: OccExportRow; share: Share }>>();
  for (const row of rows) {
    // Restitution is not a fine, and one order naming several banks is counted once.
    const share = occShare({
      typeCode: row.TypeCode, docket: row.DocketNumber, amount: parseOccAmount(row.Amount),
      institution: blank(row.Institution) || occParty(row).name,
    });
    const key = [occParty(row).name.toLowerCase(), row.StartDate, buildOccFinalNoticeUrl(row) ?? "", share.amount ?? ""].join("|");
    orders.set(key, [...(orders.get(key) ?? []), { row, share }]);
  }

  return [...orders.values()].map((entries) => {
    entries.sort((a, b) => typeRank(a.row) - typeRank(b.row) || occEntryKey(a.row).localeCompare(occEntryKey(b.row)));
    const lines = entries.map((entry) => entry.row);
    const [main, ...others] = lines;
    const { amount } = entries[0]!.share;
    const party = occParty(main!);
    const subjects = [...new Set(lines.flatMap((row) => row.SubjectMatters ?? []))];
    const summary = [...new Set(entries.map((entry) => entry.share.note))]
      .reduce<string>((text, note) => withNote(text, note), buildOccSummary(lines, amount, subjects));
    const payload: OccPayload = { ...main!, SubjectMatters: subjects, ...(others.length ? { AlsoListed: others } : {}) };

    return buildEuFineRecord({
      regulator: "OCC",
      regulatorFullName: "Office of the Comptroller of the Currency",
      countryCode: "US",
      countryName: "United States",
      firmIndividual: party.name,
      firmCategory: party.category,
      amount,
      currency: "USD",
      dateIssued: parseUsSlashDate(main!.StartDate) || "1900-01-01",
      breachType: normalizeWhitespace(main!.TypeDescription) || "OCC enforcement action",
      breachCategories: [...new Set(lines.flatMap(categorizeOccRecord))].filter((item, _, all) => item !== "SUPERVISORY_SANCTION" || all.length === 1),
      summary,
      finalNoticeUrl: buildOccFinalNoticeUrl(main!),
      sourceUrl: buildOccSourceUrl(main!),
      // Two people at one bank with the same order and amount are two records.
      dedupeKey: occEntryKey(main!),
      rawPayload: payload,
    });
  });
}

export interface StoredOccRow { id: string; contentHash: string; payload: OccPayload; updatedAt: string; /** Hidden on the site as a second line about one case. */ hidden?: boolean }

/**
 * Points each record at the row already stored for it, so an order keeps its row when the OCC adds a
 * docket number or this file words it differently. Returns the stored rows that no record uses.
 */
export function matchOccRows(records: DbReadyRecord[], stored: StoredOccRow[]): { matched: number; unused: StoredOccRow[] } {
  const shown = stored.filter((row) => !row.hidden);
  const newest = [...shown].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt) || a.id.localeCompare(b.id));
  const free = new Set(newest.map((row) => row.contentHash));
  const index = (keyOf: (row: OccExportRow) => string, rows: StoredOccRow[]) => {
    const map = new Map<string, StoredOccRow[]>();
    for (const row of rows) map.set(keyOf(row.payload), [...(map.get(keyOf(row.payload)) ?? []), row]);
    return map;
  };
  const waiting = new Set(records);
  let matched = 0;
  const take = (record: DbReadyRecord, row: StoredOccRow | undefined) => {
    if (!row) return;
    record.contentHash = row.contentHash;
    free.delete(row.contentHash);
    waiting.delete(record);
    matched += 1;
  };

  const exact = index(occEntryKey, newest);
  const payloads = new Map(records.map((record) => [record, JSON.parse(record.rawPayload) as OccPayload]));
  const find = (line: OccExportRow) => exact.get(occEntryKey(line))?.find((row) => free.has(row.contentHash));
  for (const record of records) take(record, find(payloads.get(record)!));
  for (const record of [...waiting]) {
    for (const line of payloads.get(record)!.AlsoListed ?? []) if (waiting.has(record)) take(record, find(line));
  }

  // The OCC changed the line since: accept only when one record and one spare row fit each other.
  const looseRows = index(occLooseKey, newest.filter((row) => free.has(row.contentHash)));
  const looseRecords = new Map<string, DbReadyRecord[]>();
  for (const record of waiting) {
    const key = occLooseKey(payloads.get(record)!);
    looseRecords.set(key, [...(looseRecords.get(key) ?? []), record]);
  }
  for (const [key, group] of looseRecords) {
    const rows = looseRows.get(key) ?? [];
    if (group.length === 1 && rows.length === 1) take(group[0]!, rows[0]);
  }
  // A line whose row is hidden stays on that row. Stored afresh, it would come back beside the case it repeats.
  const hidden = index(occEntryKey, stored.filter((row) => row.hidden));
  const used = new Set<string>();
  for (const record of [...waiting]) {
    const row = hidden.get(occEntryKey(payloads.get(record)!))?.find((item) => !used.has(item.contentHash));
    if (row) used.add(row.contentHash);
    take(record, row);
  }
  return { matched, unused: newest.filter((row) => free.has(row.contentHash)) };
}

export async function readStoredOccRows(sql: postgres.Sql): Promise<StoredOccRow[]> {
  const rows = await sql`
    SELECT id::text AS id, content_hash, raw_payload, COALESCE(updated_at, created_at)::text AS updated_at,
           EXISTS (SELECT 1 FROM regulatory_case_suppressions s WHERE s.source_row_id = e.id::text) AS hidden
    FROM eu_fines e WHERE regulator = 'OCC' AND raw_payload ? 'TypeCode'`;
  return rows.map((row) => ({
    id: String(row.id), contentHash: String(row.content_hash), payload: row.raw_payload as OccPayload, updatedAt: String(row.updated_at ?? ""), hidden: row.hidden === true,
  }));
}

async function matchStored(sql: postgres.Sql, records: DbReadyRecord[]) {
  const { matched, unused } = matchOccRows(records, await readStoredOccRows(sql));
  console.log(`🔗 ${matched} OCC orders matched to the row already stored; ${unused.length} stored rows are not on the register`);
}

export async function fetchOccRegister(): Promise<OccExportRow[]> {
  const json = await fetchText(OCC_EXPORT_URL, {
    timeout: OCC_TIMEOUT_MS,
    headers: {
      Accept: "application/json,text/plain,*/*",
    },
  });

  const rows = parseOccExportJson(json);
  console.log(`📊 OCC extracted ${rows.length} enforcement actions`);
  return rows;
}

export async function loadOccLiveRecords() {
  return buildOccRecords(await fetchOccRegister());
}

export async function main() {
  await runScraper({
    name: "🇺🇸 OCC Enforcement Actions Scraper",
    region: "North America",
    liveLoader: loadOccLiveRecords,
    testLoader: loadOccLiveRecords,
    matchStored,
    // The export is the whole register, so a row it no longer carries has been withdrawn or replaced.
    afterUpsert: async (sql, records) => {
      if (getCliFlags().limit) return;
      await retireStaleRows({
        sql, table: "eu_fines", regulators: ["OCC"], label: "OCC", keepKeys: new Set(records.map((record) => record.contentHash)),
      });
    },
  });
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main().catch((error) => {
    console.error("❌ OCC scraper failed:", error);
    process.exit(1);
  });
}
