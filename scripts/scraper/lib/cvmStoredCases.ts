import type postgres from "postgres";
import type { DbReadyRecord } from "./euFineHelpers.js";
import { recordRunWarning } from "./runWarnings.js";
import { MAX_RETIRE_ABSOLUTE, retireStaleRows } from "./retireStaleRows.js";

export interface StoredCvmCase { id: string; contentHash: string; processId: string; firm: string; updatedAt: string }

/** The dataset drops accents, or adds "- EM LIQUIDAÇÃO EXTRAJUDICIAL", to a party it already listed. */
const partyKey = (firm: string) => firm.normalize("NFD").replace(/\p{M}+/gu, "").toLowerCase()
  .replace(/\s+-\s+em (?:liquidacao|recuperacao|falencia)\b.*$/, "").replace(/[^\p{L}\p{N}]+/gu, "");
const caseKey = (processId: unknown, firm: string) => `${String(processId ?? "").replace(/\D+/g, "")}::${partyKey(firm)}`;
const recordKey = (record: DbReadyRecord) => caseKey((JSON.parse(record.rawPayload) as { processId?: string } | null)?.processId, record.firmIndividual);
const hasCase = (key: string) => !key.startsWith("::");

/**
 * CVM publishes one line per person per case and changes its date each time the case moves.
 * The date is part of a row's hash, so every step used to be stored as another sanction.
 * A record whose hash is new takes the hash of the newest row held for that person and case.
 * That row keeps its date: most later steps are paperwork, and must not make an old sanction look new.
 */
export function adoptStoredCvmCases(records: DbReadyRecord[], stored: StoredCvmCase[]): number {
  const held = new Set(stored.map((row) => row.contentHash));
  const taken = new Set(records.map((record) => record.contentHash));
  const newest = new Map<string, StoredCvmCase>();
  for (const row of [...stored].sort((a, b) => a.updatedAt.localeCompare(b.updatedAt))) newest.set(caseKey(row.processId, row.firm), row);
  let adopted = 0;
  for (const record of records) {
    const key = recordKey(record);
    const row = newest.get(key);
    if (held.has(record.contentHash) || !hasCase(key) || !row || taken.has(row.contentHash)) continue;
    record.contentHash = row.contentHash;
    taken.add(row.contentHash);
    adopted += 1;
  }
  return adopted;
}

/** Rows left from earlier steps of a case that this run has just written, oldest first. A case the run did not return is never included. */
export function findSupersededCvmCases(records: DbReadyRecord[], stored: StoredCvmCase[]): string[] {
  const written = new Set(records.map((record) => record.contentHash));
  const cases = new Set(records.map(recordKey).filter(hasCase));
  return stored
    .filter((row) => !written.has(row.contentHash) && cases.has(caseKey(row.processId, row.firm)))
    .sort((a, b) => a.updatedAt.localeCompare(b.updatedAt))
    .map((row) => row.id);
}

/** Rows whose person and case CVM no longer publishes: withdrawn, overturned or renamed. For a person to review, never archived here. */
export function findUnpublishedCvmCases(records: DbReadyRecord[], stored: StoredCvmCase[]): StoredCvmCase[] {
  const cases = new Set(records.map(recordKey));
  return stored.filter((row) => !cases.has(caseKey(row.processId, row.firm)));
}

export async function readStoredCvmCases(sql: postgres.Sql): Promise<StoredCvmCase[]> {
  const rows = await sql`
    SELECT id::text AS id, content_hash, raw_payload->>'processId' AS process_id, firm_individual, COALESCE(updated_at, created_at)::text AS updated_at
    FROM eu_fines WHERE regulator = 'CVM'`;
  return rows.map((row) => ({
    id: String(row.id), contentHash: String(row.content_hash), processId: String(row.process_id ?? ""), firm: String(row.firm_individual), updatedAt: String(row.updated_at),
  }));
}

export async function matchStoredCvmCases(sql: postgres.Sql, records: DbReadyRecord[]): Promise<void> {
  const adopted = adoptStoredCvmCases(records, await readStoredCvmCases(sql));
  if (adopted > 0) console.log(`🔗 ${adopted} case${adopted === 1 ? "" : "s"} moved on: the stored row is updated`);
}

/** Moves leftovers to the archive table, a safe number at a time. The next run takes the rest. */
export async function retireSupersededCvmCases(sql: postgres.Sql, records: DbReadyRecord[]): Promise<void> {
  const stored = await readStoredCvmCases(sql);
  const unpublished = findUnpublishedCvmCases(records, stored);
  if (unpublished.length > 0) {
    recordRunWarning(`CVM: ${unpublished.length} stored row(s) are no longer published and need a review: ${unpublished.slice(0, 5).map((row) => `${row.firm} (${row.processId})`).join("; ")}`);
  }
  const superseded = findSupersededCvmCases(records, stored);
  if (superseded.length === 0) return;
  const result = await retireStaleRows({ sql: sql as never, table: "eu_fines", regulators: ["CVM"], label: "CVM", retireIds: superseded.slice(0, MAX_RETIRE_ABSOLUTE) });
  console.log(`🗄️  CVM: ${result.retired} of ${superseded.length} earlier steps of current cases archived`);
}
