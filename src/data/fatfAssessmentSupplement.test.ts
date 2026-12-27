import { buildCountryRiskPublicSurface, freshnessDates } from "./countryRiskSurface.js";
import { buildCountryChanges } from "./countryChanges.js";
import { describe, expect, it } from "vitest";
import { FATF_ASSESSMENT_RECORDS, type FatfAssessmentRecord } from "./fatfAssessmentData.js";
import { applyFatfSupplement, FATF_ASSESSMENT_SUPPLEMENT, FATF_RERATINGS, fatfReratingFor, fatfSupplementFor } from "./fatfAssessmentSupplement.js";

const counts = (ratings: object) => Object.values(ratings).reduce<Record<string, number>>((all, rating) => ({ ...all, [rating]: (all[rating] ?? 0) + 1 }), {});
const entry = (iso2: string) => FATF_ASSESSMENT_SUPPLEMENT.find(({ record }) => record.iso2 === iso2)!.record;

describe("FATF evaluations newer than the ratings workbook", () => {
  it("holds every rating, matching the totals in the published reports", () => {
    for (const { record } of FATF_ASSESSMENT_SUPPLEMENT) {
      expect(Object.keys(record.effectiveness)).toHaveLength(11);
      expect(Object.keys(record.technicalCompliance)).toHaveLength(40 - (record.technicalNotApplicable?.length ?? 0));
    }
    expect(counts(entry("BI").technicalCompliance)).toEqual({ C: 3, LC: 3, PC: 24, NC: 9 });
    expect(counts(entry("BI").effectiveness)).toEqual({ LE: 11 });
    expect(counts(entry("US").technicalCompliance)).toEqual({ C: 7, LC: 23, PC: 7, NC: 3 });
    expect(counts(entry("US").effectiveness)).toEqual({ HE: 4, SE: 5, LE: 2 });
    expect(counts(entry("MX").technicalCompliance)).toEqual({ C: 7, LC: 20, PC: 13 });
    expect(counts(entry("MX").effectiveness)).toEqual({ SE: 3, ME: 4, LE: 4 });
  });

  it("is what the site publishes, unless the workbook has caught up", () => {
    const published = new Map(Object.entries(FATF_ASSESSMENT_RECORDS));
    expect(applyFatfSupplement(published)).toEqual(published);
    for (const { record } of FATF_ASSESSMENT_SUPPLEMENT) expect(FATF_ASSESSMENT_RECORDS[record.iso2].methodology).toBe("2022");
  });

  it("replaces an older evaluation but gives way to the workbook once it is as recent", () => {
    const old: FatfAssessmentRecord = { ...entry("US"), methodology: "2013", assessmentDate: "2016-12", ratingsDate: "2024-03" };
    expect(applyFatfSupplement(new Map([["US", old]])).get("US")).toBe(entry("US"));
    const caughtUp: FatfAssessmentRecord = { ...entry("US"), ratingsDate: "2027-02" };
    expect(applyFatfSupplement(new Map([["US", caughtUp]])).get("US")).toBe(caughtUp);
  });

  it("shows the report, not the workbook, as the source for these countries only", () => {
    const evidence = (iso2: string) => buildCountryRiskPublicSurface(iso2).freshness.find((item) => item.id === "fatf-assessment")!;
    expect(evidence("US").sourceUrl).toContain("us-mer-2026.pdf");
    expect(freshnessDates(evidence("US"))).toEqual(["Data 2026-12-01", "evaluation 2026-12"]);
    expect(evidence("GB").sourceUrl).toContain("Assessment-ratings");
    expect(freshnessDates(evidence("GB")).join(" ")).toContain("follow-up");
  });

  it("lists each new evaluation on the changes page", () => {
    const events = buildCountryChanges().filter((event) => event.kind === "evaluation");
    expect(events.map(({ iso2 }) => iso2).sort()).toEqual(["AI", "BI", "KN", "MX", "SL", "SZ", "US", "ZM"]);
    expect(events.every((event) => event.date === "2026-12-27")).toBe(true);
    expect(events.find((event) => event.iso2 === "ZM")!.detail).toBe("A follow-up report published in December 2026 raised its ratings on Recommendations 24, 26 and 28.");
    expect(events.find((event) => event.iso2 === "US")!.detail).toContain("published on 1 December 2026, assessors rated 9 of 11 effectiveness outcomes high or substantial and 2 low");
  });

  it("changes only the ratings a follow-up report changed, and gives way to a newer workbook", () => {
    const order = ["NC", "PC", "LC", "C"];
    for (const { iso2, ratingsDate, reratings } of FATF_RERATINGS) {
      const published = FATF_ASSESSMENT_RECORDS[iso2];
      const older: FatfAssessmentRecord = { ...published, ratingsDate: "2026-01", technicalCompliance: { ...published.technicalCompliance, ...Object.fromEntries(Object.keys(reratings).map((key) => [key, "PC"])) } };
      expect(applyFatfSupplement(new Map([[iso2, older]])).get(iso2)).toEqual(published);
      for (const rating of Object.values(reratings)) expect(order.indexOf(rating ?? "")).toBeGreaterThan(order.indexOf("PC"));
      const newer: FatfAssessmentRecord = { ...older, ratingsDate: "2027-05" };
      expect(newer.ratingsDate! > ratingsDate && applyFatfSupplement(new Map([[iso2, newer]])).get(iso2)).toBe(newer);
    }
    // The follow-up's table prints LC here, but its 2023 report raised it to C.
    expect(FATF_ASSESSMENT_RECORDS.ZM.technicalCompliance.R16).toBe("C");
  });

  it("cites a follow-up report only for the ratings it contains", () => {
    for (const { iso2 } of FATF_RERATINGS) {
      expect(fatfReratingFor(FATF_ASSESSMENT_RECORDS[iso2])?.iso2).toBe(iso2);
      expect(fatfSupplementFor(FATF_ASSESSMENT_RECORDS[iso2])).toBeUndefined();
    }
    expect(fatfSupplementFor(FATF_ASSESSMENT_RECORDS.BI)?.sourcePage).toBe(6);
  });
});
