/**
 * Replace the stored headline rows of a UK regulator with its reviewed list in scripts/scraper/data.
 *
 * Stored rows that are not on the list are hidden through regulatory_case_suppressions and nothing is deleted.
 * The new rows are saved and visible before the old ones are hidden. If it stops half way, run it again.
 *
 *   npx tsx scripts/corrections/reviewedUkCases.ts            # dry run
 *   npx tsx scripts/corrections/reviewedUkCases.ts --apply
 */
import { fileURLToPath } from "node:url";
import postgres from "postgres";
import { assertExpectedDbTarget, resolveConnectionString } from "../lib/dbTarget.js";
import { refreshAllFinesSerialised } from "../scraper/lib/refreshViews.js";
import { psrRecords, tprRecords } from "../scraper/lib/reviewedUkCases.js";
import { sraRecords } from "../scraper/lib/sraFines.js";
import { buildUKEnforcementRecords, upsertUKEnforcementRecords } from "../scraper/scrapeUkEnforcement.js";

const LISTS = { PSR: psrRecords, TPR: tprRecords, SRA: sraRecords };
/** Only these had headline rows. The nightly run also saves SRA fines that are not on its list, so its rows are never hidden here. */
const HAD_HEADLINES = ["PSR", "TPR"];
const total = (rows: ReadonlyArray<{ amount: number | null }>) => `£${rows.reduce((sum, row) => sum + (row.amount ?? 0), 0).toLocaleString("en-GB")}`;

async function main() {
  const apply = process.argv.includes("--apply");
  const url = resolveConnectionString();
  if (!url) throw new Error("A database connection string is required");
  if (apply) assertExpectedDbTarget("reviewed-uk-cases");
  const sql = postgres(url, {
    max: 1,
    ssl: url.includes("sslmode=") ? { rejectUnauthorized: false } : undefined,
    connection: { default_transaction_read_only: !apply },
  });
  try {
    const records = buildUKEnforcementRecords(Object.values(LISTS).flatMap((list) => list()));
    const old = await sql<Array<{ id: string; regulator: string; firm: string; amount: number | null }>>`
      SELECT id::text AS id, regulator, firm_individual AS firm, amount_gbp::float8 AS amount FROM uk_enforcement_actions u
       WHERE regulator = ANY(${HAD_HEADLINES}) AND NOT (source_identity_key = ANY(${records.map((record) => record.sourceIdentityKey)}))
         AND NOT EXISTS (SELECT 1 FROM regulatory_case_suppressions s WHERE s.source_row_id = u.id::text)`;
    for (const code of Object.keys(LISTS)) {
      const mine = records.filter((record) => record.regulator === code);
      const gone = old.filter((row) => row.regulator === code);
      console.log(`${code}: ${mine.length} reviewed records (${total(mine)}); ${gone.length} old rows to hide (${total(gone)}): ${gone.map((row) => row.firm).join("; ")}`);
    }
    if (!apply) return console.log("Dry run. Add --apply to write.");
    const saved = await sql.begin((transaction) => upsertUKEnforcementRecords(transaction as unknown as postgres.Sql, records, false));
    console.log(`Added ${saved.inserted}, updated ${saved.updated}. Refreshing the public view...`);
    // The site stops showing a row the moment it is hidden, but shows a new one only after a refresh.
    await refreshAllFinesSerialised(sql);
    if (old.length) {
      await sql`
        INSERT INTO regulatory_case_suppressions (source_row_id, regulator, reason)
        SELECT old_id, code, 'A headline stored as a case; the reviewed list has one row per company with its own fine.' FROM unnest(${old.map((row) => row.id)}::text[], ${old.map((row) => row.regulator)}::text[]) AS gone(old_id, code)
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
