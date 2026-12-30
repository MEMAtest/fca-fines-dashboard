/**
 * Hides the stored twins of a record that a person has read. The public view already shows one of several identical
 * copies, but its test includes the amount and the newest copy wins: so once one copy has its fine or outcome, a twin
 * without it would show beside it or in its place. Nothing is deleted; the twin goes on regulatory_case_suppressions,
 * naming the record that stays.
 *
 *   npx tsx scripts/corrections/hideStoredCopies.ts            # dry run; run after the corrections and outcomes
 *   npx tsx scripts/corrections/hideStoredCopies.ts --apply
 */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import postgres from "postgres";
import { assertExpectedDbTarget, resolveConnectionString } from "../lib/dbTarget.js";
import { refreshAllFinesSerialised } from "../scraper/lib/refreshViews.js";
import { outcomeNotes } from "../scraper/lib/outcomeNotes.js";

export interface StoredCopy { id: string; regulator: string; party: string; date: string; page: string; hidden: boolean }
/** How a record was stored before its date or name was corrected; its twins still carry that. */
export interface Before { id: string; party?: string; date?: string }
interface Hidden { sourceRowId: string; replacementSourceRowId: string | null }

/** `read` holds the records a person has read; `hidden` those hidden by hand, with the record that stands in for each. */
export function planCopies(rows: StoredCopy[], read: Set<string>, hidden: Map<string, string | null>, before: Before[] = []) {
  const groups = new Map<string, StoredCopy[]>();
  const keyOf = (row: StoredCopy) => [row.regulator, row.party.trim().toLowerCase().replace(/\s+/g, " "), row.date, row.page].join("|");
  const add = (key: string, row: StoredCopy) => groups.set(key, [...(groups.get(key) ?? []), row]);
  const former = new Map<string, Before>();
  for (const item of before) former.set(item.id, { ...former.get(item.id), ...item });
  for (const row of rows) {
    if (!row.page) continue;
    add(keyOf(row), row);
    const old = former.get(row.id);
    const oldKey = old && keyOf({ ...row, party: old.party ?? row.party, date: old.date ?? row.date });
    if (oldKey && oldKey !== keyOf(row)) add(oldKey, row);
  }
  const plan: Array<{ id: string; regulator: string; keep: string | null }> = [];
  const planned = new Set<string>();
  for (const group of groups.values()) {
    const kept = group.filter((row) => read.has(row.id) && !row.hidden);
    const byHand = group.find((row) => hidden.has(row.id));
    if (!kept.length && !byHand) continue;
    const keep = kept[0]?.id ?? hidden.get(byHand!.id) ?? null;
    for (const row of group) {
      if (row.hidden || read.has(row.id) || row.id === keep || planned.has(row.id)) continue;
      planned.add(row.id);
      plan.push({ id: row.id, regulator: row.regulator, keep });
    }
  }
  return plan;
}

async function main() {
  const apply = process.argv.includes("--apply");
  const url = resolveConnectionString();
  if (!url) throw new Error("A database connection string is required");
  if (apply) assertExpectedDbTarget("hide-stored-copies");
  const file = JSON.parse(readFileSync(new URL("./data/verifiedAmountCorrections.json", import.meta.url), "utf8")) as {
    corrections: Array<{ id: string }>; suppressions: Hidden[];
    recordRepairs: Array<{ id: string; expectedDate: string }>; nameCorrections: Array<{ id: string; expectedName: string }>;
  };
  const read = new Set([...outcomeNotes, ...file.corrections, ...file.recordRepairs, ...file.nameCorrections].map(({ id }) => id));
  const before = [...file.recordRepairs.map(({ id, expectedDate }) => ({ id, date: expectedDate })), ...file.nameCorrections.map(({ id, expectedName }) => ({ id, party: expectedName }))];
  const hidden = new Map(file.suppressions.map((item) => [item.sourceRowId, item.replacementSourceRowId]));
  const sql = postgres(url, {
    max: 1,
    ssl: url.includes("sslmode=") ? { rejectUnauthorized: false } : undefined,
    connection: { default_transaction_read_only: !apply },
  });
  try {
    // FINRA's copies are settled by its own scripts.
    const rows = await sql<StoredCopy[]>`
      SELECT e.id::text AS id, upper(e.regulator) AS regulator, e.firm_individual AS party, e.date_issued::date::text AS date,
             -- CySEC's documents share one address and differ only in the query.
             normalise_regulatory_evidence_url(coalesce(nullif(e.final_notice_url, ''), nullif(e.source_url, ''), ''))
               || CASE WHEN e.final_notice_url ILIKE '%/GetFile.aspx?%' THEN lower(substring(e.final_notice_url FROM '[?].*$')) ELSE '' END AS page,
             EXISTS (SELECT 1 FROM regulatory_case_suppressions s WHERE s.source_row_id = e.id::text) AS hidden
        FROM eu_fines e WHERE upper(e.regulator) <> 'FINRA'`;
    const plan = planCopies([...rows], read, hidden, before);
    const counts = new Map<string, number>();
    for (const { regulator } of plan) counts.set(regulator, (counts.get(regulator) ?? 0) + 1);
    console.log(`${plan.length} copies to hide:`, Object.fromEntries([...counts].sort()));
    if (!apply) return console.log("Dry run. Add --apply to write.");
    const done = await sql`
      INSERT INTO regulatory_case_suppressions (source_row_id, regulator, reason, replacement_source_row_id)
      SELECT c.id, c.regulator, 'A second stored copy of the same record.', c.keep
        FROM unnest(${plan.map((c) => c.id)}::text[], ${plan.map((c) => c.regulator)}::text[], ${plan.map((c) => c.keep)}::text[]) AS c(id, regulator, keep)
      ON CONFLICT DO NOTHING`;
    await refreshAllFinesSerialised(sql);
    console.log(`Hid ${done.count} and refreshed the public view.`);
  } finally {
    await sql.end();
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });
}
