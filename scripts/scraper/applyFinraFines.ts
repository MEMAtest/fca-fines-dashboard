/**
 * Puts the fines from FINRA's monthly reports on the FINRA rows already stored.
 *
 *   npx tsx scripts/scraper/applyFinraFines.ts            (read only: says what would change)
 *   npx tsx scripts/scraper/applyFinraFines.ts --apply
 *
 * Rows with no amount are filled. A stored amount that differs is changed only
 * for the cases listed below, read against the report; others are listed.
 * --clear-complaints also removes amounts stored on complaints.
 * Rows with a verified correction or an amount review are left.
 */
import "dotenv/config";
import postgres from "postgres";
import { fileURLToPath } from "node:url";
import { assertExpectedDbTarget, resolveConnectionString } from "../lib/dbTarget.js";
import { convertToEur, convertToGbp } from "./lib/euFineHelpers.js";
import {
  assignFinraFines,
  buildFineIndex,
  storedFinraFineRows,
  withFineSentence,
  type FinraFine,
} from "./lib/finraMonthlyFines.js";
import { loadVerifiedCorrectionIds } from "./lib/protectVerifiedAmounts.js";
import { refreshAllFinesSerialised } from "./lib/refreshViews.js";

/** Stored figures read against the report and found wrong. */
export const REVIEWED_CORRECTIONS = new Set([
  // Stored were the losses, the restitution or a rule number in the notice, not the fine (read 29 Dec 2026).
  "2018058537302", "2023078986501", "2023080049001", "2020068655902", "2020065124801", "2022074296701", "2023079598001",
  "2022073724201", "2018056490332", "2023079913301", "2024082052701", "2024082245501", "2024081666401", "2023078794802",
  "2025085326301", "2024081095602", "2022074289902", "2023080111701", "2024082947801", "2019063696201", "2025085359201",
  "2018056490335", "2009017346704",
  // The whole fine was stored; these are FINRA's part of it, as for every other fine shared with exchanges.
  "2020066741301", "2020068424201", "2021073044801", "2019064531501",
  "2007007682501", // $10,000, stored as $10
  "2009018486401", // fined a total of $20,000, stored as one $5,000 part
  "2009018668801", // $1,425,000; the headline rounds it to $1.4 million
  "2019064499301", // the firm's fine is $475,000, stored as the individual's $10,000
]);

export interface StoredFinraRow {
  id: string;
  party: string;
  caseNumber: string;
  documentType: string;
  date: string;
  amount: number | null;
  summary: string;
  reviewed: boolean;
}

export function planFinraFines(rows: StoredFinraRow[], fines: Map<StoredFinraRow, FinraFine>, corrected: Set<string>) {
  const fill: Array<{ row: StoredFinraRow; fine: FinraFine }> = [];
  const differ: Array<{ row: StoredFinraRow; fine: FinraFine }> = [];
  for (const [row, fine] of fines) {
    const locked = row.reviewed || corrected.has(row.id);
    if (row.amount === null) {
      if (!locked) fill.push({ row, fine });
    } else if (Math.abs(row.amount - fine.fine) >= 1) {
      if (!locked && REVIEWED_CORRECTIONS.has(row.caseNumber)) fill.push({ row, fine });
      else differ.push({ row, fine });
    }
  }
  return { fill, differ };
}

async function main() {
  const apply = process.argv.includes("--apply");
  const clearComplaints = process.argv.includes("--clear-complaints");
  const url = resolveConnectionString();
  if (!url) throw new Error("A database connection string is required");
  if (apply) assertExpectedDbTarget("apply-finra-fines");
  const sql = postgres(url, {
    max: 1,
    ssl: url.includes("sslmode=") ? { rejectUnauthorized: false } : undefined,
    connection: { default_transaction_read_only: !apply },
  });
  try {
    const rows = await sql<StoredFinraRow[]>`
      SELECT e.id::text AS id, e.firm_individual AS party,
             coalesce(e.raw_payload->>'caseNumber', '') AS "caseNumber",
             coalesce(e.breach_type, '') AS "documentType",
             to_char(e.date_issued, 'YYYY-MM-DD') AS date,
             e.amount::float AS amount, coalesce(e.summary, '') AS summary,
             EXISTS (SELECT 1 FROM regulatory_case_amount_reviews r WHERE r.source_row_id = e.id::text) AS reviewed
        FROM eu_fines e WHERE e.regulator = 'FINRA'`;
    const fines = assignFinraFines([...rows], buildFineIndex(storedFinraFineRows()));
    const corrected = loadVerifiedCorrectionIds("eu_fines");
    const { fill, differ } = planFinraFines([...rows], fines, corrected);
    const complaints = clearComplaints
      ? rows.filter((row) => row.amount !== null && /^complaint/i.test(row.documentType) && !row.reviewed && !corrected.has(row.id))
      : [];

    const years = new Map<string, { rows: number; gain: number; differ: number; already: number }>();
    const year = (row: StoredFinraRow) => {
      const key = row.date.slice(0, 4);
      if (!years.has(key)) years.set(key, { rows: 0, gain: 0, differ: 0, already: 0 });
      return years.get(key)!;
    };
    for (const row of rows) {
      year(row).rows += 1;
      if (row.amount !== null) year(row).already += 1;
    }
    for (const { row } of fill) if (row.amount === null) year(row).gain += 1;
    for (const { row } of differ) year(row).differ += 1;
    console.table(Object.fromEntries([...years].sort()));
    for (const { row, fine } of differ) {
      console.log(`≠ ${row.date} ${row.caseNumber} ${row.party}: stored ${row.amount}, report ${fine.fine} (${fine.report})`);
    }
    const replaced = fill.filter(({ row }) => row.amount !== null).length;
    console.log(`${fill.length - replaced} rows would gain an amount, ${replaced} reviewed amounts would be corrected; ${differ.length} other stored amounts differ (left as they are).`);
    if (clearComplaints) console.log(`${complaints.length} complaint rows would have their amount removed.`);
    if (!apply) return console.log("Dry run. Add --apply to write.");

    await sql.begin(async (transaction) => {
      const tx = transaction as unknown as typeof sql;
      for (const { row, fine } of fill) {
        await tx`
          UPDATE eu_fines SET amount = ${fine.fine}, currency = 'USD',
                 amount_eur = ${convertToEur(fine.fine, "USD")}, amount_gbp = ${convertToGbp(fine.fine, "USD")},
                 summary = ${withFineSentence(row.summary, row.party, fine)}, updated_at = NOW()
           WHERE id = ${row.id}::uuid AND amount IS NOT DISTINCT FROM ${row.amount}`;
      }
      for (const row of complaints) {
        await tx`
          UPDATE eu_fines SET amount = NULL, amount_eur = NULL, amount_gbp = NULL, updated_at = NOW()
           WHERE id = ${row.id}::uuid`;
      }
    });
    await refreshAllFinesSerialised(sql);
    console.log(`Wrote ${fill.length + complaints.length} rows and refreshed the public view.`);
  } finally {
    await sql.end();
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  });
}
