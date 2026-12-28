/**
 * The OSC list shows today's unpaid balance, and the balance and order date are part of a row's
 * hash, so every payment used to store the same entry again. A record whose hash is new takes the
 * hash of the newest stored row for the same respondent and proceeding.
 */
import type postgres from "postgres";
import type { DbReadyRecord } from "./euFineHelpers.js";

export interface StoredOscRow { contentHash: string; firm: string; proceeding: string; updatedAt: string; dateIssued?: string }

/** What the scraper writes when a tribunal page would not load. It must never reach a reader. */
export const OSC_NO_DATE = "1900-01-01";

const key = (firm: string, proceeding: string) => `${firm.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "")}|${proceeding}`;

const recordKey = (record: DbReadyRecord) =>
  key(record.firmIndividual, String((JSON.parse(record.rawPayload) as { proceedingUrl?: string }).proceedingUrl ?? ""));

/**
 * When a tribunal page would not load, the entry keeps the date and row it already has.
 * An entry never seen with a date is left out until its page loads.
 */
export function dateOscRows(records: DbReadyRecord[], stored: StoredOscRow[]): { dated: number; dropped: number } {
  const known = new Map<string, StoredOscRow>();
  // Latest date first choice: some older rows hold the hearing notice's date, which is before the order's.
  const byDate = [...stored].sort((a, b) => (a.dateIssued ?? "").localeCompare(b.dateIssued ?? "") || a.updatedAt.localeCompare(b.updatedAt));
  for (const row of byDate) {
    if (row.dateIssued && row.dateIssued !== OSC_NO_DATE) known.set(key(row.firm, row.proceeding), row);
  }
  const result = { dated: 0, dropped: 0 };
  for (let index = records.length - 1; index >= 0; index -= 1) {
    const record = records[index]!;
    if (record.dateIssued !== OSC_NO_DATE) continue;
    const row = known.get(recordKey(record));
    if (!row) {
      records.splice(index, 1);
      result.dropped += 1;
      continue;
    }
    record.dateIssued = row.dateIssued!;
    record.yearIssued = Number(row.dateIssued!.slice(0, 4));
    record.monthIssued = Number(row.dateIssued!.slice(5, 7));
    record.contentHash = row.contentHash;
    result.dated += 1;
  }
  return result;
}

export function adoptOscRows(records: DbReadyRecord[], stored: StoredOscRow[]): number {
  const held = new Set(stored.map((row) => row.contentHash));
  const newest = new Map<string, string>();
  for (const row of [...stored].sort((a, b) => a.updatedAt.localeCompare(b.updatedAt))) newest.set(key(row.firm, row.proceeding), row.contentHash);
  let adopted = 0;
  const used = new Set(records.map((record) => record.contentHash));
  for (const record of records) {
    if (held.has(record.contentHash)) continue;
    const hash = newest.get(recordKey(record));
    if (!hash || used.has(hash)) continue;
    record.contentHash = hash;
    used.add(hash);
    adopted += 1;
  }
  return adopted;
}

export async function matchStoredOscRows(sql: postgres.Sql, records: DbReadyRecord[]): Promise<void> {
  const rows = await sql`
    SELECT content_hash, firm_individual, raw_payload->>'proceedingUrl' AS proceeding, COALESCE(updated_at, created_at)::text AS updated_at,
      date_issued::text AS date_issued
    FROM eu_fines e WHERE regulator = 'OSC'
      AND NOT EXISTS (SELECT 1 FROM regulatory_case_suppressions s WHERE s.source_row_id = e.id::text)`;
  const stored = rows.map((row) => ({
    contentHash: String(row.content_hash), firm: String(row.firm_individual), proceeding: String(row.proceeding ?? ""), updatedAt: String(row.updated_at ?? ""),
    dateIssued: String(row.date_issued ?? "").slice(0, 10),
  }));
  const { dated, dropped } = dateOscRows(records, stored);
  if (dated > 0) console.log(`📅 ${dated} OSC entries kept their stored date because the tribunal page did not load`);
  if (dropped > 0) console.log(`⚠️ ${dropped} OSC entries left out: no date is known yet`);
  const adopted = adoptOscRows(records, stored);
  if (adopted > 0) console.log(`🔗 ${adopted} OSC entries matched to the stored row for the same respondent and proceeding`);
}
