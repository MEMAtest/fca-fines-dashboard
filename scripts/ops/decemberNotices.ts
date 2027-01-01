// One-off supplement. Never record a live scraper run for a static release.
// node --import tsx/esm scripts/ops/decemberNotices.ts [--apply]
import "dotenv/config";
import type { Sql } from "postgres";
import { decemberNotices } from "../scraper/data/decemberNotices.js";
import { createSqlClient, upsertEuFines } from "../scraper/lib/euFineHelpers.js";
import { refreshAllFinesSerialised } from "../scraper/lib/refreshViews.js";

const args = process.argv.slice(2);
if (args.length && args.join(" ") !== "--apply") throw Error("Use --apply or no arguments");
const sql = createSqlClient();
try {
  const records = decemberNotices();
  const inserted = await sql.begin(async transaction => {
    // postgres.js TransactionSql implements the tagged query interface used here.
    const tx = transaction as unknown as Sql;
    if (!args.length) await tx`SET TRANSACTION READ ONLY`;
    else {
      await tx`SET LOCAL lock_timeout='4s'`;
      await tx`LOCK TABLE eu_fines IN SHARE ROW EXCLUSIVE MODE`;
    }
    const rows = await tx`
      SELECT content_hash, regulator, firm_individual, date_issued::date::text AS issued,
             amount::float AS amount, currency
      FROM eu_fines WHERE regulator IN ('OJK','FMANZ')
        AND (date_issued >= '2026-12-01' AND date_issued < '2027-01-01'
             OR content_hash = ANY(${records.map(r => r.contentHash)}::text[]))`;
    const pending = records.filter(r => {
      const matches = rows.filter(row => row.content_hash === r.contentHash ||
        (row.regulator === r.regulator && String(row.firm_individual ?? "").toLowerCase().replace(/[^a-z0-9]/g, "")
          .includes(r.firmIndividual.toLowerCase().replace(/[^a-z0-9]/g, ""))));
      if (!matches.length) return true;
      const [row] = matches;
      if (matches.length !== 1 || row.content_hash !== r.contentHash || row.issued !== r.dateIssued ||
          row.amount !== r.amount || row.currency !== r.currency || row.firm_individual !== r.firmIndividual)
        throw Error("Existing record requires review for " + r.firmIndividual);
      return false;
    });
    console.log("New records", pending.map(r => [r.dateIssued, r.firmIndividual, r.currency, r.amount]));
    if (!args.length || !pending.length) return 0;
    const result = await upsertEuFines(tx, pending);
    if (result.updated || result.errors || result.inserted !== pending.length)
      throw Error("Unexpected write count, rolling back");
    return result.inserted;
  });
  console.log("Committed inserts", inserted);
  if (inserted) await refreshAllFinesSerialised(sql);
} finally {
  await sql.end();
}
