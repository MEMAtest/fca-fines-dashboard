import { describe, expect, it } from "vitest";
import { parseFinraMonthlyReport } from "../lib/finraMonthly.js";
import { finraCaseKey, type FinraFineRow } from "../lib/finraMonthlyFines.js";
import { finraOutcome, finraOutcomeSentence, indexReports } from "../lib/finraOutcomes.js";
import { planFinraOutcomes, storedReadings, withoutOutcome, READ_KINDS, type FinraReading, type StoredFinraRow } from "../lib/finraOutcomeSync.js";

const line = (over: Partial<FinraFineRow>): FinraFineRow => ({
  caseNumber: "2020060012301", party: "Jane Quinn Roe", crd: "1234567", isFirm: false, fine: null, reason: "no fine",
  date: "2024-01-08", report: "2024-03", sanctions: ["bar"], ...over,
});
const record = (over: Partial<StoredFinraRow>): StoredFinraRow => ({
  id: "a", caseNumber: "2020060012301", party: "JANE Q. ROE", documentType: "AWCs (Letters of Acceptance, Waiver, and Consent)",
  date: "2024-01-08", amount: null, summary: "Letter of acceptance. Jane Quinn Roe, CRD No. 1234567.", ...over,
});
const plan = (rows: StoredFinraRow[], lines: FinraFineRow[], readings: FinraReading[] = []) => planFinraOutcomes(rows, lines, readings);
const applied = (rows: StoredFinraRow[], changes: ReturnType<typeof plan>["changes"]) =>
  rows.map((row) => { const change = changes.find(({ id }) => id === row.id); return change ? { ...row, amount: change.fine, summary: change.summary } : row; });

describe("what a FINRA case came to", () => {
  it("reads each party's own sanctions, and a bar from one role apart from a full bar", () => {
    const report = parseFinraMonthlyReport(`Individuals Barred or Suspended
Jane Quinn Roe (CRD #1234567, Omaha, Nebraska)
October 7, 2026 – An AWC was issued in which Roe was barred from association with any FINRA member in all capacities. (FINRA Case #2024077025302)
John Mark Poe (CRD #1234568, Omaha, Nebraska)
October 8, 2026 – An AWC was issued in which Poe was barred from association with any FINRA member in any principal capacity. (FINRA Case #2024077025303)
`);
    expect(report.map((entry) => entry.sanctions)).toEqual([["bar"], ["role bar"]]);
  });

  it("says a ban, a complaint and a decision FINRA has not reported", () => {
    const index = indexReports([line({})]);
    const say = (over: Partial<StoredFinraRow>) => finraOutcomeSentence(finraOutcome(record(over), index, new Set()));
    expect(say({})).toBe("Outcome in FINRA's report for March 2024: barred from association with FINRA firms.");
    expect(say({ documentType: "Complaints" })).toMatch(/^Complaint only: /);
    expect(say({ caseNumber: "2019000000101" })).toMatch(/^Outcome not published: /);
  });

  it("follows two digits left out of a case number, but not a neighbouring number", () => {
    const summary = "Roe, CRD No. 1234567";
    const fined = (stored: string, reported: string) =>
      finraOutcome(record({ caseNumber: stored, summary }), indexReports([line({ caseNumber: reported, fine: 5000, reason: null })]), new Set()).kind;
    expect(fined("C04050014", "C0420050014")).toBe("fine");
    expect(fined("2007009472101", "20070094721")).toBe("fine");
    expect(fined("CLG050058", "CLG050067")).toBe("unlisted");
    expect(finraCaseKey("2020-0600123 01")).toBe("2020060012301");
  });
});

describe("the records to change", () => {
  it("adds up the parties of one document and counts a firm under two names once", () => {
    const parties = record({ party: "ROE SECURITIES LLC; JANE Q. ROE", summary: "Roe Securities LLC, CRD No. 555; Jane Quinn Roe, CRD No. 1234567" });
    const firm = line({ party: "Roe Securities LLC", crd: "555", isFirm: true, fine: 20_000, reason: null });
    const person = line({ fine: 5000, reason: null });
    expect(plan([parties], [firm, person]).changes[0]).toMatchObject({ fine: 25_000 });
    const names = record({ party: "ROE SECURITIES LLC; ROE SECURITIES INC", summary: "Roe Securities LLC, CRD No. 555" });
    expect(plan([names], [firm]).changes[0]).toMatchObject({ fine: 20_000 });
  });

  it("counts a fine once when a first decision and its appeal both state it", () => {
    const rows = [record({ id: "first", documentType: "OHO Decisions" }), record({ id: "appeal", documentType: "NAC Decisions", date: "2024-02-20" })];
    const reading = (over: Partial<FinraReading>): FinraReading => ({
      caseNumber: "2020060012301", party: "JANE Q. ROE", documentType: "OHO Decisions", date: "2024-01-08", kind: "fine", amount: 5000, note: "", report: "2024-03", replaces: null, ...over,
    });
    const { changes } = plan(rows, [], [reading({}), reading({ documentType: "NAC Decisions", date: "2024-02-20" })]);
    expect(changes.map(({ id, fine }) => [id, fine])).toEqual([["first", null], ["appeal", 5000]]);
    expect(changes[0]!.summary).toContain("The sum in this case is counted once");
  });

  it("changes a stored sum only when a reading names it", () => {
    const row = record({ amount: 29_000 });
    const reading: FinraReading = { caseNumber: row.caseNumber, party: row.party, documentType: row.documentType, date: row.date, kind: "fine", amount: 20_000, note: "", report: "2024-03", replaces: 29_000 };
    expect(plan([row], [], [reading]).changes).toMatchObject([{ was: 29_000, fine: 20_000 }]);
    expect(plan([row], [], [{ ...reading, replaces: 30_000 }]).changes).toEqual([]);
    expect(plan([row], [line({ fine: 1000, reason: null })]).changes).toEqual([]);
  });

  it("changes nothing the second time", () => {
    const rows = [record({}), record({ id: "b", caseNumber: "2021", documentType: "Complaints" }), record({ id: "c", caseNumber: "2020060012399", party: "JOHN POE", summary: "" })];
    const lines = [line({}), line({ caseNumber: "2020060012399", party: "John Poe", crd: "9", fine: 5000, reason: null })];
    const first = plan(rows, lines);
    expect(first.changes).toHaveLength(3);
    expect(plan(applied(rows, first.changes), lines).changes).toEqual([]);
  });

  it("changes nothing the second time for a fine counted once, and tells a second copy where the sum is", () => {
    const rows = [record({ id: "first", documentType: "OHO Decisions" }), record({ id: "appeal", documentType: "NAC Decisions", date: "2024-02-20" })];
    const reading = (documentType: string, date: string): FinraReading => ({ caseNumber: "2020060012301", party: "JANE Q. ROE", documentType, date, kind: "fine", amount: 5000, note: "", report: "2024-03", replaces: null });
    const readings = [reading("OHO Decisions", "2024-01-08"), reading("NAC Decisions", "2024-02-20")];
    expect(plan(applied(rows, plan(rows, [], readings).changes), [], readings).changes).toEqual([]);
    const copies = [record({ id: "sum", amount: 5000 }), record({ id: "copy" })];
    const { changes } = plan(copies, []);
    expect(changes).toMatchObject([{ id: "copy", fine: null, how: "second copy" }]);
    expect(plan(applied(copies, changes), []).changes).toEqual([]);
  });

  it("replaces an earlier outcome sentence instead of adding a second", () => {
    expect(withoutOutcome("Letter. Outcome not published: FINRA's monthly reports do not list this decision.")).toBe("Letter.");
    expect(withoutOutcome("Letter. Fines in this case total USD 1,000, as stated.")).toBe("Letter.");
  });

  it("holds readings that are complete", () => {
    for (const reading of storedReadings()) {
      expect(READ_KINDS).toContain(reading.kind);
      expect(reading.amount !== null, reading.caseNumber).toBe(reading.kind === "fine");
      if (reading.kind !== "absent") expect(reading.report, reading.caseNumber).toMatch(/^\d{4}-\d{2}$/);
      if (reading.kind === "sanctions") expect(reading.note, reading.caseNumber).toBeTruthy();
    }
  });
});
