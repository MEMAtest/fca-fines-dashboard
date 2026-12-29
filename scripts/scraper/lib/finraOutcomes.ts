/**
 * What happened in a FINRA case that shows no fine. FINRA's register gives a
 * document, not its result, so a blank could be a ban, an open complaint or a
 * fine we have not read. The monthly reports settle it; this says which.
 */
import { NO_FINE } from "./finraMonthly.js";
import {
  buildFineIndex, finraCaseKey, linesFor, normalizeParty, reportMonth,
  type FinraFineIndex, type FinraFineRow, type FinraRecordRef,
} from "./finraMonthlyFines.js";

const COMPLAINT = "complaint, no decision";
const ON_APPEAL = "on appeal or under review";

/** A stored record. Its party is already tidied (tidyFinraName): several parties are held apart by "; ". */
export interface FinraStoredRef extends FinraRecordRef {
  id: string;
  /** The register's summary: the head of the document, with the parties' CRD numbers. */
  summary: string;
}

export type FinraOutcome =
  | { kind: "fine"; fine: number; report: string; parts: Array<{ party: string; fine: number }>; }
  | { kind: "sanctions"; report: string; parts: Array<{ party: string; sanctions: string[] }> }
  | { kind: "complaint" }
  | { kind: "counted-once"; report: string }
  | { kind: "on-appeal"; report: string; later: FinraFineRow | null }
  | { kind: "read"; reason: string; report: string }
  | { kind: "unlisted" };

const monthEnd = (report: string) => {
  const [year, month] = report.split("-").map(Number) as [number, number];
  return Date.UTC(year, month, 0);
};

const CRDS = /\b(?:CRD|BD)\b[^0-9]{0,14}(\d[\d,]{2,8})/gi;
const words = (name: string) => new Set(normalizeParty(name).split(" ").filter((word) => word.length > 2));
const alike = (a: string, b: string) => {
  const other = [...words(b)];
  return [...words(a)].some((word) => other.some((next) => next === word || (word.length > 4 && next.slice(0, 5) === word.slice(0, 5))));
};

/**
 * Case numbers one slip apart. Reports often drop two digits: C04050014 is C0420050014, 20070094721 is
 * 2007009472101. Short numbers of one length (CLG050058, CLG050067) run in sequence, so a near one is another case.
 */
function nearlySame(a: string, b: string) {
  if (Math.min(a.length, b.length) < 8 || (a.length === b.length && a.length < 12)) return false;
  let start = 0;
  while (start < a.length && start < b.length && a[start] === b[start]) start += 1;
  let end = 0;
  while (end < a.length - start && end < b.length - start && a[a.length - 1 - end] === b[b.length - 1 - end]) end += 1;
  return Math.max(a.length, b.length) - start - end <= 2;
}

export interface FinraReportIndex { byCase: FinraFineIndex; byCrd: Map<string, FinraFineRow[]> }

export function indexReports(rows: FinraFineRow[]): FinraReportIndex {
  const byCrd = new Map<string, FinraFineRow[]>();
  for (const row of rows) if (row.crd) byCrd.set(row.crd, [...(byCrd.get(row.crd) ?? []), row]);
  return { byCase: buildFineIndex(rows), byCrd };
}

const oneParty = (rows: FinraFineRow[]) => new Set(rows.map((row) => row.crd || normalizeParty(row.party))).size === 1;

/** The report lines about one party: by name, then by the CRD number printed on the notice, then with one slip in the case number. */
export function finraLines({ byCase, byCrd }: FinraReportIndex, record: FinraStoredRef, party: string, alone: boolean): FinraFineRow[] {
  const byName = linesFor(byCase, record.caseNumber, party);
  if (byName.length) return byName;
  const crds = new Set([...record.summary.matchAll(CRDS)].map((match) => match[1]!.replace(/,/g, "")));
  const key = finraCaseKey(record.caseNumber);
  const onCase = byCase.get(key) ?? [];
  const sameCrd = onCase.filter((row) => row.crd && crds.has(row.crd));
  for (const rows of [
    sameCrd.filter((row) => alike(row.party, party)),
    // A trading name: "FSIC" is Financial Services International Corp.
    alone && crds.size === 1 ? sameCrd : [],
    onCase.filter((row) => alike(row.party, party)),
  ]) if (rows.length && oneParty(rows)) return rows;
  if (onCase.length) return [];
  const day = Date.parse(record.date);
  const slips = [...crds].flatMap((crd) => byCrd.get(crd) ?? []).filter((row) =>
    alike(row.party, party) && nearlySame(finraCaseKey(row.caseNumber), key)
    && monthEnd(row.report) >= day && monthEnd(row.report) - day < 160 * 86_400_000);
  return new Set(slips.map((row) => finraCaseKey(row.caseNumber))).size === 1 && oneParty(slips) ? slips : [];
}

type PartyResult =
  | { state: "fine"; fine: number; report: string }
  | { state: "none"; sanctions: string[]; report: string }
  | { state: "read"; reason: string; report: string }
  | { state: "appeal"; report: string; later: FinraFineRow | null }
  | { state: "missing" };

function partyResult(lines: FinraFineRow[], date: string): PartyResult {
  const day = Date.parse(date);
  const later = lines.filter((row) => row.reason !== COMPLAINT && monthEnd(row.report) >= day)
    .sort((a, b) => a.report.localeCompare(b.report));
  // The first final line after this decision is about it; a report comes out within about a year.
  const final = later.find((row) => row.reason !== ON_APPEAL && monthEnd(row.report) - day < 400 * 86_400_000);
  if (final) {
    if (final.fine !== null) return { state: "fine", fine: final.fine, report: final.report };
    if (final.reason === NO_FINE) return { state: "none", sanctions: final.sanctions ?? [], report: final.report };
    return { state: "read", reason: final.reason ?? "unclear", report: final.report };
  }
  const appeal = later.find((row) => row.reason === ON_APPEAL);
  if (!appeal) return { state: "missing" };
  const settled = later.filter((row) => row.reason !== ON_APPEAL && row.report > appeal.report);
  return { state: "appeal", report: appeal.report, later: settled[settled.length - 1] ?? null };
}

/** `fined` holds the `case|party` keys whose fine another record already carries. */
export function finraOutcome(record: FinraStoredRef, index: FinraReportIndex, fined: Set<string>): FinraOutcome {
  if (/^complaint/i.test(record.documentType)) return { kind: "complaint" };
  const parties = record.party.split("; ");
  const results = parties.map((party) => {
    const lines = finraLines(index, record, party, parties.length === 1);
    return { party, lines, result: partyResult(lines, record.date) };
  });
  const has = <S extends PartyResult["state"]>(state: S) =>
    results.map(({ result }) => result).find((result): result is Extract<PartyResult, { state: S }> => result.state === state);
  if (has("missing")) return { kind: "unlisted" };
  const read = has("read");
  if (read) return { kind: "read", reason: read.reason, report: read.report };
  const appeal = has("appeal");
  if (appeal) return { kind: "on-appeal", report: appeal.report, later: results.length === 1 ? appeal.later : null };
  // One firm can stand on a record under two names; its fine counts once.
  const seen = new Set<string>();
  const withFine = results.filter(({ lines, result }) => {
    if (result.state !== "fine") return false;
    const who = lines.find((row) => row.crd)?.crd ?? normalizeParty(lines[0]!.party);
    return !seen.has(who) && Boolean(seen.add(who));
  });
  if (withFine.length) {
    const report = (withFine[0]!.result as { report: string }).report;
    const taken = withFine.some(({ party, lines }) =>
      [party, ...lines.map((row) => row.party)].some((name) => fined.has(`${finraCaseKey(record.caseNumber)}|${normalizeParty(name)}`)));
    if (taken) return { kind: "counted-once", report };
    const parts = withFine.map(({ party, result }) => ({ party, fine: (result as { fine: number }).fine }));
    return { kind: "fine", fine: parts.reduce((sum, part) => sum + part.fine, 0), report, parts };
  }
  const none = results.map(({ party, result }) => ({ party, ...(result as Extract<PartyResult, { state: "none" }>) }));
  // "No fine" is said only when the report says what happened instead, for every party.
  if (none.some(({ sanctions }) => !said(sanctions) || sanctions.includes("fine"))) return { kind: "read", reason: "sanctions not read", report: none[0]!.report };
  return { kind: "sanctions", report: none[0]!.report, parts: none.map(({ party, sanctions }) => ({ party, sanctions })) };
}

const SAID: Record<string, string> = {
  expulsion: "expelled from membership", bar: "barred from association with FINRA firms", "role bar": "barred from supervisory roles",
  suspension: "suspended for a period", censure: "censured",
  restitution: "ordered to repay customers", disgorgement: "ordered to give up profits",
};
const list = (items: string[]) => (items.length > 1 ? `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}` : items[0] ?? "");
const said = (sanctions: string[]) => list(sanctions.map((name) => SAID[name]).filter((word): word is string => Boolean(word)));

/** The sentence a record gains. describeFineAmount (src/utils/fineAmountLabel.ts) reads the words before the colon. */
export function finraOutcomeSentence(outcome: FinraOutcome): string | null {
  switch (outcome.kind) {
    case "sanctions": {
      const when = reportMonth(outcome.report);
      if (outcome.parts.length === 1) return `Outcome in FINRA's report for ${when}: ${said(outcome.parts[0]!.sanctions)}.`;
      return `Outcome in FINRA's report for ${when}: ${outcome.parts.map((part) => `${part.party} ${said(part.sanctions)}`).join("; ")}.`;
    }
    case "complaint": return "Complaint only: these are accusations, and this document decides nothing.";
    case "counted-once": return `The sum in this case is counted once, on another of its documents (FINRA's report for ${reportMonth(outcome.report)}).`;
    case "on-appeal": return `Outcome not final: under appeal or review in FINRA's report for ${reportMonth(outcome.report)}.`;
    case "unlisted": return "Outcome not published: FINRA's monthly reports do not list this decision.";
    default: return null;
  }
}
