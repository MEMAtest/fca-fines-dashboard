/**
 * SPK (Sermaye Piyasası Kurulu — Turkey Capital Markets Board) Scraper
 *
 * Source: the JSON list used by the SPK public administrative sanctions register.
 * The older ws.spk.gov.tr service timed out. IDs are reassigned on republication.
 * Difficulty: 2/10 (Low) — clean JSON API, every record carries an amount.
 * Language: Turkish. Original Turkish fields (title/description/violated rule) are
 *   preserved verbatim in the summary and raw payload; an English breach category is
 *   derived heuristically from the Turkish rule text without discarding the source.
 *
 * Run: npx tsx scripts/scraper/scrapeSpk.ts --dry-run
 */

import { TURKISH_LAUNDERING } from "./lib/accusingLabels.js";
import "dotenv/config";
import { fileURLToPath } from "node:url";
import {
  buildEuFineRecord,
  fetchText,
  getCliFlags,
  normalizeWhitespace,
  type DbReadyRecord,
} from "./lib/euFineHelpers.js";
import { runScraper } from "./lib/runScraper.js";

const SPK_ALL_FINES_URL =
  "https://idariyaptirimlar.spk.gov.tr/api/IdariParaCezasi";
const SPK_SOURCE_URL = "https://idariyaptirimlar.spk.gov.tr/IdariParaCezalari";

/** Raw record shape returned by the SPK open-data endpoint. */
export interface SpkFineRecord {
  id: number;
  mkkSicilNo: string | null;
  /** Unvan = entity / person title (firm name). */
  unvan: string | null;
  /** Kurul Karar Tarihi = board decision date (ISO datetime). */
  kurulKararTarihi: string | null;
  /** Kurul Karar No = board decision number. */
  kurulKararNo: string | null;
  /** Açıklama = description of the breach (Turkish). */
  aciklama: string | null;
  yasa: string | null;
  /** Tebliğ = the communiqué / regulation breached (Turkish). */
  teblig: string | null;
  madde: string | null;
  /** Tutar = penalty amount in Turkish lira (TRY). */
  tutar: number | null;
  davaBilgisi: string | null;
  yargilamaAsamasi: string | null;
  kurulKarari: string | null;
  /** İhlal = the violated rule (Turkish). */
  ihlal: string | null;
}

export function parseSpkDate(input: string | null): string | null {
  if (!input) {
    return null;
  }

  const match = normalizeWhitespace(input).match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) {
    return null;
  }

  return `${match[1]}-${match[2]}-${match[3]}`;
}

/**
 * Derive an English breach category from the Turkish violated-rule / description
 * text. The Turkish source text is always preserved; this only classifies it.
 */
export function categorizeSpkRecord(record: SpkFineRecord): string[] {
  const corpus = [record.ihlal, record.teblig, record.aciklama, record.yasa]
    .filter(Boolean)
    .join(" ")
    .toLocaleLowerCase("tr-TR");
  const categories: string[] = [];

  // izahname/ihraç = prospectus/issuance disclosure; özel durum = material disclosure.
  if (/izahname|ihra[çc]|özel durum|kamuyu ayd[ıi]nlatma|finansal rapor|bildirim/.test(corpus)) {
    categories.push("DISCLOSURE");
  }
  // piyasa dolandırıcılığı / manipülasyon = market manipulation; içeriden = insider.
  if (/manip[üu]lasyon|piyasa doland[ıi]r[ıi]c[ıi]l[ıi][ğg][ıi]|i[çc]eriden [öo][ğg]renen|bilgi suistimali/.test(corpus)) {
    categories.push("MARKET_ABUSE");
  }
  // aklama = money laundering.
  if (TURKISH_LAUNDERING.test(corpus) || /terör[üu]n finansman[ıi]|mas[ae]k/.test(corpus)) {
    categories.push("AML");
  }
  // yetkisiz / izinsiz = unauthorised activity; portföy = portfolio management conduct.
  if (/yetkisiz|izinsiz|portf[öo]y|yat[ıi]r[ıi]m dan[ıi][şs]manl[ıi][ğg][ıi]|faaliyet/.test(corpus)) {
    categories.push("CONDUCT");
  }

  return categories.length > 0 ? [...new Set(categories)] : ["SUPERVISORY_SANCTION"];
}

function buildSpkBreachType(record: SpkFineRecord): string {
  const rule = normalizeWhitespace(record.ihlal || record.teblig || "");
  return rule || "İdari para cezası (administrative monetary penalty)";
}

function buildSpkSummary(record: SpkFineRecord): string {
  const description = normalizeWhitespace(record.aciklama || "");
  const rule = normalizeWhitespace(record.ihlal || record.teblig || "");
  const parts = [description];
  if (rule && !description.includes(rule)) {
    parts.push(`İhlal: ${rule}`);
  }
  const combined = parts.filter(Boolean).join(" — ");
  return combined.slice(0, 500) || `SPK idari para cezası: ${record.unvan ?? "bilinmiyor"}.`;
}

export function buildSpkRecord(record: SpkFineRecord): DbReadyRecord | null {
  const firm = normalizeWhitespace(record.unvan || "");
  const dateIssued = parseSpkDate(record.kurulKararTarihi);

  if (!firm || !dateIssued) {
    return null;
  }

  const amount =
    typeof record.tutar === "number" && Number.isFinite(record.tutar) && record.tutar > 0
      ? record.tutar
      : null;

  if (!amount || !record.kurulKararNo?.trim()) throw new Error("SPK penalty lacks an amount or decision number");
  return buildEuFineRecord({
    regulator: "SPK",
    regulatorFullName: "Sermaye Piyasası Kurulu",
    countryCode: "TR",
    countryName: "Turkey",
    firmIndividual: firm,
    firmCategory: record.mkkSicilNo ? "Registered Entity" : null,
    amount,
    currency: "TRY",
    dateIssued,
    breachType: buildSpkBreachType(record),
    breachCategories: categorizeSpkRecord(record),
    summary: buildSpkSummary(record),
    finalNoticeUrl: null,
    sourceUrl: SPK_SOURCE_URL,
    // A party can receive two equal penalties under one decision for different acts.
    dedupeKey: spkOffence(record),
    rawPayload: record,
  });
}

export function buildSpkRecords(records: SpkFineRecord[]): DbReadyRecord[] {
  const built = records.map(buildSpkRecord);
  const kept = built.filter((record): record is DbReadyRecord => record !== null);
  const dropped = built.length - kept.length;
  if (dropped > 0) {
    // Rows with no entity name or unparseable date cannot be published; log for auditability.
    console.warn(`SPK: dropped ${dropped}/${built.length} records (missing entity name or date)`);
  }
  return kept.sort((left, right) => right.dateIssued.localeCompare(left.dateIssued));
}

type Decision = Pick<SpkFineRecord, "kurulKararNo" | "kurulKararTarihi" | "ihlal" | "aciklama" | "tutar">;

function spkOffence(row: Decision) {
  return JSON.stringify([row.kurulKararNo, row.ihlal, row.aciklama].map(value =>
    (value ?? "").trim().replace(/\s+/g, " ")));
}

/**
 * IDs move between people and SPK sometimes re-masks names. Compare the set of
 * amounts and offences within a dated decision, independent of spelling and order.
 * Never reinsert a historical decision or rewrite a reviewed name. A revision to
 * an existing decision needs reconciliation before any new batch can be promoted.
 */
export function newSpkDecisions(records: DbReadyRecord[], history: Decision[]) {
  const group = (row: Decision) => JSON.stringify([parseSpkDate(row.kurulKararTarihi), row.kurulKararNo?.trim()]);
  const signature = (row: Decision) => JSON.stringify([spkOffence(row), row.tutar]);
  const stored = new Map<string, Set<string>>();
  for (const row of history) {
    const key = group(row);
    const values = stored.get(key) ?? new Set<string>();
    values.add(signature(row));
    stored.set(key, values);
  }
  const additions = new Map<string, DbReadyRecord>();
  for (const record of records) {
    const row = JSON.parse(record.rawPayload) as SpkFineRecord;
    const prior = stored.get(group(row));
    if (prior) {
      if (!prior.has(signature(row))) throw new Error(`SPK decision ${row.kurulKararNo} changed. Review before importing.`);
      continue;
    }
    if (additions.has(record.contentHash)) throw new Error(`SPK duplicate in new decision ${row.kurulKararNo}`);
    additions.set(record.contentHash, record);
  }
  return [...additions.values()];
}

export async function loadSpkLiveRecords(): Promise<DbReadyRecord[]> {
  const flags = getCliFlags();
  const json = await fetchText(SPK_ALL_FINES_URL, {
    timeout: 90000,
    headers: { Accept: "application/json" },
  });

  let parsed: unknown;
  try {
    parsed = JSON.parse(json);
  } catch (error) {
    throw new Error(
      `SPK response was not valid JSON: ${error instanceof Error ? error.message : String(error)}`,
    );
  }

  if (!Array.isArray(parsed)) {
    throw new Error("SPK response was not a JSON array of penalties.");
  }

  const records = buildSpkRecords(parsed as SpkFineRecord[]);
  // Four repeated historic entries in the register describe identical sanctions.
  // Only exact matches, including party and conduct, can be collapsed.
  const distinct = [...new Map(records.map(r => [r.contentHash, r])).values()];
  return flags.limit && flags.limit > 0 ? distinct.slice(0, flags.limit) : distinct;
}

export async function main() {
  await runScraper({
    name: "🇹🇷 SPK Administrative Monetary Penalties Scraper",
    region: "Europe",
    regulatorCode: "SPK",
    liveLoader: loadSpkLiveRecords,
    testLoader: loadSpkLiveRecords,
    qualityContract: { minimumPreparedRecords: 2000 },
    async matchStored(sql, records) {
      const rows = await sql<Decision[]>`
        SELECT DISTINCT raw_payload->>'kurulKararTarihi' AS "kurulKararTarihi",
          raw_payload->>'kurulKararNo' AS "kurulKararNo", raw_payload->>'ihlal' AS ihlal,
          raw_payload->>'aciklama' AS aciklama, (raw_payload->>'tutar')::float8 AS tutar
        FROM eu_fines WHERE regulator = 'SPK'`;
      const fresh = newSpkDecisions(records, rows);
      // The legacy register already contains over 2,000 named penalties. A
      // changed numbering scheme or missing history must not replay the archive.
      if (records.length - fresh.length < 2000) throw new Error("SPK history overlap is too low for promotion");
      console.log(`SPK: ${fresh.length} new penalties among ${records.length} checked`);
      records.splice(0, records.length, ...fresh);
    },
  });
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main().catch((error) => {
    console.error("❌ SPK scraper failed:", error);
    process.exit(1);
  });
}
