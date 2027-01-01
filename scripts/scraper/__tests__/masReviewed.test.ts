import { expect, it } from "vitest";
import { isReviewedMasNotice, reviewedMasRecords, supplementMasFeed } from "../data/masReviewed.js";
import { describePreparedRecordFailure } from "../lib/runScraper.js";

it("assigns each MAS outcome once and never assigns the release total or a court sentence", () => {
  const rows = reviewedMasRecords();
  expect(rows).toHaveLength(19);
  expect(new Set(rows.map(r => r.contentHash)).size).toBe(19);
  expect(new Set(rows.map(r => r.sourceUrl)).size).toBe(7);
  expect(reviewedMasRecords()).toEqual(rows);
  for (const r of rows) {
    expect(describePreparedRecordFailure(r)).toBeNull();
    expect(r.currency).toBe("SGD");
    expect(r.sourceUrl).toMatch(/^https:\/\/www\.mas\.gov\.sg\/regulation\/enforcement\/enforcement-actions\/2026\//);
  }
  expect(rows.filter(r => r.amount === null)).toHaveLength(9);
  expect(rows.filter(r => r.firmCategory === "Individual").every(r => r.amount === null)).toBe(true);
  const amounts = (day: string) => rows.filter(r => r.dateIssued === day).map(r => r.amount);
  expect(amounts("2026-05-25")).toEqual([300000]);
  expect(amounts("2026-12-23")).toEqual([430000,350000,190000,140000,120000,90000]);
  expect(amounts("2026-12-30")).toEqual([2200000,1900000,1400000,null]);
});

it("requires a live feed and protects against syndication and an unexpected overlap", () => {
  expect(() => supplementMasFeed([])).toThrow(/Too few/);
  const item = { dateIssued: "2026-12-30", title: "MAS imposes composition penalties on 3 financial institutions for AML/CFT breaches" };
  expect(isReviewedMasNotice(item)).toBe(true);
  expect(isReviewedMasNotice({ ...item, dateIssued: "2026-11-30" })).toBe(false);
  expect(isReviewedMasNotice({ ...item, title: "MAS reprimands another institution" })).toBe(false);
  const first = reviewedMasRecords()[0];
  const live = Array.from({length: 12}, (_, i) => ({
    ...first, contentHash: String(i), dateIssued: "2024-02-18", firmIndividual: "Example " + i,
  }));
  expect(() => supplementMasFeed([...live.slice(1), live[1]])).toThrow(/Too few/);
  expect(() => supplementMasFeed([...live, first])).toThrow(/overlaps/);
  expect(supplementMasFeed(live)).toHaveLength(31);
});
