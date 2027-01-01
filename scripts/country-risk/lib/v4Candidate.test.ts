import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { COUNTRIES } from "../../../src/data/countries.js";
import { computeCountryRiskV3 } from "../../../src/data/countryRiskV3.js";
import { getFatfAssessment } from "../../../src/data/fatfAssessmentData.js";
import { assessmentTenths, financialReview, governanceTenths, reviewAssessment, reviewProfile, weightedTenths } from "./v4Candidate.js";

const asOf = new Date("2026-12-28T12:00:00Z");
const source = JSON.parse(readFileSync(new URL("../data/wgi-2025-review.json", import.meta.url), "utf8"));
const rows = COUNTRIES.map(c => reviewProfile(c, source.values[c.iso3], asOf));
const row = (iso: string) => rows.find(r => r.iso === iso)!;

describe("V4 candidate on the December evidence cut", () => {
  it("keeps corrections dated, non-mutating and idempotent", () => {
    for (const iso of ["BS","JM","MD"]) {
      const original = getFatfAssessment(iso)!;
      const { record, change } = reviewAssessment(original);
      expect(original.technicalCompliance[change!.key]).toBe(change!.from);
      expect(record!.technicalCompliance[change!.key]).toBe(change!.to);
      expect(reviewAssessment(record).change).toBeNull();
      expect(() => reviewAssessment({...original, ratingsDate:"2027-01"})).toThrow();
      expect(row(iso).holds).toContain("reconcile-rating-source");
    }
    expect(row("MD").assessment?.safeguards).toBe(28);
  });
  it("rounds once at each published precision", () => {
    expect(assessmentTenths(getFatfAssessment("RW"))?.safeguards).toBe(43);
    expect(assessmentTenths(undefined)).toBeNull();
    expect(weightedTenths(10, 10, 10)).toBe(10);
    expect(weightedTenths(10, 20, 10)).toBe(14);
    expect(weightedTenths(94, 26, 62)).toBe(64);
    expect(() => weightedTenths(101, 0, 5)).toThrow();
  });
  it("keeps stability weight when one non-stability dimension is absent", () => {
    expect(governanceTenths([100,100,100,100,0,100])).toBe(29);
    expect(governanceTenths([100,100,100,100,0,null])).toBe(29);
    expect(governanceTenths([100,100,100,100,null,100])).toBeNull();
    expect(governanceTenths([100,100,100,null,0,null])).toBeNull();
    expect(governanceTenths([100,100,100,100,NaN,100])).toBeNull();
    expect(governanceTenths([72.5,72.5,72.5,72.5,72.5,72.5])).toBe(28);
    expect(row("BM").governanceCount).toBe(5);
    expect(row("AI").governanceCount).toBe(5);
    for (const iso of ["CK","NU","JE","TW"]) expect(row(iso).governanceCount).toBe(6);
  });
  it("keeps transaction stress separate from a country rating", () => {
    expect(row("RU")).toMatchObject({ score: 7, ifRestrictionsApply: 8 });
    expect(row("CN")).toMatchObject({ score: 5.4, ifRestrictionsApply: null });
    const overlay = computeCountryRiskV3("RU", { asOf }).overlays.sanctions;
    const two = overlay.programs.filter(p => p.imposer !== "UK");
    expect(financialReview({ ...overlay, programs: [...two,...two] }, asOf).three).toBe(false);
    expect(financialReview({ ...overlay, coverageComplete: false }, asOf).three).toBe(false);
    expect(financialReview({ ...overlay, programs: overlay.programs.map(p => ({...p, tier:"targeted"})) }, asOf).three).toBe(false);
  });

  it("checks every profile and holds downgrades with high conflict exposure", () => {
    expect(new Set(rows.map(r => r.iso)).size).toBe(214);
    expect(rows.filter(r => r.score == null)).toHaveLength(23);
    expect(row("NG").score).toBe(6.4);
    expect(row("UA").score).toBe(4.9);
    expect(rows.filter(r => r.holds.includes("high-conflict-band-reduction")).map(r => r.iso).sort())
      .toEqual(["BF","ML","NE","NG","PK","UA"]);
    expect(rows.filter(r => r.holds.includes("verify-instrument-dates")).map(r => r.iso).sort())
      .toEqual(["BI","CD","GN","NE","SD"]);
    for (const r of rows) {
      if (r.score === null) expect(r.holds.length).toBeGreaterThan(0);
      else {
        expect(r.score).toBeGreaterThanOrEqual(r.minimum ?? 0);
        expect(r.score).toBeLessThanOrEqual(10);
      }
    }
  });
});
