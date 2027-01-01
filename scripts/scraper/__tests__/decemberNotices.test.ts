import { describe, expect, it } from "vitest";
import { decemberNotices, reconcileDecemberNotices } from "../data/decemberNotices.js";

describe("Official December releases", () => {
  const cases = decemberNotices();
  it("attributes fines only to the respondents in each OJK document", () => {
    const byDay = (date: string) => cases.filter(r => r.dateIssued === date).map(r => r.amount);
    expect(byDay("2026-12-23")).toEqual([2850000000,4025000000,500000000,2200000000,500000000]);
    expect(byDay("2026-12-30")).toEqual([2200000000,500000000]);
    expect(cases.filter(r => r.regulator === "OJK").every(r => r.currency === "IDR" && r.sourceUrl.startsWith("https://ojk.go.id/"))).toBe(true);
    expect(new Set(cases.map(r => r.contentHash)).size).toBe(8);
  });
  it("records the FMA filing with no penalty", () => {
    expect(cases.find(r => r.regulator === "FMANZ")).toMatchObject({ amount: null, dateIssued: "2026-12-17", amountGbp: null });
  });
  it("does not promote a static release to live results", () => {
    expect(reconcileDecemberNotices([])).toEqual([]);
    const other = { ...cases[0], contentHash: "new", dateIssued: "2026-12-31" };
    expect(reconcileDecemberNotices([other])).toEqual([other]);
  });
  it("reuses the release identity when the archive URL differs", () => {
    const archive = { ...cases[2], contentHash: "other", firmIndividual: "Sdr. Albertus Santoso", sourceUrl: "https://www.ojk.go.id/" };
    expect(reconcileDecemberNotices([archive])).toEqual([{ ...archive, contentHash: cases[2].contentHash }]);
    expect(() => reconcileDecemberNotices([archive, archive])).toThrow(/Check December/);
    expect(() => reconcileDecemberNotices([{ ...archive, amount: 1 }])).toThrow(/Check December/);
  });
});
