#!/usr/bin/env npx tsx
/**
 * Brings the stored OCC record into line with the OCC's own register (one-off, December 2026).
 *
 * Two April 2026 imports stored people as "First Last" and then as "Last, First", so most orders were
 * held twice; people were shown under their bank's name; and people at one bank with the same order
 * overwrote each other. This runs the corrected scraper's own matching over the whole record:
 * one row per order, named after the party, and the rest moved to eu_fines_retired_entity_names
 * (nothing is lost; the retired-row-restore workflow puts rows back).
 *
 * Dry run by default; --apply writes. The nightly scraper keeps the record in line from then on.
 */
import "dotenv/config";
import { fileURLToPath } from "node:url";
import { requireExpectedDbTarget } from "../lib/dbTarget.js";
import { createSqlClient, upsertEuFines } from "../scraper/lib/euFineHelpers.js";
import { refreshViewsStandalone } from "../scraper/lib/refreshViews.js";
import {
  fetchOccRegister, buildOccRecords, matchOccRows, occEntryKey, occLooseKey, readStoredOccRows,
  type OccExportRow, type StoredOccRow,
} from "../scraper/scrapeOcc.js";

/** Why a stored row goes. "withdrawn" rows are listed in full, because nothing on the register repeats them. */
export function explainUnused(unused: StoredOccRow[], register: OccExportRow[]) {
  const exact = new Set(register.map(occEntryKey));
  const loose = new Set(register.map(occLooseKey));
  const docket = new Set(register.filter((row) => row.DocketNumber.trim()).map((row) => `${row.StartDate}|${row.DocketNumber.trim()}`));
  return unused.map((row) => ({
    row,
    reason: exact.has(occEntryKey(row.payload)) ? "repeat" as const
      : loose.has(occLooseKey(row.payload)) || docket.has(`${row.payload.StartDate}|${row.payload.DocketNumber.trim()}`) ? "replaced" as const
        : "withdrawn" as const,
  }));
}

/** A few withdrawals are normal. More means the export or the matching is wrong. */
const MAX_WITHDRAWN = 10;

async function main() {
  const apply = process.argv.includes("--apply");
  requireExpectedDbTarget("OCC record reconciliation");
  const sql = createSqlClient();
  try {
    const register = await fetchOccRegister();
    const records = buildOccRecords(register);
    const stored = await readStoredOccRows(sql);
    const { matched, unused } = matchOccRows(records, stored);
    const going = explainUnused(unused, register);
    const count = (reason: string) => going.filter((item) => item.reason === reason).length;
    console.log(JSON.stringify({
      registerLines: register.length, orders: records.length, stored: stored.length, kept: matched, added: records.length - matched,
      moved: { repeat: count("repeat"), replaced: count("replaced"), withdrawn: count("withdrawn") },
    }));
    for (const { row, reason } of going) {
      if (reason !== "repeat") console.log(JSON.stringify({ reason, id: row.id, date: row.payload.StartDate, type: row.payload.TypeCode, party: row.payload.Individual || row.payload.Institution }));
    }
    if (count("withdrawn") > MAX_WITHDRAWN) throw new Error(`${count("withdrawn")} stored rows are not on the register; refusing to continue`);
    if (new Set(records.map((record) => record.contentHash)).size !== records.length) throw new Error("two orders share a row");
    if (!apply) return console.log("DRY RUN: nothing written");

    const written = await upsertEuFines(sql, records);
    console.log(JSON.stringify(written));
    if (written.errors > 0) throw new Error("some orders were not saved; no rows moved and the views were not refreshed");
    await sql.begin(async (tx) => {
      // The upsert keeps a stored category, and these rows were all filed under the bank.
      await tx.unsafe(
        `UPDATE eu_fines e SET firm_category = k.category FROM unnest($1::text[], $2::text[]) AS k(hash, category)
          WHERE e.content_hash = k.hash AND e.firm_category IS DISTINCT FROM k.category`,
        [records.map((record) => record.contentHash), records.map((record) => record.firmCategory ?? "")],
      );
      const ids = going.map((item) => item.row.id);
      const moved = await tx.unsafe(`INSERT INTO public.eu_fines_retired_entity_names SELECT e.*, now() FROM public.eu_fines e WHERE e.id::text = ANY($1)`, [ids]);
      const removed = await tx.unsafe(`DELETE FROM public.eu_fines WHERE id::text = ANY($1)`, [ids]);
      if (moved.count !== ids.length || removed.count !== ids.length) throw new Error(`moved ${moved.count}, removed ${removed.count}, expected ${ids.length}; rolled back`);
    });
    await refreshViewsStandalone(["all_regulatory_fines", "all_regulatory_fines_canonical"]);
    const [after] = await sql`
      SELECT count(*)::int AS shown, sum(amount_original)::float AS total FROM public.all_regulatory_fines_trusted WHERE regulator = 'OCC'`;
    console.log(JSON.stringify({ after, expected: records.length }));
    if (after!.shown !== records.length) process.exitCode = 1;
  } finally {
    await sql.end({ timeout: 5 });
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main().catch((error) => { console.error(error); process.exit(1); });
}
