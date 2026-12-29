/**
 * Ties the fines in FINRA's monthly reports to RegActions' records, by case
 * number and party. data/finraMonthlyFines.json is written by
 * build-finra-fines.ts; do not edit it by hand.
 */
import stored from "../data/finraMonthlyFines.json" with { type: "json" };
import press from "../data/finraPressFines.json" with { type: "json" };
import { NO_FINE, type FinraMonthlyEntry } from "./finraMonthly.js";

export interface FinraFineRow extends FinraMonthlyEntry {
  /** Month of the report, YYYY-MM. */
  report: string;
}

const PRESS = "press release";

export const FINRA_FINE_COLUMNS = [
  "caseNumber", "party", "crd", "isFirm", "fine", "date", "report", "reason",
] as const;

/**
 * FINRA's largest fines are announced in the press-release pages at the back of a monthly report, without a case
 * number, so the reader cannot tie them to a record. data/finraPressFines.json does, read by hand on 29 Dec 2026.
 * A line was taken only when one record of that firm, from the two months before, had no fine, that case is described
 * nowhere else in the reports, and the sum stands beside the firm's name. A row that names several firms holds the
 * sum of their fines. Fines shared with exchanges are left out unless FINRA's own part is stated.
 */
export const REVIEWED_PRESS_FINES: FinraFineRow[] = (press.rows as Array<[string, string, number, string, string]>).map(
  ([caseNumber, party, fine, date, report]) => ({ caseNumber, party, crd: "", isFirm: true, fine, date, report, reason: PRESS }),
);

export const storedFinraFineRows = (): FinraFineRow[] => [
  ...(stored.rows as unknown[][])
    .map((row) => Object.fromEntries(FINRA_FINE_COLUMNS.map((column, index) => [column, row[index]])) as unknown as FinraFineRow)
    .filter((row) => row.reason !== PRESS),
  ...REVIEWED_PRESS_FINES,
];

/** Four rows of the register have numbers where the name should be. The names are from the notices themselves. */
const NAMES_GIVEN_AS_NUMBERS: Record<string, string> = {
  "142866": "Shopoff Securities, Inc.",
  "20130": "Traderfield Securities Inc.",
  "2017054848101": "Jonathon Hartwig",
  "47263;2118724;4701170;1605568": "Edward J. Rudiger, Jr.; Clifford R. Reid; Kelli A. Mezzatesta; Marc Harrison",
};

/**
 * FINRA's register writes "; " for a comma ("GOLDMAN; SACHS & CO.") and ";" with no space between parties.
 * The record's raw_payload keeps the wording FINRA gave.
 */
export function tidyFinraName(name: string) {
  if (NAMES_GIVEN_AS_NUMBERS[name]) return NAMES_GIVEN_AS_NUMBERS[name];
  return name
    .split(/;(?=\S)(?!\.)/)
    .map((party) => party
      .replace(/;\s+|;\./g, ", ")
      .replace(/[,;]?\s*\((?:["“'”][^)]*)\)\s*$/, "") // the short name a notice gives itself: ("DBSI")
      .replace(/\s+,/g, ",").replace(/,(?:\s*,)+/g, ",").replace(/\s+/g, " ")
      .replace(/[,;]\s*$/, "").trim())
    // A stray number between the semicolons is not a party.
    .filter((party, _index, all) => party && (all.length === 1 || !/^\d+$/.test(party)))
    .join("; ") || name;
}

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

/**
 * FINRA prints one case number in several ways: 20042000193-01 in a report is
 * 2004200019301 in its register.
 */
export const finraCaseKey = (caseNumber: string) => caseNumber.toUpperCase().replace(/[^A-Z0-9]/g, "");

export type FinraFineIndex = Map<string, FinraFineRow[]>;

export function buildFineIndex(rows: FinraFineRow[]): FinraFineIndex {
  const index: FinraFineIndex = new Map();
  for (const row of rows) {
    const key = finraCaseKey(row.caseNumber);
    const list = index.get(key);
    if (list) list.push(row);
    else index.set(key, [row]);
  }
  return index;
}

/** Every report line about this party of this case. */
export function linesFor(index: FinraFineIndex, caseNumber: string, party: string) {
  const rows = index.get(finraCaseKey(caseNumber)) ?? [];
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
    const key = `${finraCaseKey(record.caseNumber)}|${normalizeParty(record.party)}`;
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
  const key = (row: FinraFineRow) => `${finraCaseKey(row.caseNumber)}|${normalizeParty(row.party)}`;
  const fined = new Set(rows.filter((row) => row.fine !== null).map(key));
  const kept = rows.filter((row) => fined.has(key(row)) || row.reason !== NO_FINE);
  return [...new Map(kept.map((row) => [JSON.stringify(FINRA_FINE_COLUMNS.map((column) => row[column])), row])).values()]
    .sort((a, b) => a.report.localeCompare(b.report) || a.caseNumber.localeCompare(b.caseNumber) || a.party.localeCompare(b.party));
}

const MONTHS = ["January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December"];

/** "2005-06" as "June 2005". */
export const reportMonth = (report: string) => {
  const [year, month] = report.split("-").map(Number) as [number, number];
  return `${MONTHS[month - 1]} ${year}`;
};

/** The sentence a record's summary gains, so a reader sees where the figure is from. */
export function finraFineSentence(party: string, fine: FinraFine) {
  const share = fine.reason?.startsWith("FINRA share") ? ` This is the ${fine.reason}.` : "";
  return `${tidyFinraName(party)} was fined USD ${fine.fine.toLocaleString("en-US")}, as stated in the monthly disciplinary report for ${reportMonth(fine.report)}.${share}`;
}

const FINE_SENTENCE = /was fined USD [\d,.]+, as stated in the monthly disciplinary report for [A-Z][a-z]+ \d{4}\./;

/** Adds the sentence, or brings the one already there into line with a corrected fine. */
export function withFineSentence(summary: string, party: string, fine: FinraFine) {
  const sentence = finraFineSentence(party, fine);
  if (FINE_SENTENCE.test(summary)) return summary.replace(FINE_SENTENCE, () => sentence.match(FINE_SENTENCE)![0]);
  return `${summary.trim()} ${sentence}`;
}
