/**
 * New FINRA cases from its monthly disciplinary reports.
 *
 * FINRA refuses automated downloads of its full export (HTTP 403 since September 2026) and its robots.txt rules out
 * the searchable archive. The monthly reports are allowed and list every final action, about two months later.
 */
import type { createSqlClient, DbReadyRecord } from "./euFineHelpers.js";
import { buildEuFineRecord } from "./euFineHelpers.js";
import { firstSubject } from "./enforcementSubject.js";
import { ENGLISH } from "./enforcementSubjectRules.js";
import type { FinraMonthlyEntry } from "./finraMonthly.js";
import { finraCaseKey, normalizeParty, withFineSentence } from "./finraMonthlyFines.js";
import type { FinraMonthlyReport } from "./finraMonthlyReports.js";

/** A complaint is an allegation, and a case on appeal is not final. Neither is a new case yet. */
const NOT_FINAL = new Set(["complaint, no decision", "on appeal or under review"]);
const longDate = (iso: string) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
const list = (words: string[]) => (words.length > 1 ? `${words.slice(0, -1).join(", ")} and ${words[words.length - 1]}` : words[0]);

const NO_ANSWER = /(?:refus|fail|declin)\w* to (?:\w+ ){0,3}?(?:provide|produce|appear|respond|cooperate|testify)\b.{0,160}?(?:requested by FINRA|FINRA['’]s? (?:request|investigation)|testimony|investigation)/i;

/**
 * The subject of the first finding. Later sentences describe the background. Somebody barred for not answering
 * FINRA has no finding on what it was looking into, so that is not given as the subject.
 */
export function findingSubject(findings: string, party: string): string | null {
  const start = findings.search(/\bfindings? that\b|\bfound that\b|\bstated that\b/i);
  const first = (start === -1 ? findings : findings.slice(start)).replaceAll(party, " ").split(/(?<=[a-z)]{2})\.\s+(?=[A-Z])/)[0]!.slice(0, 600);
  return NO_ANSWER.test(first) ? null : firstSubject(ENGLISH, first);
}

export function reportCases(report: FinraMonthlyReport, entries: FinraMonthlyEntry[]): DbReadyRecord[] {
  return entries
    // A bracket left in a name means the entry was not read cleanly.
    .filter((entry) => entry.date && !NOT_FINAL.has(entry.reason ?? "") && !/[()#]/.test(entry.party))
    .map((entry) => {
      const about = `FINRA final action of ${longDate(entry.date!)} against ${entry.party}, case ${entry.caseNumber}.`;
      const sanctions = entry.sanctions?.length ? ` Sanctions: ${list(entry.sanctions)}.` : "";
      const subject = findingSubject(entry.findings ?? "", entry.party);
      const summary = `${about}${sanctions}`;
      const url = `${report.url}#${entry.caseNumber}`;
      return buildEuFineRecord({
        regulator: "FINRA",
        regulatorFullName: "Financial Industry Regulatory Authority",
        countryCode: "US",
        countryName: "United States",
        firmIndividual: entry.party,
        firmCategory: null,
        amount: entry.fine,
        // A later report can correct a sum; the case stays the same row.
        legacyAmountIdentity: null,
        currency: "USD",
        dateIssued: entry.date!,
        breachType: "Final disciplinary action",
        breachCategories: [subject ?? "SUPERVISORY_SANCTION"],
        summary: entry.fine === null ? summary : withFineSentence(summary, entry.party, { fine: entry.fine, report: report.month, reason: entry.reason }),
        finalNoticeUrl: url,
        sourceUrl: url,
        rawPayload: { caseNumber: entry.caseNumber, respondent: entry.party, report: report.month },
      });
    });
}

export interface StoredFinraCase { caseNumber: string; party: string; contentHash: string }
const keyOf = (caseNumber: string, party: string) => `${finraCaseKey(caseNumber)}|${normalizeParty(party)}`;
const recordKey = (record: DbReadyRecord) => {
  const payload = (typeof record.rawPayload === "string" ? JSON.parse(record.rawPayload) : record.rawPayload) as { caseNumber?: string };
  return keyOf(payload.caseNumber ?? "", record.firmIndividual);
};

/** Drops, in place, the cases already held from the register. A case first saved from a report stays, so it can be updated. */
export function keepNewCases(records: DbReadyRecord[], stored: StoredFinraCase[]): number {
  const held = new Map<string, Set<string>>();
  for (const row of stored) {
    const key = keyOf(row.caseNumber, row.party);
    held.set(key, (held.get(key) ?? new Set()).add(row.contentHash));
  }
  const before = records.length;
  const fresh = records.filter((record) => {
    const hashes = held.get(recordKey(record));
    return !hashes || hashes.has(record.contentHash);
  });
  records.splice(0, records.length, ...fresh);
  return before - fresh.length;
}

export async function matchFinraCases(sql: ReturnType<typeof createSqlClient>, records: DbReadyRecord[]) {
  const stored = (await sql`
    SELECT coalesce(raw_payload->>'caseNumber', '') AS "caseNumber", firm_individual AS party, content_hash AS "contentHash"
      FROM eu_fines WHERE regulator = 'FINRA'`) as unknown as StoredFinraCase[];
  const dropped = keepNewCases(records, stored);
  console.log(`🔗 ${dropped} cases already held, ${records.length} new or first saved from a report`);
}
