/**
 * Switch off the July 2026 amount assessments that FINRA's monthly reports have overtaken.
 *
 * regulatory_amount_overrides wins over the amount stored on a row. In July a script read the short extract kept for
 * each FINRA notice and wrote "no amount" for 20,000 of them (and a wrong small sum for a few), so the fines loaded
 * from the monthly reports did not show. An assessment is switched off only when every amount stored for its notice
 * is the one FINRA's report gives; the rest stay, because some hide a repayment that was stored as a fine.
 *
 * Nothing is deleted: the entry moves to the regulator name FINRA-SUPERSEDED, which no record has. To undo:
 *   UPDATE regulatory_amount_overrides SET regulator = 'FINRA' WHERE regulator = 'FINRA-SUPERSEDED'
 *
 *   npx tsx scripts/corrections/retireFinraAssessments.ts            # dry run
 *   npx tsx scripts/corrections/retireFinraAssessments.ts --apply
 */
import { fileURLToPath } from "node:url";
import postgres from "postgres";
import { assertExpectedDbTarget, resolveConnectionString } from "../lib/dbTarget.js";
import { assignFinraFines, buildFineIndex, storedFinraFineRows } from "../scraper/lib/finraMonthlyFines.js";
import { withoutOutcome } from "../scraper/lib/finraOutcomeSync.js";
import { refreshAllFinesSerialised } from "../scraper/lib/refreshViews.js";

export const SUPERSEDED = "FINRA-SUPERSEDED";

/** Read against the report: these parties were ordered to repay customers and were not fined. */
const NOT_FINED = [{ caseNumber: "2022074289902", party: /^Independence Capital/i }];

export interface AssessedRow {
  id: string;
  evidence: string;
  party: string;
  stored: number | null;
  /** What the assessment shows instead. */
  assessed: number | null;
  /** The fine FINRA's report gives for this row, or null. */
  reported: number | null;
  /** Read by hand and found not to be fined at all. */
  notFined?: boolean;
  /** Its summary now says how the case ended without a fine of its own, so an old sum must not show beside it. */
  settled?: boolean;
}

/** The sum a record's own summary says FINRA's report gives: the way fines read by hand, or for several parties, are recorded. */
export function statedFine(summary: string) {
  const match = /(?:was fined|Fines in this case total) USD ([\d,]+(?:\.\d+)?), as stated in the monthly disciplinary report/.exec(summary);
  return match ? Number(match[1]!.replace(/,/g, "")) : null;
}

/** Notices whose assessment can go, and those where it still hides an amount the reports do not confirm. */
export function planRetirement(rows: AssessedRow[]) {
  const notices = new Map<string, AssessedRow[]>();
  for (const row of rows) notices.set(row.evidence, [...(notices.get(row.evidence) ?? []), row]);
  const retire: AssessedRow[][] = [];
  const keep: AssessedRow[][] = [];
  for (const group of notices.values()) {
    const changes = group.some((row) => (row.stored !== null ? row.stored !== row.assessed : row.settled && row.assessed !== null));
    if (!changes) continue;
    const proven = group.every((row) => row.notFined || row.stored === null || (row.reported !== null && Math.abs(row.stored - row.reported) < 1));
    // Without the assessment a row with no stored amount goes blank, so it must not be the only thing showing a fine.
    const loses = group.some((row) => !row.notFined && !row.settled && row.stored === null && row.assessed !== null);
    (proven && !loses ? retire : keep).push(group);
  }
  return { retire, keep };
}

async function main() {
  const apply = process.argv.includes("--apply");
  const url = resolveConnectionString();
  if (!url) throw new Error("A database connection string is required");
  if (apply) assertExpectedDbTarget("retire-finra-assessments");
  const sql = postgres(url, {
    max: 1,
    ssl: url.includes("sslmode=") ? { rejectUnauthorized: false } : undefined,
    connection: { default_transaction_read_only: !apply },
  });
  try {
    const rows = await sql<Array<{ id: string; party: string; caseNumber: string; documentType: string; date: string; stored: number | null; assessed: number | null; evidence: string; summary: string }>>`
      SELECT e.id::text AS id, e.firm_individual AS party, coalesce(e.raw_payload->>'caseNumber', '') AS "caseNumber",
             coalesce(e.breach_type, '') AS "documentType", to_char(e.date_issued, 'YYYY-MM-DD') AS date,
             e.amount::float AS stored, o.amount_original::float AS assessed, o.evidence_url AS evidence, coalesce(e.summary, '') AS summary
        FROM all_regulatory_fines f
        JOIN eu_fines e ON e.id::text = f.id
        JOIN regulatory_amount_overrides o ON o.regulator = 'FINRA' AND o.quality_status <> 'verified_override'
         AND o.evidence_url = normalise_regulatory_evidence_url(coalesce(nullif(f.notice_url, ''), nullif(f.source_url, ''), ''))
       WHERE f.regulator = 'FINRA'
         -- A hidden copy shows nothing, so its old sum proves nothing either way.
         AND NOT EXISTS (SELECT 1 FROM regulatory_case_suppressions s WHERE s.source_row_id = e.id::text)`;
    const fines = assignFinraFines([...rows], buildFineIndex(storedFinraFineRows()));
    const { retire, keep } = planRetirement(rows.map((row) => ({
      ...row,
      reported: statedFine(row.summary) ?? fines.get(row)?.fine ?? null,
      settled: withoutOutcome(row.summary) !== row.summary.trim(),
      notFined: NOT_FINED.some((item) => item.caseNumber === row.caseNumber && item.party.test(row.party)),
    })));
    const clear = retire.flat().filter((row) => row.notFined && row.stored !== null);
    for (const group of keep) for (const row of group) console.log(`kept ${row.party}: shows ${row.assessed}, stored ${row.stored}, report ${row.reported} ${row.evidence.split("/").pop()?.slice(0, 40)}`);
    for (const group of retire) for (const row of group) if (row.assessed !== null) console.log(`changes ${row.party}: ${row.assessed} -> ${row.stored}`);
    console.log(`${retire.length} assessments to switch off, showing ${retire.flat().filter((row) => row.stored !== null && !row.notFined).length} fines; ${clear.length} repayments to clear; ${keep.length} kept.`);
    if (!apply) return console.log("Dry run. Add --apply to write.");
    const evidence = retire.map((group) => group[0].evidence);
    if (clear.length) {
      await sql`UPDATE eu_fines SET amount = NULL, amount_eur = NULL, amount_gbp = NULL, updated_at = now()
                 WHERE id = ANY(${clear.map((row) => row.id)}::uuid[])`;
    }
    const done = await sql`
      UPDATE regulatory_amount_overrides SET regulator = ${SUPERSEDED}, updated_at = now()
       WHERE regulator = 'FINRA' AND quality_status <> 'verified_override' AND evidence_url = ANY(${evidence}::text[])`;
    await refreshAllFinesSerialised(sql);
    console.log(`Switched off ${done.count} and refreshed the public view.`);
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
