/**
 * Hide the FINRA rows saved under FINRA's old document address.
 *
 * In 2026 FINRA moved its decisions from www.finra.org to data-portal.finra.org, and the register was stored again
 * under the new address. Every old row has a newer copy, but the site hides copies only while they are identical,
 * so about 1,100 decisions showed twice. This hides the old row through regulatory_case_suppressions. Nothing is
 * deleted. An old row with a fine its newer copy lacks is kept and listed, so run applyFinraFines.ts first.
 *
 *   npx tsx scripts/corrections/suppressFinraOldAddress.ts            # dry run
 *   npx tsx scripts/corrections/suppressFinraOldAddress.ts --apply
 */
import { fileURLToPath } from "node:url";
import postgres from "postgres";
import { assertExpectedDbTarget, resolveConnectionString } from "../lib/dbTarget.js";
import { refreshAllFinesSerialised } from "../scraper/lib/refreshViews.js";

export interface FinraRow {
  id: string;
  party: string;
  date: string;
  url: string;
  /** The fine the site shows for the row, or null. */
  shown: number | null;
}

export const isOldAddress = (url: string) => !/^https?:\/\/data-portal\.finra\.org\//i.test(url);
const fileOf = (url: string) => url.replace(/^.*\/fda_documents\//, "");
/** "2010022715608_FDA_AA3094.pdf", "E9A2004013601_FDA_JM993134.pdf". */
const caseOf = (url: string) => fileOf(url).match(/^[A-Z0-9]*\d{6}(?![A-Z0-9])/i)?.[0].toUpperCase() ?? null;
const nameOf = (name: string) => name.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");

/** Owners whose old row showed their firm's fine. Each decision, read 29 Dec 2026, fines only the firm. */
const FIRM_WAS_FINED = new Set([
  "2018-02-27|byronbbarkleyjamescsnow", "2023-03-28|johndlowrykimmmonchik",
  "2024-03-22|charlesfrederiklek", "2012-09-28|williammdratel",
]);

/** Old rows and the newer row that stands for each. `kept` lists those that would take a fine off the site. */
export function planOldAddress(rows: FinraRow[]) {
  const newer = new Map<string, FinraRow[]>();
  const add = (key: string, row: FinraRow) => newer.set(key, [...(newer.get(key) ?? []), row]);
  for (const row of rows) {
    if (isOldAddress(row.url)) continue;
    add(`${row.date}|${fileOf(row.url)}`, row);
    const number = caseOf(row.url);
    if (number) add(`${row.date}|${number}`, row);
  }
  const hide: Array<{ row: FinraRow; replacement: FinraRow }> = [];
  const kept: Array<{ row: FinraRow; replacement: FinraRow | null }> = [];
  for (const row of rows) {
    if (!isOldAddress(row.url)) continue;
    const found = newer.get(`${row.date}|${fileOf(row.url)}`) ?? newer.get(`${row.date}|${caseOf(row.url)}`) ?? [];
    // Old rows often named every party of a decision in one line, "A;B;C".
    const names = row.party.split(";").map(nameOf).filter((name) => name.length > 3);
    const replacement = found.find((item) => nameOf(item.party) === nameOf(row.party))
      ?? found.find((item) => names.includes(nameOf(item.party)))
      ?? (names.length > 1 || found.length === 1 ? found[0] : undefined);
    const firmsFine = FIRM_WAS_FINED.has(`${row.date}|${nameOf(row.party)}`);
    if (!replacement || (!firmsFine && row.shown !== null && !found.some((item) => item.shown !== null))) kept.push({ row, replacement: replacement ?? null });
    else hide.push({ row, replacement });
  }
  return { hide, kept };
}

async function main() {
  const apply = process.argv.includes("--apply");
  const url = resolveConnectionString();
  if (!url) throw new Error("A database connection string is required");
  if (apply) assertExpectedDbTarget("suppress-finra-old-address");
  const sql = postgres(url, {
    max: 1,
    ssl: url.includes("sslmode=") ? { rejectUnauthorized: false } : undefined,
    connection: { default_transaction_read_only: !apply },
  });
  try {
    const rows = (await sql`
      SELECT e.id::text AS id, e.firm_individual AS party, to_char(e.date_issued, 'YYYY-MM-DD') AS date,
             e.final_notice_url AS url, v.amount_original::float8 AS shown
        FROM eu_fines e LEFT JOIN all_regulatory_fines_canonical v ON v.id::text = e.id::text
       WHERE e.regulator = 'FINRA' AND e.final_notice_url IS NOT NULL
         AND NOT EXISTS (SELECT 1 FROM regulatory_case_suppressions s WHERE s.source_row_id = e.id::text)`) as unknown as FinraRow[];
    const { hide, kept } = planOldAddress(rows);
    for (const { row, replacement } of kept) console.log(`kept ${row.date} ${row.party.slice(0, 60)}: ${row.shown ?? "no fine"} (${replacement ? "newer copy has no fine" : "no newer copy"}) ${fileOf(row.url).slice(0, 60)}`);
    const changed = hide.filter(({ row, replacement }) => row.shown !== null && row.shown !== replacement.shown);
    for (const { row, replacement } of changed) console.log(`differs ${row.date} ${row.party.slice(0, 60)}: ${row.shown} -> ${replacement.shown} (${replacement.party})`);
    console.log(`${hide.length} old rows to hide, ${kept.length} kept, ${changed.length} with another figure on the newer copy.`);
    if (!apply) return console.log("Dry run. Add --apply to write.");
    // One statement, so either every row is hidden or none is.
    await sql`
      INSERT INTO regulatory_case_suppressions (source_row_id, regulator, reason, replacement_source_row_id)
      SELECT old_id, 'FINRA', 'The same decision stored under FINRA''s old document address; the row under the new address is shown.', new_id
        FROM unnest(${hide.map(({ row }) => row.id)}::text[], ${hide.map(({ replacement }) => replacement.id)}::text[]) AS pair(old_id, new_id)
      ON CONFLICT (source_row_id) DO NOTHING`;
    await refreshAllFinesSerialised(sql);
    console.log("Hidden, and the public view refreshed.");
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
