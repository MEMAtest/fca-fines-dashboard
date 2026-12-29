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

/** UK records carry their own readable ids. */
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-/;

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
      SELECT id::text AS id, coalesce(summary, '') AS summary FROM eu_fines WHERE id = ANY(${outcomeNotes.filter(({ id }) => UUID.test(id)).map(({ id }) => id)}::uuid[])
      UNION ALL SELECT id, coalesce(summary, '') FROM uk_enforcement_actions WHERE id = ANY(${outcomeNotes.filter(({ id }) => !UUID.test(id)).map(({ id }) => id)}::text[])`;
    const { changes, missing } = planNotes(outcomeNotes, [...rows]);
    console.log(`${changes.length} of ${outcomeNotes.length} records change; ${missing.length} not found.`);
    for (const { id, party } of missing) console.log(`not found: ${id} ${party}`);
    if (!apply) return console.log("Dry run. Add --apply to write.");
    const eu = changes.filter(({ id }) => UUID.test(id));
    const uk = changes.filter(({ id }) => !UUID.test(id));
    await sql`
      UPDATE eu_fines e SET summary = c.summary, updated_at = now()
        FROM unnest(${eu.map((c) => c.id)}::uuid[], ${eu.map((c) => c.was)}::text[], ${eu.map((c) => c.summary)}::text[]) AS c(id, was, summary)
       WHERE e.id = c.id AND coalesce(e.summary, '') = c.was`;
    await sql`
      UPDATE uk_enforcement_actions u SET summary = c.summary, updated_at = now()
        FROM unnest(${uk.map((c) => c.id)}::text[], ${uk.map((c) => c.was)}::text[], ${uk.map((c) => c.summary)}::text[]) AS c(id, was, summary)
       WHERE u.id = c.id AND coalesce(u.summary, '') = c.was`;
    // The ICO's list left these without a type; the note or the sum says what they were.
    await sql`
      UPDATE uk_enforcement_actions SET updated_at = now(), breach_type = CASE WHEN amount_original > 0 THEN 'Data protection monetary penalty'
          WHEN summary ~ ' Outcome in [^:]+: reprimanded' THEN 'Data protection reprimand' ELSE 'Data protection enforcement action: enforcement notice' END
       WHERE regulator = 'ICO' AND breach_type = 'Data protection case, outcome not stated'
         AND (amount_original > 0 OR summary ~ ' Outcome in [^:]+: (reprimanded|an order)')`;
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
