/**
 * Replace the CMA headline rows with the reviewed list in scripts/scraper/data/cmaCases.json.
 *
 * Every stored CMA row that is not on the list is hidden through regulatory_case_suppressions and nothing is
 * deleted. The new rows are saved and visible before the old ones are hidden, so the site is never without CMA
 * cases. If it stops half way, run it again.
 *
 *   npx tsx scripts/corrections/cmaCases.ts            # dry run
 *   npx tsx scripts/corrections/cmaCases.ts --apply
 */
import { fileURLToPath } from "node:url";
import postgres from "postgres";
import { assertExpectedDbTarget, resolveConnectionString } from "../lib/dbTarget.js";
import { cmaRecords } from "../scraper/lib/cmaCases.js";
import { refreshAllFinesSerialised } from "../scraper/lib/refreshViews.js";
import { buildUKEnforcementRecords, upsertUKEnforcementRecords } from "../scraper/scrapeUkEnforcement.js";

async function main() {
  const apply = process.argv.includes("--apply");
  const url = resolveConnectionString();
  if (!url) throw new Error("A database connection string is required");
  if (apply) assertExpectedDbTarget("cma-cases");
  const sql = postgres(url, {
    max: 1,
    ssl: url.includes("sslmode=") ? { rejectUnauthorized: false } : undefined,
    connection: { default_transaction_read_only: !apply },
  });
  try {
    const records = buildUKEnforcementRecords(cmaRecords());
    const keys = records.map((record) => record.sourceIdentityKey);
    const old = await sql<Array<{ id: string; firm: string; amount: number | null }>>`
      SELECT id::text AS id, firm_individual AS firm, amount_gbp::float8 AS amount FROM uk_enforcement_actions u
       WHERE regulator = 'CMA' AND NOT (source_identity_key = ANY(${keys}))
         AND NOT EXISTS (SELECT 1 FROM regulatory_case_suppressions s WHERE s.source_row_id = u.id::text)`;
    const total = (rows: ReadonlyArray<{ amount: number | null }>) => `£${rows.reduce((sum, row) => sum + (row.amount ?? 0), 0).toLocaleString("en-GB")}`;
    console.log(`${records.length} reviewed records (${total(records)}); ${old.length} old rows to hide (${total(old)}).`);
    if (!apply) return console.log("Dry run. Add --apply to write.");
    const saved = await sql.begin((transaction) => upsertUKEnforcementRecords(transaction as unknown as postgres.Sql, records, false));
    console.log(`Added ${saved.inserted}, updated ${saved.updated}. Refreshing the public view...`);
    // The site stops showing a row the moment it is hidden, but shows a new one only after a refresh.
    await refreshAllFinesSerialised(sql);
    if (old.length) {
      await sql`
        INSERT INTO regulatory_case_suppressions (source_row_id, regulator, reason)
        SELECT old_id, 'CMA', 'A CMA news headline stored as a case; the reviewed list has one row per company with its own fine.' FROM unnest(${old.map((row) => row.id)}::text[]) AS old_id
        ON CONFLICT (source_row_id) DO NOTHING`;
      await refreshAllFinesSerialised(sql);
    }
    console.log(`Hid ${old.length} old rows.`);
  } finally {
    await sql.end();
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main().catch((error) => {
    console.error(error);
    process.exit(1);
  });
}
