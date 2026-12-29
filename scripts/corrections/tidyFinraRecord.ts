/**
 * Two repairs to the FINRA record:
 *   1. names: FINRA's register writes "MERRILL LYNCH; PIERCE; FENNER & SMITH"; the site showed the semicolons.
 *      raw_payload.respondent keeps FINRA's wording, so the change can be undone from it.
 *   2. about 85 decisions are in the register under two files, so they were counted twice. The second is hidden
 *      through regulatory_case_suppressions. Nothing is deleted.
 *
 *   npx tsx scripts/corrections/tidyFinraRecord.ts            # dry run
 *   npx tsx scripts/corrections/tidyFinraRecord.ts --apply
 */
import { fileURLToPath } from "node:url";
import postgres from "postgres";
import { assertExpectedDbTarget, resolveConnectionString } from "../lib/dbTarget.js";
import { normalizeParty, tidyFinraName } from "../scraper/lib/finraMonthlyFines.js";
import { refreshAllFinesSerialised } from "../scraper/lib/refreshViews.js";

export interface FinraFileRow {
  id: string;
  caseNumber: string;
  party: string;
  date: string;
  type: string;
  amount: number | null;
}

export function planTwoFiles(rows: FinraFileRow[]) {
  const groups = new Map<string, FinraFileRow[]>();
  for (const row of rows) {
    if (!row.caseNumber) continue;
    const key = [row.caseNumber, normalizeParty(row.party), row.date, row.type].join("|");
    groups.set(key, [...(groups.get(key) ?? []), row]);
  }
  const plan: Array<{ hide: string; keep: string }> = [];
  for (const group of groups.values()) {
    if (group.length < 2 || new Set(group.map((row) => row.amount).filter((amount) => amount !== null)).size > 1) continue;
    const [keep, ...rest] = [...group].sort((a, b) => Number(b.amount !== null) - Number(a.amount !== null) || a.id.localeCompare(b.id));
    for (const row of rest) plan.push({ hide: row.id, keep: keep.id });
  }
  return plan;
}

async function main() {
  const apply = process.argv.includes("--apply");
  const url = resolveConnectionString();
  if (!url) throw new Error("A database connection string is required");
  if (apply) assertExpectedDbTarget("tidy-finra-record");
  const sql = postgres(url, {
    max: 1,
    ssl: url.includes("sslmode=") ? { rejectUnauthorized: false } : undefined,
    connection: { default_transaction_read_only: !apply },
  });
  try {
    // Only names still exactly as FINRA wrote them, so a second run changes nothing.
    const raw = await sql<Array<{ id: string; name: string }>>`
      SELECT id::text AS id, firm_individual AS name FROM eu_fines
       WHERE regulator = 'FINRA' AND raw_payload->>'respondent' = firm_individual`;
    const names = raw.map((row) => ({ ...row, tidy: tidyFinraName(row.name) })).filter((row) => row.tidy !== row.name);
    const shown = await sql<FinraFileRow[]>`
      SELECT e.id::text AS id, coalesce(e.raw_payload->>'caseNumber', '') AS "caseNumber", e.firm_individual AS party,
             to_char(e.date_issued, 'YYYY-MM-DD') AS date, coalesce(e.breach_type, '') AS type, v.amount_original::float AS amount
        FROM eu_fines e JOIN all_regulatory_fines_canonical v ON v.id = e.id::text WHERE e.regulator = 'FINRA'`;
    const twice = planTwoFiles([...shown]);
    for (const [from, to] of new Map(names.map((row) => [row.name, row.tidy]))) console.log(`${from}  ->  ${to}`);
    console.log(`${names.length} names to tidy, ${twice.length} second files to hide.`);
    if (!apply) return console.log("Dry run. Add --apply to write.");
    await sql.begin(async (transaction) => {
      const tx = transaction as unknown as typeof sql;
      await tx`
        UPDATE eu_fines e SET firm_individual = pair.tidy
          FROM unnest(${names.map((row) => row.id)}::uuid[], ${names.map((row) => row.tidy)}::text[]) AS pair(id, tidy)
         WHERE e.id = pair.id`;
      // The sentence applyFinraFines.ts added to a summary used the same wording.
      const said = await tx`
        UPDATE eu_fines SET summary = replace(summary, (raw_payload->>'respondent') || ' was fined USD', firm_individual || ' was fined USD')
         WHERE regulator = 'FINRA' AND raw_payload->>'respondent' <> firm_individual
           AND strpos(summary, (raw_payload->>'respondent') || ' was fined USD') > 0`;
      console.log(`${said.count} summaries use the tidy name.`);
      await tx`
        INSERT INTO regulatory_case_suppressions (source_row_id, regulator, reason, replacement_source_row_id)
        SELECT hide, 'FINRA', 'The same decision, which FINRA''s register lists under two files.', keep
          FROM unnest(${twice.map((row) => row.hide)}::text[], ${twice.map((row) => row.keep)}::text[]) AS pair(hide, keep)
        ON CONFLICT (source_row_id) DO NOTHING`;
    });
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
