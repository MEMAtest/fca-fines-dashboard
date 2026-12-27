/**
 * The OSC list shows today's unpaid balance, and the balance and order date are part of a row's
 * hash, so every payment used to store the same entry again. A record whose hash is new takes the
 * hash of the newest stored row for the same respondent and proceeding.
 */
import type postgres from "postgres";
import type { DbReadyRecord } from "./euFineHelpers.js";

export interface StoredOscRow { contentHash: string; firm: string; proceeding: string; updatedAt: string }

const key = (firm: string, proceeding: string) => `${firm.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "")}|${proceeding}`;

export function adoptOscRows(records: DbReadyRecord[], stored: StoredOscRow[]): number {
  const keyOf = (record: DbReadyRecord) => key(record.firmIndividual, String((JSON.parse(record.rawPayload) as { proceedingUrl?: string }).proceedingUrl ?? ""));
  const held = new Set(stored.map((row) => row.contentHash));
  const newest = new Map<string, string>();
  for (const row of [...stored].sort((a, b) => a.updatedAt.localeCompare(b.updatedAt))) newest.set(key(row.firm, row.proceeding), row.contentHash);
  let adopted = 0;
  const used = new Set(records.map((record) => record.contentHash));
  for (const record of records) {
    if (held.has(record.contentHash)) continue;
    const hash = newest.get(keyOf(record));
    if (!hash || used.has(hash)) continue;
    record.contentHash = hash;
    used.add(hash);
    adopted += 1;
  }
  return adopted;
}

export async function matchStoredOscRows(sql: postgres.Sql, records: DbReadyRecord[]): Promise<void> {
  const rows = await sql`
    SELECT content_hash, firm_individual, raw_payload->>'proceedingUrl' AS proceeding, COALESCE(updated_at, created_at)::text AS updated_at
    FROM eu_fines e WHERE regulator = 'OSC'
      AND NOT EXISTS (SELECT 1 FROM regulatory_case_suppressions s WHERE s.source_row_id = e.id::text)`;
  const adopted = adoptOscRows(records, rows.map((row) => ({
    contentHash: String(row.content_hash), firm: String(row.firm_individual), proceeding: String(row.proceeding ?? ""), updatedAt: String(row.updated_at ?? ""),
  })));
  if (adopted > 0) console.log(`🔗 ${adopted} OSC entries matched to the stored row for the same respondent and proceeding`);
}
