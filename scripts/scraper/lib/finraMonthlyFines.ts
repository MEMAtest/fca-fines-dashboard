/**
 * Ties the fines in FINRA's monthly reports to RegActions' records, by case
 * number and party. data/finraMonthlyFines.json is written by
 * build-finra-fines.ts; do not edit it by hand.
 */
import stored from "../data/finraMonthlyFines.json" with { type: "json" };
import { NO_FINE, type FinraMonthlyEntry } from "./finraMonthly.js";

export interface FinraFineRow extends FinraMonthlyEntry {
  /** Month of the report, YYYY-MM. */
  report: string;
}

export const FINRA_FINE_COLUMNS = [
  "caseNumber", "party", "crd", "isFirm", "fine", "date", "report", "reason",
] as const;

export const storedFinraFineRows = (): FinraFineRow[] =>
  (stored.rows as unknown[][]).map((row) =>
    Object.fromEntries(FINRA_FINE_COLUMNS.map((column, index) => [column, row[index]])) as unknown as FinraFineRow,
  );

/**
 * Fines that appear only in a report's press release, tied to a record by hand.
 * The release has no case number, so each line was checked against the record.
 */
export const REVIEWED_PRESS_FINES: FinraFineRow[] = [
  {
    // September 2026 report: "FINRA has fined UBS Financial Services Inc. (UBS Financial) $20 million"
    // for foreign currency wires from January 2019 to June 2023, the same period and failure as this case.
    caseNumber: "2021069426901", party: "UBS Financial Services Inc.", crd: "8174", isFirm: true,
    fine: 20_000_000, date: "2026-07-31", report: "2026-09", reason: "press release",
  },
];

export function normalizeParty(name: string) {
  return name
    .toLowerCase()
    .normalize("NFKD").replace(/\p{M}/gu, "")
    .replace(/&/g, " and ")
    // Trading names and later names are dropped on both sides.
    .replace(/[,;]?\s*\(?\b(?:n\/k\/a|f\/k\/a|d\/b\/a|nka|fka|dba|aka|now known as|formerly known as|formerly)\b.*$/, "")
    .replace(/[.'’]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\bincorporated\b/g, "inc")
    .replace(/\bcorporation\b/g, "corp")
    .replace(/\bcompany\b/g, "co")
    .replace(/\bl l c\b/g, "llc")
    .replace(/\bl l p\b/g, "llp")
    .replace(/\bl p\b/g, "lp")
    .trim();
}

const firstAndLast = (name: string) => {
  const words = normalizeParty(name).replace(/ (?:jr|sr|ii|iii|iv)$/, "").split(" ");
  return `${words[0]} ${words[words.length - 1]}`;
};

const withoutForm = (name: string) =>
  normalizeParty(name).replace(/(?: (?:inc|llc|llp|lp|lc|corp|co|ltd|limited|respondent))+$/, "");

export type FinraFineIndex = Map<string, FinraFineRow[]>;

export function buildFineIndex(rows: FinraFineRow[]): FinraFineIndex {
  const index: FinraFineIndex = new Map();
  for (const row of rows) {
    const list = index.get(row.caseNumber);
    if (list) list.push(row);
    else index.set(row.caseNumber, [row]);
  }
  return index;
}

/** Every report line about this party of this case. */
export function linesFor(index: FinraFineIndex, caseNumber: string, party: string) {
  const rows = index.get(caseNumber.trim()) ?? [];
  const wanted = normalizeParty(party);
  const exact = rows.filter((row) => normalizeParty(row.party) === wanted);
  if (exact.length) return exact;
  // A person listed with or without a middle name, or a firm with or without
  // its "Inc" or "LLC", if nobody else on the case fits.
  const loose = rows.filter((row) => row.isFirm
    ? withoutForm(row.party) === withoutForm(party)
    : firstAndLast(row.party) === firstAndLast(party));
  return new Set(loose.map((row) => normalizeParty(row.party))).size === 1 ? loose : [];
}

export interface FinraFine {
  fine: number;
  /** First report that states this fine. */
  report: string;
  reason: string | null;
}

export interface FinraRecordRef {
  caseNumber: string;
  party: string;
  documentType: string;
  /** ISO date of the action. */
  date: string;
}

const DAY = 86_400_000;
const isComplaint = (documentType: string) => /^complaint/i.test(documentType);
const isFirstInstance = (documentType: string) => /^OHO/i.test(documentType);

/** The fine the reports leave standing for one party of one case, or null. */
function standingFine(lines: FinraFineRow[]): (FinraFine & { appealed: boolean }) | null {
  const sorted = [...lines].sort((a, b) => a.report.localeCompare(b.report));
  const latest = sorted[sorted.length - 1];
  if (!latest || latest.fine === null) return null;
  if (new Set(sorted.filter((row) => row.fine !== null).map((row) => row.fine)).size > 1) return null;
  const first = sorted.find((row) => row.fine === latest.fine)!;
  return {
    fine: latest.fine,
    report: first.report,
    reason: latest.reason,
    appealed: sorted.some((row) => row.fine === null && row.reason === "on appeal or under review"),
  };
}

/**
 * Which records take which fine. A case can have several documents for one
 * party (complaint, decision, appeal), and the fine must be counted once: it goes
 * to the last decision before the report, and to any copy of that record.
 */
export function assignFinraFines<T extends FinraRecordRef>(records: T[], index: FinraFineIndex): Map<T, FinraFine> {
  const groups = new Map<string, T[]>();
  for (const record of records) {
    if (!record.caseNumber || isComplaint(record.documentType)) continue;
    const key = `${record.caseNumber.trim()}|${normalizeParty(record.party)}`;
    const group = groups.get(key);
    if (group) group.push(record);
    else groups.set(key, [record]);
  }

  const assigned = new Map<T, FinraFine>();
  for (const group of groups.values()) {
    const standing = standingFine(linesFor(index, group[0]!.caseNumber, group[0]!.party));
    if (!standing) continue;
    const [year, month] = standing.report.split("-").map(Number) as [number, number];
    const reportEnd = Date.UTC(year, month, 0);
    // A report covers actions of the months before it, never later ones.
    const dated = group
      .filter((record) => !(standing.appealed && isFirstInstance(record.documentType)))
      .map((record) => ({ record, time: Date.parse(record.date.slice(0, 10)) }))
      .filter(({ time }) => time <= reportEnd && time >= reportEnd - 400 * DAY);
    if (!dated.length) continue;
    const newest = Math.max(...dated.map(({ time }) => time));
    for (const { record, time } of dated) {
      if (newest - time <= 7 * DAY) {
        assigned.set(record, { fine: standing.fine, report: standing.report, reason: standing.reason });
      }
    }
  }
  return assigned;
}

/** Rows worth keeping: every fine or withheld fine, and any other line on a case and party that has a fine. */
export function compactFineRows(rows: FinraFineRow[]) {
  const key = (row: FinraFineRow) => `${row.caseNumber}|${normalizeParty(row.party)}`;
  const fined = new Set(rows.filter((row) => row.fine !== null).map(key));
  const kept = rows.filter((row) => fined.has(key(row)) || row.reason !== NO_FINE);
  return [...new Map(kept.map((row) => [JSON.stringify(FINRA_FINE_COLUMNS.map((column) => row[column])), row])).values()]
    .sort((a, b) => a.report.localeCompare(b.report) || a.caseNumber.localeCompare(b.caseNumber) || a.party.localeCompare(b.party));
}

const MONTHS = ["January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December"];

/** The sentence a record's summary gains, so a reader sees where the figure is from. */
export function finraFineSentence(party: string, fine: FinraFine) {
  const [year, month] = fine.report.split("-").map(Number) as [number, number];
  const share = fine.reason?.startsWith("FINRA share") ? ` This is the ${fine.reason}.` : "";
  return `${party} was fined USD ${fine.fine.toLocaleString("en-US")}, as stated in the monthly disciplinary report for ${MONTHS[month - 1]} ${year}.${share}`;
}

export function withFineSentence(summary: string, party: string, fine: FinraFine) {
  if (/was fined USD [\d,.]+, as stated in the monthly disciplinary report/.test(summary)) return summary;
  return `${summary.trim()} ${finraFineSentence(party, fine)}`;
}
