/**
 * Says on the site how a case with no fine ended, for regulators other than FINRA, from data/readOutcomes.json:
 * each entry was read from the regulator's own page or release. The words before the colon set the label shown
 * (describeFineAmount in src/utils/fineAmountLabel.ts). Safe to repeat.
 *
 *   npx tsx scripts/corrections/recordReadOutcomes.ts            # dry run
 *   npx tsx scripts/corrections/recordReadOutcomes.ts --apply
 */
import { fileURLToPath } from "node:url";
import postgres from "postgres";
import data from "./data/readOutcomes.json" with { type: "json" };
import { assertExpectedDbTarget, resolveConnectionString } from "../lib/dbTarget.js";
import { withoutOutcome } from "../scraper/lib/finraOutcomeSync.js";
import { refreshAllFinesSerialised } from "../scraper/lib/refreshViews.js";

export interface OutcomeNote { id: string; regulator: string; party: string; note: string }
export const outcomeNotes = data.notes as OutcomeNote[];

export function planNotes(notes: OutcomeNote[], rows: Array<{ id: string; summary: string }>) {
  const stored = new Map(rows.map((row) => [row.id, row.summary]));
  const missing = notes.filter(({ id }) => !stored.has(id));
  const changes = notes.filter(({ id }) => stored.has(id))
    .map(({ id, note }) => ({ id, was: stored.get(id)!, summary: `${withoutOutcome(stored.get(id)!)} ${note}`.trim() }))
    .filter(({ was, summary }) => was !== summary);
  return { changes, missing };
}

async function main() {
  const apply = process.argv.includes("--apply");
  const url = resolveConnectionString();
  if (!url) throw new Error("A database connection string is required");
  if (apply) assertExpectedDbTarget("record-read-outcomes");
  const sql = postgres(url, {
    max: 1,
    ssl: url.includes("sslmode=") ? { rejectUnauthorized: false } : undefined,
    connection: { default_transaction_read_only: !apply },
  });
  try {
    const rows = await sql<Array<{ id: string; summary: string }>>`
      SELECT id::text AS id, coalesce(summary, '') AS summary FROM eu_fines WHERE id = ANY(${outcomeNotes.map(({ id }) => id)}::uuid[])`;
    const { changes, missing } = planNotes(outcomeNotes, [...rows]);
    console.log(`${changes.length} of ${outcomeNotes.length} records change; ${missing.length} not found.`);
    for (const { id, party } of missing) console.log(`not found: ${id} ${party}`);
    if (!apply) return console.log("Dry run. Add --apply to write.");
    await sql`
      UPDATE eu_fines e SET summary = c.summary, updated_at = now()
        FROM unnest(${changes.map((c) => c.id)}::uuid[], ${changes.map((c) => c.was)}::text[], ${changes.map((c) => c.summary)}::text[]) AS c(id, was, summary)
       WHERE e.id = c.id AND coalesce(e.summary, '') = c.was`;
    await refreshAllFinesSerialised(sql);
    console.log("Written, and the public view refreshed.");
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
