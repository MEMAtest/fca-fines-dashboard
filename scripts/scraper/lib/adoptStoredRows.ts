import type postgres from "postgres";
import type { DbReadyRecord } from "./euFineHelpers.js";

export interface StoredRowKey { contentHash: string; firmIndividual: string; dateIssued: string; noticeUrl: string; updatedAt: string }

/** Finanstilsynet renamed this section in December 2026; the old addresses redirect. */
const RENAMED: Array<[RegExp, string]> = [[/\/tilsyn\/inspektionsredegoerelser-og-afgoerelser\//, "/tilsyn/inspektion-og-afgoerelser/"]];

export function noticeKey(url: string | null | undefined): string {
  const plain = RENAMED.reduce((value, [from, to]) => value.replace(from, to), (url ?? "").trim().toLowerCase());
  // Punctuation in an address changes when a site is moved ("bank-a/s-for" becomes "bank-as-for").
  return plain.replace(/[^\p{L}\p{N}]+/gu, "");
}

const nameKey = (name: string) => name.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");

/**
 * A row is found again by a hash of its name, amount, date and address. When a scraper
 * learns to read a name or amount better, or the regulator moves the page, that hash
 * changes and the same decision would be stored twice. So a record whose hash is not
 * stored takes the hash of the row already held for the same notice and date.
 * Notices that several incoming records share are left alone: they name several parties.
 */
export function adoptStoredRows(records: DbReadyRecord[], stored: StoredRowKey[]): number {
  const held = new Set(stored.map((row) => row.contentHash));
  const taken = new Set(records.map((record) => record.contentHash));
  const keyOf = (record: DbReadyRecord) => noticeKey(record.finalNoticeUrl || record.sourceUrl);
  const uses = new Map<string, number>();
  for (const record of records) uses.set(keyOf(record), (uses.get(keyOf(record)) ?? 0) + 1);
  const newestFirst = [...stored].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));

  let adopted = 0;
  for (const record of records) {
    const key = keyOf(record);
    if (held.has(record.contentHash) || !key || uses.get(key) !== 1) continue;
    const rows = newestFirst.filter((item) => noticeKey(item.noticeUrl) === key && item.dateIssued === record.dateIssued && !taken.has(item.contentHash));
    // Copies of one party are fine. Several parties on the notice: only the one this record names.
    const several = new Set(rows.map((item) => nameKey(item.firmIndividual))).size > 1;
    const row = several ? rows.find((item) => nameKey(item.firmIndividual) === nameKey(record.firmIndividual)) : rows[0];
    if (!row) continue;
    record.contentHash = row.contentHash;
    taken.add(row.contentHash);
    adopted += 1;
  }
  return adopted;
}

export async function adoptStoredEuFineRows(sql: postgres.Sql, regulator: string, records: DbReadyRecord[]) {
  const rows = await sql`
    SELECT content_hash, firm_individual, date_issued::text AS date_issued, COALESCE(NULLIF(final_notice_url, ''), source_url) AS url,
           COALESCE(updated_at, created_at)::text AS updated_at
    FROM eu_fines WHERE regulator = ${regulator}`;
  return adoptStoredRows(records, rows.map((row) => ({
    contentHash: String(row.content_hash), firmIndividual: String(row.firm_individual), dateIssued: String(row.date_issued), noticeUrl: String(row.url ?? ""), updatedAt: String(row.updated_at ?? ""),
  })));
}
