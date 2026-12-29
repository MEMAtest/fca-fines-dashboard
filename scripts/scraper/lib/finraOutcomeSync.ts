/**
 * Puts on every FINRA record without a fine what its case came to, from the monthly reports and, where a report
 * needs a reader (joint fines, repayments inside a fine, appeals), from data/finraReadOutcomes.json.
 *
 * Used by scripts/corrections/recordFinraOutcomes.ts and after each nightly FINRA run. It is safe to repeat.
 */
import type { Sql } from "postgres";
import read from "../data/finraReadOutcomes.json" with { type: "json" };
import { convertToEur, convertToGbp } from "./euFineHelpers.js";
import {
  assignFinraFines, buildFineIndex, finraCaseKey, normalizeParty, reportMonth, withFineSentence,
  type FinraFineRow,
} from "./finraMonthlyFines.js";
import { finraOutcome, finraOutcomeSentence, indexReports, type FinraStoredRef } from "./finraOutcomes.js";

export const READ_KINDS = ["fine", "shared", "sanctions", "appeal", "dismissed", "mixed", "absent", "unsaid"] as const;

export interface FinraReading {
  caseNumber: string;
  party: string;
  documentType: string;
  date: string;
  kind: (typeof READ_KINDS)[number];
  amount: number | null;
  /** For sanctions: what happened, in the site's own words. */
  note: string;
  report: string;
  /** The stored sum this reading puts right: a repayment, or a first decision's fine that did not stand. */
  replaces: number | null;
}

export interface StoredFinraRow extends FinraStoredRef { amount: number | null }
export interface FinraOutcomeChange { id: string; was: number | null; fine: number | null; summary: string; how: string; report?: string }

/** Read by people on 29 Dec 2026, each against FINRA's words in the report named. */
export const storedReadings = (): FinraReading[] => (read.rows as unknown[][])
  .map((row) => Object.fromEntries(read.columns.map((column, index) => [column, row[index]])) as unknown as FinraReading);

const SENTENCE = /\s*(?:Outcome (?:in|not) [^:]{0,80}: |Complaint only: |The sum in this case is counted once|Fine not stated separately: |Fines in this case total ).*$/s;
export const withoutOutcome = (summary: string) => summary.replace(SENTENCE, "").trim();

const keyOf = (row: Pick<FinraReading, "caseNumber" | "party" | "documentType" | "date">) =>
  [finraCaseKey(row.caseNumber), normalizeParty(row.party), row.documentType.slice(0, 12).toLowerCase(), row.date].join("|");

export function readingSentence({ kind, note, report }: FinraReading): string | null {
  const when = reportMonth(report);
  switch (kind) {
    case "shared": return finraOutcomeSentence({ kind: "counted-once", report });
    case "sanctions": return `Outcome in FINRA's report for ${when}: ${note}.`;
    case "dismissed": return `Outcome in FINRA's report for ${when}: dismissed or set aside.`;
    case "appeal": return finraOutcomeSentence({ kind: "on-appeal", report, later: null });
    case "mixed": return `Fine not stated separately: FINRA's report for ${when} gives one sum that holds more than this party's fine.`;
    case "unsaid": return `Outcome not published: FINRA's report for ${when} does not say what was decided for this party.`;
    case "absent": return finraOutcomeSentence({ kind: "unlisted" });
    default: return null;
  }
}

const finedSummary = (row: StoredFinraRow, fine: { fine: number; report: string; reason: string | null }) =>
  row.party.includes("; ")
    ? `${withoutOutcome(row.summary)} Fines in this case total USD ${fine.fine.toLocaleString("en-US")}, as stated in the monthly disciplinary report for ${reportMonth(fine.report)}.`
    : withFineSentence(withoutOutcome(row.summary), row.party, fine);

/** What to write. A row that has an amount changes only when a reading names that sum. `unread` holds cases a person still has to read. */
export function planFinraOutcomes(rows: StoredFinraRow[], lines: FinraFineRow[], readings = storedReadings()) {
  const byRecord = new Map(readings.map((reading) => [keyOf(reading), reading]));
  const reports = indexReports(lines);
  const replaced = (row: StoredFinraRow) => {
    const reading = byRecord.get(keyOf(row));
    return row.amount !== null && reading?.replaces === row.amount ? reading : undefined;
  };
  const singles = assignFinraFines(rows, buildFineIndex(lines));
  const fined = new Set(rows.filter((row) => (row.amount !== null && !replaced(row)) || singles.has(row))
    .map((row) => `${finraCaseKey(row.caseNumber)}|${normalizeParty(row.party)}`));
  // The register holds some documents twice; the copy without the sum says where it is counted.
  const shown = new Set(rows.filter((row) => row.amount !== null && !replaced(row)).map(keyOf));
  const changes: FinraOutcomeChange[] = [];
  const unread: Array<{ row: StoredFinraRow; reason: string }> = [];
  for (const row of rows) {
    if (row.amount !== null && !replaced(row)) continue;
    if (shown.has(keyOf(row))) {
      changes.push({ id: row.id, was: row.amount, fine: null, how: "second copy", summary: `${withoutOutcome(row.summary)} The sum in this case is counted once, on another of its documents.` });
      continue;
    }
    const reading = byRecord.get(keyOf(row));
    let fine: { fine: number; report: string; reason: string | null } | null = null;
    let sentence: string | null = null;
    let how = "read by hand";
    if (reading) {
      if (reading.kind === "fine") fine = { fine: reading.amount!, report: reading.report, reason: null };
      else sentence = readingSentence(reading);
      how = `read: ${reading.kind}`;
    } else if (singles.has(row)) {
      fine = singles.get(row)!;
      how = "fine";
    } else {
      const outcome = finraOutcome(row, reports, fined);
      how = outcome.kind;
      if (outcome.kind === "read") { unread.push({ row, reason: outcome.reason }); continue; }
      if (outcome.kind === "fine") fine = { fine: outcome.fine, report: outcome.report, reason: null };
      else sentence = finraOutcomeSentence(outcome);
    }
    const summary = fine ? finedSummary(row, fine) : `${withoutOutcome(row.summary)} ${sentence}`;
    changes.push({ id: row.id, was: row.amount, fine: fine?.fine ?? null, summary, how, report: fine?.report });
  }
  countOnce(rows, changes, replaced);
  const now = new Map(rows.map((row) => [row.id, row]));
  return { changes: changes.filter((c) => c.fine !== c.was || c.summary !== now.get(c.id)!.summary), unread };
}

/**
 * A fine set by a first decision and upheld on appeal is stored on both documents. It is kept on the one that shows
 * it already, else on the latest decision; the others say the sum is counted there.
 */
function countOnce(rows: StoredFinraRow[], changes: FinraOutcomeChange[], replaced: (row: StoredFinraRow) => unknown) {
  const byId = new Map(changes.map((change) => [change.id, change]));
  const groups = new Map<string, StoredFinraRow[]>();
  for (const row of rows) {
    const fine = byId.get(row.id)?.fine ?? (replaced(row) ? null : row.amount);
    if (fine === null) continue;
    const key = `${finraCaseKey(row.caseNumber)}|${normalizeParty(row.party)}|${fine}`;
    groups.set(key, [...(groups.get(key) ?? []), row]);
  }
  for (const group of groups.values()) {
    if (new Set(group.map(keyOf)).size < 2) continue;
    const already = group.filter((row) => !byId.has(row.id));
    const keeper = keyOf((already.length ? already : group).reduce((a, b) => (b.date > a.date ? b : a)));
    for (const row of group) {
      const change = byId.get(row.id);
      if (!change || keyOf(row) === keeper) continue;
      const report = change.report!;
      Object.assign(change, { fine: null, how: "counted once", summary: `${withoutOutcome(row.summary)} ${finraOutcomeSentence({ kind: "counted-once", report })}` });
    }
  }
}

/** Hidden copies are left out: a sum on one must not stop the record people see from saying how it ended. */
export async function readFinraRows(sql: Sql): Promise<StoredFinraRow[]> {
  return [...await sql<StoredFinraRow[]>`
    SELECT id::text AS id, firm_individual AS party, coalesce(raw_payload->>'caseNumber', '') AS "caseNumber",
           coalesce(breach_type, '') AS "documentType", to_char(date_issued, 'YYYY-MM-DD') AS date,
           amount::float AS amount, coalesce(summary, '') AS summary
      FROM eu_fines e WHERE regulator = 'FINRA'
       AND NOT EXISTS (SELECT 1 FROM regulatory_case_suppressions s WHERE s.source_row_id = e.id::text)`];
}

export async function writeFinraOutcomes(sql: Sql, changes: FinraOutcomeChange[]) {
  await sql.begin(async (transaction) => {
    const tx = transaction as unknown as Sql;
    for (let at = 0; at < changes.length; at += 1000) {
      const part = changes.slice(at, at + 1000);
      await tx`
        UPDATE eu_fines e SET summary = c.summary, updated_at = now(),
               amount = c.fine, amount_gbp = c.gbp, amount_eur = c.eur, currency = 'USD'
          FROM unnest(${part.map((c) => c.id)}::uuid[], ${part.map((c) => c.summary)}::text[], ${part.map((c) => c.fine)}::numeric[],
                      ${part.map((c) => convertToGbp(c.fine, "USD"))}::numeric[], ${part.map((c) => convertToEur(c.fine, "USD"))}::numeric[],
                      ${part.map((c) => c.was)}::numeric[]) AS c(id, summary, fine, gbp, eur, was)
         WHERE e.id = c.id AND e.regulator = 'FINRA' AND e.amount IS NOT DISTINCT FROM c.was`;
    }
  });
}

/** The nightly step: says how the cases just loaded ended. Returns how many records changed. */
export async function syncFinraOutcomes(sql: Sql, lines: FinraFineRow[]) {
  const { changes, unread } = planFinraOutcomes(await readFinraRows(sql), lines);
  for (const { row, reason } of unread) console.warn(`⚠️ FINRA case to read by hand: ${row.caseNumber} ${row.party} ${row.date} (${reason})`);
  if (changes.length) await writeFinraOutcomes(sql, changes);
  console.log(`📊 FINRA outcomes: ${changes.length} records updated, ${unread.length} to read by hand`);
  return changes.length;
}
