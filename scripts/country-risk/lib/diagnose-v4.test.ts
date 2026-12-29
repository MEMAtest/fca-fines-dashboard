import { describe, expect, it } from "vitest";
import { computeCountryRiskV3 } from "../../../src/data/countryRiskV3.js";
import { SANCTIONS_APPROVED_SNAPSHOT } from "../../../src/data/sanctionsApprovedData.js";
import { reviewRoute } from "../../../src/data/countrySanctionsReview.js";
import { incomeForAudit } from "./incomeGroupsFY27.js";
import { compareWeights, diagnose, reviewAge } from "../diagnose-v4.js";

const asOf = new Date(SANCTIONS_APPROVED_SNAPSHOT.effectiveAt ?? "2026-12-27");
const covered = { coverageComplete: true, sourceState: "current" } as const;
const eu = {
  imposer: "EU", tier: "sectoral", legalStatus: "active", relationship: "direct-country-exposure",
  legalEffectiveFrom: null, legalEffectiveTo: null,
} as const;

describe("offline v4 weight diagnostics", () => {
  it("groups results by assessment vintage and income without attributing a parent’s income", () => {
    expect(incomeForAudit("NGA")).toBe("LMC");
    expect(incomeForAudit("JEY")).toBe("unclassified");
    expect(reviewAge("2021-12", new Date("2026-12-01"))).toBe("fiveYearsOrOlder");
    expect(reviewAge("2022-01", new Date("2026-12-01"))).toBe("underFiveYears");
    expect(reviewAge("2030-12", asOf)).toBe("unknown");
    expect(reviewAge(undefined, asOf)).toBe("unknown");
    const { incomeAudit, global } = diagnose(asOf);
    const groups = Object.values(incomeAudit.groups);
    for (const field of ["profiles", "compared", "excluded", "changedBand"] as const) {
      expect(groups.reduce((n, row) => n + row[field], 0)).toBe(global[field]);
      for (const group of groups) {
        expect(Object.values(group.byAge).reduce((n, row) => n + row[field], 0)).toBe(group[field]);
      }
    }
  });

  it("keeps the existing floor separate from both weighted results", () => {
    const result = computeCountryRiskV3("RU", { asOf });
    const comparison = compareWeights(result);
    expect(comparison).toMatchObject({
      minimum: 7, baseline: { underlying: 4.5, score: 7 },
      experiment: { underlying: 4.3, score: 7, floorApplied: true },
      sensitivity: { low: 7, high: 7, crossesBand: false },
    });
    expect(result.underlyingScore).toBe(4.5);
    expect(reviewRoute(result.overlays.sanctions, asOf)).toMatchObject({
      route: "multi-authority-sector-review", broadAuthorities: ["EU", "OFAC", "UK"],
    });
  });

  it("can activate a previously non-binding minimum and excludes incomplete profiles", () => {
    const result = computeCountryRiskV3("NG", { asOf });
    expect(compareWeights({ ...result, status: "provisional" })).toBeNull();
    expect(compareWeights({ ...result, minimumScore: {
      value: 7, applied: false, reason: "fixture", checkedAt: "2026-12-27", sourceUrl: "https://example.org",
    } })?.experiment).toEqual({ underlying: 6.2, score: 7, floorApplied: true });
  });

  it("reconciles denominators and measures sensitivity without changing the source score", () => {
    const { global, regions, examples } = diagnose(asOf);
    expect(global.profiles).toBe(global.compared + global.excluded);
    expect(Object.values(regions).reduce((sum, x) => sum + x.compared, 0)).toBe(global.compared);
    expect(Object.values(global.routesAllProfiles).reduce((sum, x) => sum + x, 0)).toBe(global.profiles);
    expect(examples.find(r => r.iso2 === "NG")).toMatchObject({
      comparison: {
        baseline: { score: 6.7 }, experiment: { score: 6.2 },
        sensitivity: { low: 5.9, high: 6.6, crossesBand: false },
      },
      review: { route: "no-direct-programme-identified" },
    });
    expect(examples.find(r => r.iso2 === "SZ")?.comparison).toMatchObject({
      experiment: { score: 6.8 }, sensitivity: { low: 6.5, high: 7.1, crossesBand: true },
    });
  });
});

describe("country sanctions review prompts", () => {
  it("does not count duplicates, UN, inactive, indirect or targeted measures as additional broad authorities", () => {
    const result = reviewRoute({ ...covered, programs: [
      eu, eu, { ...eu, imposer: "UN" }, { ...eu, imposer: "UK", tier: "targeted" },
      { ...eu, imposer: "UK", legalStatus: "terminated" },
      { ...eu, imposer: "OFAC", relationship: "situation-related" },
    ] }, asOf);
    expect(result).toEqual({ route: "sector-review", broadAuthorities: ["EU"], targetedProgramme: true });
  });

  it("distinguishes targeted and comprehensive programmes, including mixed cases", () => {
    expect(reviewRoute({ ...covered, programs: [{ ...eu, tier: "targeted" }] }, asOf).route)
      .toBe("targeted-programme-review");
    expect(reviewRoute({ ...covered, programs: [eu, { ...eu, imposer: "UK", tier: "comprehensive" }] }, asOf).route)
      .toBe("comprehensive-review");
  });

  it("never interprets gaps or stale coverage as absence of programmes", () => {
    for (const result of [
      reviewRoute({ ...covered, coverageComplete: false, programs: [] }, asOf),
      reviewRoute({ ...covered, sourceState: "stale", programs: [] }, asOf),
      reviewRoute({ ...covered, programs: [{ ...eu, legalStatus: "unknown" }] }, asOf),
    ]) {
      expect(result).toEqual({ route: "verify-coverage", broadAuthorities: null, targetedProgramme: null });
    }
  });

  it("flags conflicting dates without inferring that restrictions have ended", () => {
    const programmes = { ...covered, programs: [{ ...eu, legalEffectiveFrom: "2025-01-01", legalEffectiveTo: "2026-10-01" }] };
    expect(reviewRoute(programmes, new Date("2024-12-30")).route).toBe("verify-instrument-dates");
    expect(reviewRoute(programmes, new Date("2026-10-02")).route).toBe("verify-instrument-dates");
    expect(reviewRoute(programmes, new Date("2026-06-30")).route).toBe("sector-review");
  });
});
