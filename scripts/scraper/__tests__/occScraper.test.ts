import { describe, expect, it } from "vitest";
import { explainUnused } from "../../corrections/reconcileOccRecord.js";
import { buildOccFinalNoticeUrl, buildOccRecords, matchOccRows, occParty, occPersonName, type OccExportRow, type StoredOccRow } from "../scrapeOcc.js";

const line = (over: Partial<OccExportRow> = {}): OccExportRow => ({
  Institution: "Firstar Bank, National Association", CharterNumber: "15429", Company: "", Individual: "", Location: "Sallisaw, OK",
  TypeCode: "CMP", TypeDescription: "Civil Money Penalty (CMP)", Amount: "250000.00", StartDate: "09/03/2020", StartDocuments: ["2020-063"],
  TerminationDate: "", TerminationDocuments: [], DocketNumber: "AA-EC-2019-43", SubjectMatters: ["Insider Issues"], ...over,
});
const stored = (id: string, payload: OccExportRow, updatedAt = "2026-12-28"): StoredOccRow => ({ id, contentHash: `hash-${id}`, payload, updatedAt });

describe("OCC register", () => {
  it("names the person or company the order is against, not their bank", () => {
    expect(occParty(line({ Individual: "Mulder, William Brian" }))).toMatchObject({ name: "William Brian Mulder", category: "Individual" });
    expect(occParty(line({ Company: "Chicago Title Insurance Company" })).name).toBe("Chicago Title Insurance Company");
    expect(occParty(line({ Institution: "N/A", Company: "BSERV, INC." }))).toMatchObject({ name: "BSERV, INC.", bank: "" });
    expect(occParty(line())).toMatchObject({ name: "Firstar Bank, National Association", category: "Bank" });
  });

  it("puts names with a suffix in reading order", () => {
    expect(occPersonName("Milligan, II, Gerald")).toBe("Gerald Milligan II");
    expect(occPersonName("Brown, Jr., Larry")).toBe("Larry Brown Jr.");
    expect(occPersonName("Stephen M. Calk")).toBe("Stephen M. Calk");
  });

  it("keeps the bank in the summary, so a search for the bank still finds the order", () => {
    const [record] = buildOccRecords([line({ Individual: "Mulder, William Brian" })]);
    expect(record!.summary).toContain("William Brian Mulder (Firstar Bank, National Association) subject to OCC");
  });

  it("keeps two people at one bank with the same order and amount apart", () => {
    const records = buildOccRecords(["Karem, Robert", "Carollo, Ben"].map((Individual) => line({ Individual, Amount: "17000.00", DocketNumber: "" })));
    expect(new Set(records.map((record) => record.contentHash)).size).toBe(2);
  });

  it("makes one record of an order listed under several headings, and keeps its penalty separate", () => {
    const person = { Individual: "Mulder, William Brian" };
    const records = buildOccRecords([
      line({ ...person, TypeCode: "REST", TypeDescription: "Restitution order", Amount: "2359256.50" }),
      line({ ...person, TypeCode: "Prohibition", TypeDescription: "Prohibition/Removal Orders", Amount: "0.00" }),
      line(person),
    ]);
    expect(records.map((record) => [record.breachType, record.amount])).toEqual([["Prohibition/Removal Orders", null], ["Civil Money Penalty (CMP)", 250000]]);
    expect(records[0]!.summary).toContain("Also listed as: Restitution order");
    expect(records[0]!.summary).toContain("Restitution to customers: USD 2,359,256.5.");
  });

  it("links only to document addresses that were checked", () => {
    const url = (code: string) => buildOccFinalNoticeUrl(line({ StartDocuments: [code] }));
    for (const code of ["2020-063", "2026-07", "2004-3", "AA-ENF-2026-41", "AA-SO-23-55", "N19-004"]) expect(url(code)).toBe(`https://occ.gov/static/enforcement-actions/ea${code}.pdf`);
    for (const code of ["99-115", "2000-23", "2001-49", "774", "NE 92-11", ""]) expect(url(code)).toBeNull();
  });

  it("matches both spellings of a stored name, keeps the newest row and leaves the other over", () => {
    const now = line({ Individual: "Elkins, Chris" });
    const records = buildOccRecords([now]);
    const { matched, unused } = matchOccRows(records, [stored("old", line({ Individual: "Chris Elkins" }), "2026-04-14"), stored("new", now)]);
    expect([matched, records[0]!.contentHash, unused.map((row) => row.id)]).toEqual([1, "hash-new", ["old"]]);
  });

  it("follows a line the OCC has since filled in, but not when two could fit", () => {
    const before = line({ Individual: "Jurun, Nicholas", DocketNumber: "", StartDocuments: [] });
    const after = () => buildOccRecords([line({ Individual: "Jurun, Nicholas L." })]);
    expect(matchOccRows(after(), [stored("a", before)]).matched).toBe(1);
    expect(matchOccRows(after(), [stored("a", before), stored("b", { ...before, Amount: "5.00" })]).matched).toBe(0);
  });

  it("is stable: a second run finds every row it wrote", () => {
    const lines = [line({ Individual: "A, B" }), line({ Individual: "C, D" }), line({ TypeCode: "C&D", Amount: "0" }), line({ TypeCode: "REST", Amount: "9" })];
    const first = buildOccRecords(lines);
    const again = buildOccRecords(lines);
    const result = matchOccRows(again, first.map((record, i) => ({ id: String(i), contentHash: record.contentHash, payload: JSON.parse(record.rawPayload), updatedAt: "" })));
    expect(result).toMatchObject({ matched: first.length, unused: [] });
  });

  it("leaves a line on its hidden row, so it does not come back beside the case it repeats", () => {
    const ban = line({ TypeCode: "Prohibition", Amount: "" });
    const records = buildOccRecords([ban]);
    expect(matchOccRows(records, [{ ...stored("hidden", ban), hidden: true }])).toMatchObject({ matched: 1, unused: [] });
    expect(records[0]!.contentHash).toBe("hash-hidden");
    const again = buildOccRecords([ban]);
    matchOccRows(again, [{ ...stored("hidden", ban, "2026-12-30"), hidden: true }, stored("shown", ban)]);
    expect(again[0]!.contentHash).toBe("hash-shown");
  });

  it("says why a stored row is dropped", () => {
    const register = [line({ Individual: "Calk, Stephen M.", TypeCode: "Suspension" })];
    const reasons = explainUnused([
      stored("1", line({ Individual: "Stephen M. Calk", TypeCode: "Suspension" })),
      stored("2", line({ Individual: "Stephen M. Calk", TypeCode: "Notice" })),
      stored("3", line({ Individual: "Someone Else", DocketNumber: "", StartDate: "01/03/2024" })),
    ], register).map((item) => item.reason);
    expect(reasons).toEqual(["repeat", "replaced", "withdrawn"]);
  });
});
