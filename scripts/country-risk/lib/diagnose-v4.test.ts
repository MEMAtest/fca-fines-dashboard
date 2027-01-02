import { describe, expect, it } from "vitest";
import { computeCountryRiskV3 } from "../../../src/data/countryRiskV3.js";
import { pageCountries } from "../../../src/data/countryView.js";
import { reviewRoute } from "../../../src/data/countrySanctionsReview.js";
import { incomeForAudit } from "./incomeGroupsFY27.js";
import { compareWeights, diagnose, reviewAge } from "../diagnose-v4.js";
import { DATES_TO_CHECK, RECORD_MOMENT } from "../../../src/test/recordMoment.js";

// The scope review follows the programme snapshot and must not be backdated. The weekly update replaces that
// snapshot and then runs this file, so the day is taken from the snapshot, never fixed.
const asOf = RECORD_MOMENT;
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
      minimum: 8, baseline: { underlying: 4.5, score: 8 },
      experiment: { underlying: 4.3, score: 8, floorApplied: true },
      sensitivity: { low: 8, high: 8, crossesBand: false },
    });
    expect(result.underlyingScore).toBe(4.5);
    const beforeReview = new Date("2026-12-28");
    expect(computeCountryRiskV3("RU", { asOf: beforeReview }).minimumScore?.value).toBe(7);
    // While one of Russia's recorded end dates is out, the route asks for the dates to be checked instead.
    expect(reviewRoute(result.overlays.sanctions, asOf)).toMatchObject(DATES_TO_CHECK.includes("RU")
      ? { route: "verify-instrument-dates" }
      : { route: "multi-authority-sector-review", broadAuthorities: ["EU", "OFAC", "UK"] });
  });

  it("can activate a previously non-binding minimum and excludes incomplete profiles", () => {
    const result = computeCountryRiskV3("NG", { asOf });
    expect(compareWeights({ ...result, status: "provisional" })).toBeNull();
    expect(compareWeights({ ...result, pillars: {
      ...result.pillars, stability: { ...result.pillars.stability, score: null },
    } })).toBeNull();
    expect(compareWeights({ ...result, minimumScore: {
      value: 7, applied: false, reason: "fixture", checkedAt: "2026-12-27", sourceUrl: "https://example.org",
    } })?.experiment).toEqual({ underlying: 6.2, score: 7, floorApplied: true });
  });

  it("matches all 12 directed five-point transfers for every comparable profile", () => {
    let comparable = 0;
    for (const { iso2 } of pageCountries()) {
      const result = computeCountryRiskV3(iso2, { asOf });
      const comparison = compareWeights(result);
      if (!comparison) continue;
      comparable++;
      const { effectiveness, safeguards, governance, stability } = result.pillars;
      const inputs = [effectiveness, safeguards, governance, stability].map(p => Math.round(p.score! * 10));
      const scores: number[] = [];
      for (let donor = 0; donor < 4; donor++) {
        for (let recipient = 0; recipient < 4; recipient++) {
          if (donor === recipient) continue;
          const weights = [40, 35, 15, 10];
          weights[donor] -= 5;
          weights[recipient] += 5;
          const sum = weights.reduce((total, pct, i) => total + pct * inputs[i], 0);
          scores.push(Math.max(result.minimumScore?.value ?? 0, Math.floor((sum + 50) / 100) / 10));
        }
      }
      expect(comparison.sensitivity, iso2).toMatchObject({ low: Math.min(...scores), high: Math.max(...scores) });
    }
    expect(comparable).toBe(191);
  });

  it("reconciles denominators and measures sensitivity without changing the source score", () => {
    const { global, regions, examples, baselineVersion, baselineWeights, weights } = diagnose(asOf);
    expect(baselineVersion).toBe("4.3.0");
    expect(baselineWeights).toEqual({ effectiveness: 35, safeguards: 30, governance: 25, stability: 10 });
    expect(weights).toEqual({ effectiveness: 40, safeguards: 35, governance: 15, stability: 10 });
    expect(global).toMatchObject({ compared: 191, excluded: 27, changedBand: 13, sensitiveBand: 53 });
    expect(global.profiles).toBe(global.compared + global.excluded);
    expect(Object.values(regions).reduce((sum, x) => sum + x.compared, 0)).toBe(global.compared);
    expect(Object.values(global.routesAllProfiles).reduce((sum, x) => sum + x, 0)).toBe(global.profiles);
    expect(examples.find(r => r.iso2 === "NG")).toMatchObject({
      comparison: {
        baseline: { score: 6.2 }, experiment: { score: 6.2 },
        sensitivity: { low: 5.9, high: 6.6, crossesBand: false },
      },
      review: { route: "no-direct-programme-identified" },
    });
    expect(examples.find(r => r.iso2 === "SZ")?.comparison).toMatchObject({
      inputs: { effectiveness: 10, safeguards: 3.7, governance: 6.2, stability: 4.4 },
      baseline: { score: 6.6 }, experiment: { score: 6.7 }, sensitivity: { low: 6.4, high: 7, crossesBand: true },
    });
    expect(examples.find(r => r.iso2 === "BY")?.comparison).toMatchObject({
      minimum: 7, baseline: { underlying: 4.7, score: 7 }, experiment: { underlying: 4.5, score: 7 },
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
