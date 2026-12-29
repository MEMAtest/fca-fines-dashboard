/**
 * Fill in what FINRA cases without a fine came to: the fine where its monthly reports state one, otherwise a ban,
 * a suspension, an open complaint, an appeal, or that FINRA has not published it. See lib/finraOutcomeSync.ts.
 *
 *   npx tsx scripts/corrections/recordFinraOutcomes.ts            # dry run
 *   npx tsx scripts/corrections/recordFinraOutcomes.ts --apply
 *
 * Then run retireFinraAssessments.ts, which switches off old "no amount" entries that would hide the new fines.
 */
import { fileURLToPath } from "node:url";
import postgres from "postgres";
import { assertExpectedDbTarget, resolveConnectionString } from "../lib/dbTarget.js";
import { storedFinraFineRows } from "../scraper/lib/finraMonthlyFines.js";
import { planFinraOutcomes, readFinraRows, writeFinraOutcomes } from "../scraper/lib/finraOutcomeSync.js";
import { refreshAllFinesSerialised } from "../scraper/lib/refreshViews.js";

async function main() {
  const apply = process.argv.includes("--apply");
  const url = resolveConnectionString();
  if (!url) throw new Error("A database connection string is required");
  if (apply) assertExpectedDbTarget("record-finra-outcomes");
  const sql = postgres(url, {
    max: 1,
    ssl: url.includes("sslmode=") ? { rejectUnauthorized: false } : undefined,
    connection: { default_transaction_read_only: !apply },
  });
  try {
    const rows = await readFinraRows(sql);
    const { changes, unread } = planFinraOutcomes(rows, storedFinraFineRows());
    const counts = new Map<string, number>();
    for (const change of changes) counts.set(change.how, (counts.get(change.how) ?? 0) + 1);
    console.table([...counts].sort((a, b) => b[1] - a[1]).map(([outcome, records]) => ({ outcome, records })));
    for (const { row, reason } of unread) console.log(`still to read: ${row.caseNumber} ${row.party} ${row.date} (${reason})`);
    console.log(`${changes.length} of ${rows.length} records change; ${changes.filter((change) => change.fine !== null).length} gain a fine; ${unread.length} still to read.`);
    if (!apply) return console.log("Dry run. Add --apply to write.");
    await writeFinraOutcomes(sql, changes);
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
