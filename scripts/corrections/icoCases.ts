/**
 * Bring the stored ICO cases into line with lib/icoCases.ts: one row per party and case, saying what the ICO did.
 *
 * Works only from what is already stored. A second page about the same case is hidden through
 * regulatory_case_suppressions; nothing is deleted. Rows the rules cannot place are listed, not guessed.
 *
 *   npx tsx scripts/corrections/icoCases.ts            # dry run
 *   npx tsx scripts/corrections/icoCases.ts --apply
 */
import { fileURLToPath } from "node:url";
import postgres from "postgres";
import { assertExpectedDbTarget, resolveConnectionString } from "../lib/dbTarget.js";
import { ICO_ACTIONS, icoAction, icoCategories, icoFine, icoParty, pairIcoPages, type IcoPage } from "../scraper/lib/icoCases.js";
import { refreshAllFinesSerialised } from "../scraper/lib/refreshViews.js";

export interface StoredIco { id: string; party: string; date: string; url: string; text: string; amount: number | null; type: string; categories: string[] }

export function planIco(rows: StoredIco[]) {
  const pages = rows.map((row): IcoPage & { row: StoredIco } => ({ ...row, action: icoAction(row.url, row.text), row }));
  const cases = pairIcoPages(pages);
  const change = cases.flatMap(({ keep }) => {
    const next = { party: icoParty(keep.party), amount: icoFine(keep.action, keep.text), type: ICO_ACTIONS[keep.action], categories: icoCategories(keep.action, keep.row.categories) };
    const { row } = keep;
    const same = next.party === row.party && next.amount === row.amount && next.type === row.type && next.categories.join() === row.categories.join();
    return same ? [] : [{ row, next, action: keep.action }];
  });
  return { cases, change, hide: cases.flatMap(({ keep, hide }) => hide.map((page) => ({ id: page.row.id, keep: keep.row.id, party: page.party }))) };
}

async function main() {
  const apply = process.argv.includes("--apply");
  const url = resolveConnectionString();
  if (!url) throw new Error("A database connection string is required");
  if (apply) assertExpectedDbTarget("ico-cases");
  const sql = postgres(url, {
    max: 1,
    ssl: url.includes("sslmode=") ? { rejectUnauthorized: false } : undefined,
    connection: { default_transaction_read_only: !apply },
  });
  try {
    const rows = (await sql`
      SELECT id::text AS id, firm_individual AS party, to_char(date_issued, 'YYYY-MM-DD') AS date, notice_url AS url, summary AS text,
             amount_original::float8 AS amount, breach_type AS type, breach_categories AS categories
        FROM uk_enforcement_actions u
       WHERE regulator = 'ICO' AND NOT EXISTS (SELECT 1 FROM regulatory_case_suppressions s WHERE s.source_row_id = u.id::text)`) as unknown as StoredIco[];
    const { cases, change, hide } = planIco([...rows]);
    for (const { keep, hide: others } of cases) {
      console.log([keep.action.padEnd(11), keep.date, icoParty(keep.party), icoFine(keep.action, keep.text) ?? "-", keep.row.amount ?? "-", others.length ? `+${others.length} hidden` : "", keep.text.slice(0, 90)].join(" | "));
    }
    console.log(`${rows.length} rows: ${cases.length} cases, ${change.length} to correct, ${hide.length} to hide.`);
    if (!apply) return console.log("Dry run. Add --apply to write.");
    // This script only ever takes a wrong amount away. A new one belongs to the collector.
    const added = change.filter(({ row, next }) => next.amount !== null && next.amount !== row.amount);
    if (added.length) throw new Error(`Would set a new amount for ${added.map(({ row }) => row.party).join(", ")}`);
    await sql.begin(async (transaction) => {
      const tx = transaction as unknown as postgres.Sql;
      for (const { row, next } of change) {
        await tx`UPDATE uk_enforcement_actions SET firm_individual = ${next.party}, breach_type = ${next.type}, breach_categories = ${tx.json(next.categories)} WHERE id::text = ${row.id}`;
        if (next.amount === null && row.amount !== null) await tx`UPDATE uk_enforcement_actions SET amount_original = NULL, amount_gbp = NULL, amount_eur = NULL WHERE id::text = ${row.id}`;
      }
      for (const item of hide) {
        await tx`
          INSERT INTO regulatory_case_suppressions (source_row_id, regulator, reason, replacement_source_row_id)
          VALUES (${item.id}, 'ICO', 'A second page about the same ICO case; the row for the fine, or the main action, is shown.', ${item.keep})
          ON CONFLICT (source_row_id) DO NOTHING`;
      }
    });
    await refreshAllFinesSerialised(sql);
    console.log("Written, and the public view refreshed.");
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
