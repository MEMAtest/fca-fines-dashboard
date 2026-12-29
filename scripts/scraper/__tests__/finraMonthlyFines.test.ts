import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { parseFinraMonthlyReport } from "../lib/finraMonthly.js";
import { parseMonthlyIndex, parseYearOptions } from "../lib/finraMonthlyReports.js";
import {
  assignFinraFines,
  buildFineIndex,
  storedFinraFineRows,
  withFineSentence,
  type FinraFineRow,
} from "../lib/finraMonthlyFines.js";
import { mergeFineRows } from "../lib/finraFineSources.js";
import { buildFinraRecords, type FinraActionEntry } from "../scrapeFinra.js";
import { planFinraFines, type StoredFinraRow } from "../applyFinraFines.js";
import { hasIdentifiedFineWording } from "../../../server/services/enforcementOutcomeSql.js";

// Short excerpts of FINRA's and NASD's own monthly reports.
const excerpts = readFileSync(resolve("scripts/scraper/__tests__/fixtures/finraMonthlyExcerpts.txt"), "utf8");
const entries = parseFinraMonthlyReport(excerpts);
const about = (caseNumber: string) =>
  entries.filter((entry) => entry.caseNumber === caseNumber).map(({ party, fine, reason }) => [party, fine, reason]);

const row = (over: Partial<FinraFineRow>): FinraFineRow => ({
  caseNumber: "1", party: "Jane Roe", crd: null, isFirm: false, fine: 5000,
  date: null, report: "2012-03", reason: null, ...over,
});

const record = (over: Partial<{ caseNumber: string; party: string; documentType: string; date: string }>) => ({
  caseNumber: "1", party: "Jane Roe", documentType: "AWCs", date: "2012-01-10", ...over,
});

describe("reading a monthly report", () => {
  it("gives a firm and a person their own fines, leaving restitution out", () => {
    expect(about("2019064499301")).toEqual([
      ["Centaurus Financial, Inc.", 475000, null],
      ["Patrick Michael Carroll", 10000, null],
    ]);
    expect(entries.find((entry) => entry.crd === "30833")).toMatchObject({ isFirm: true, date: "2026-07-15" });
  });

  it("counts a deferred fine", () => {
    expect(about("2024083338801")).toEqual([["Josiah D. Jennings", 10000, null]]);
  });

  it("gives no fine to a bar", () => {
    expect(about("2006006150101")).toEqual([["Rockie Lee White Jr.", null, "no fine"]]);
  });

  it("does not guess a misprinted sum", () => {
    const report = (sum: string) => parseFinraMonthlyReport(`Firms Fined\nTradeStation Securities, Inc. (CRD #39473, Plantation, Florida)\nFebruary 9, 2024 – An AWC was issued in which the firm was censured, fined ${sum}, and required to certify that it has remediated the issues. Without admitting or denying the findings, the firm consented to the sanctions. (FINRA Case #2018057023701)\n`)[0];
    expect(report("$700,00")).toMatchObject({ fine: null, reason: "sum misprinted in the report" });
    expect(report("$700,000")).toMatchObject({ fine: 700_000, reason: null });
  });

  it("leaves a joint fine blank but keeps the other person's own", () => {
    expect(about("E052004004203")).toEqual([
      ["Leonard Securities, Inc.", null, "joint fine"],
      ["Paul Arthur Raisig", 10000, null],
      ["Robert Leonard Savage", null, "joint fine"],
    ]);
  });

  it("takes FINRA's own part of a fine split with exchanges", () => {
    expect(about("2010022913901")).toEqual([["Title Securities, Inc.", 37500, "FINRA share of a $150,000 fine"]]);
    expect(about("2024081420908")).toEqual([["Mirae Asset Securities (USA) Inc.", 18550, "FINRA share of a $170,000 fine"]]);
  });

  it("shows nothing for a decision on appeal", () => {
    expect(about("C9B040033")).toEqual([["Robert Michael Ryerson", null, "on appeal or under review"]]);
  });

  it("does not read a press release, with its earlier fine, as an entry", () => {
    expect(entries.filter((entry) => /UBS/.test(entry.party))).toEqual([]);
  });

  it("reads the index page's years and report links", () => {
    const html = `<option value="2">2025</option><ul><li><span><a href="/sites/default/files/2025-05/disciplinary-actions-May-2025.pdf" data-x="y">May 2025</a></span></li></ul>`;
    expect(parseYearOptions(html).get(2025)).toBe("2");
    expect(parseMonthlyIndex(html)).toEqual([
      { month: "2025-05", url: "https://www.finra.org/sites/default/files/2025-05/disciplinary-actions-May-2025.pdf" },
    ]);
  });
});

describe("tying fines to records", () => {
  const fines = (records: ReturnType<typeof record>[], rows: FinraFineRow[]) => {
    const assigned = assignFinraFines(records, buildFineIndex(rows));
    return records.map((item) => assigned.get(item)?.fine ?? null);
  };

  it("needs the party as well as the case, whatever the punctuation or middle name", () => {
    const rows = [row({ party: "Sterne, Agee & Leach, Inc.", isFirm: true, fine: 40000 }), row({ party: "John Eugene Davidson" })];
    expect(fines([
      record({ party: "STERNE; AGEE & LEACH; INC" }),
      record({ party: "JOHN E. DAVIDSON" }),
      record({ party: "Somebody Else" }),
      record({ party: "Jane Roe;John Davidson" }),
    ], rows)).toEqual([40000, 5000, null, null]);
  });

  it("counts a fine once: not on the complaint or the earlier appealed decision", () => {
    const rows = [row({ fine: null, reason: "on appeal or under review", report: "2012-03" }), row({ report: "2013-04" })];
    expect(fines([
      record({ documentType: "Complaints", date: "2011-01-05" }),
      record({ documentType: "OHO Decisions", date: "2012-06-01" }),
      record({ documentType: "NAC Decisions", date: "2013-01-09" }),
    ], rows)).toEqual([null, null, 5000]);
  });

  it("gives nothing when a later report changes or withholds the figure", () => {
    expect(fines([record({})], [row({}), row({ report: "2013-01", fine: 9000 })])).toEqual([null]);
    expect(fines([record({})], [row({}), row({ report: "2013-01", fine: null, reason: "no fine" })])).toEqual([null]);
  });

  it("ignores a record dated after the report", () => {
    expect(fines([record({ date: "2012-09-01" })], [row({})])).toEqual([null]);
  });

  it("lets a fresh report replace its own stored lines but not the press release", () => {
    const stored = [row({ fine: 1 }), row({ caseNumber: "2", reason: "press release" })];
    expect(mergeFineRows(stored, [row({ fine: 2 })]).map((item) => item.fine)).toEqual([5000, 2]);
  });
});

const action = (over: Partial<FinraActionEntry>): FinraActionEntry => ({
  caseNumber: "2021069426901",
  respondent: "UBS Financial Services Inc.",
  dateIssued: "2026-07-31",
  documentType: "AWCs (Letters of Acceptance, Waiver, and Consent)",
  actionUrl: "https://example.org/awc.pdf",
  summary: "From January 2019 through June 2023, UBS Financial failed to establish an AML program.",
  ...over,
});

describe("FINRA records", () => {
  it("shows UBS's $20 million and updates the stored row rather than adding one", () => {
    const [withFine] = buildFinraRecords([action({})]);
    const [without] = buildFinraRecords([action({})], buildFineIndex([]));
    expect(withFine).toMatchObject({ amount: 20_000_000, currency: "USD" });
    expect(withFine!.summary).toContain("was fined USD 20,000,000");
    expect(without!.amount).toBeNull();
    expect(withFine!.contentHash).toBe(without!.contentHash);
  });

  it("writes a sentence the site accepts as a fine", () => {
    const summary = withFineSentence("Failed to supervise.", "Jane Roe", { fine: 5000, report: "2012-03", reason: null });
    expect(hasIdentifiedFineWording({ breachType: "AWCs", summary })).toBe(true);
    expect(withFineSentence(summary, "Jane Roe", { fine: 5000, report: "2012-03", reason: null })).toBe(summary);
  });

  it("never takes a summary's figure for a complaint or for one of several respondents", () => {
    const summary = "Roe was fined $10,000.";
    const index = buildFineIndex([]);
    const amounts = (items: FinraActionEntry[]) => buildFinraRecords(items, index).map((item) => item.amount);
    expect(amounts([action({ summary })])).toEqual([10000]);
    expect(amounts([action({ summary, documentType: "Complaints" })])).toEqual([null]);
    expect(amounts([action({ summary }), action({ summary, respondent: "Jane Roe" })])).toEqual([null, null]);
  });

  it("has a data file in which every fine is a positive number for a named party", () => {
    const rows = storedFinraFineRows();
    expect(rows.length).toBeGreaterThan(5000);
    expect(rows.filter((item) => item.fine !== null && !(item.fine > 0 && item.party && item.caseNumber))).toEqual([]);
  });
});

describe("loading stored rows", () => {
  const stored = (over: Partial<StoredFinraRow>): StoredFinraRow => ({
    id: "1", party: "Jane Roe", caseNumber: "1", documentType: "AWCs", date: "2012-01-10",
    amount: null, summary: "", reviewed: false, ...over,
  });

  it("fills blanks, corrects only reviewed cases, and leaves reviewed or corrected rows", () => {
    const rows = [
      stored({ id: "blank" }),
      stored({ id: "differs", amount: 10 }),
      stored({ id: "read", amount: 10, caseNumber: "2019064499301" }),
      stored({ id: "reviewed", reviewed: true }),
      stored({ id: "corrected" }),
    ];
    const fine = { fine: 5000, report: "2012-03", reason: null };
    const plan = planFinraFines(rows, new Map(rows.map((item) => [item, fine])), new Set(["corrected"]));
    expect(plan.fill.map((item) => item.row.id)).toEqual(["blank", "read"]);
    expect(plan.differ.map((item) => item.row.id)).toEqual(["differs"]);
  });
});
