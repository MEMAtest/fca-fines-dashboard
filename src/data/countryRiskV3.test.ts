import { describe, expect, it } from "vitest";
import type { FatfAssessmentRecord } from "./fatfAssessmentData.js";
import { pageCountries } from "./countryView.js";
import {
  beneficialOwnershipRisk,
  computeCountryRiskV3,
  currentBandFor,
  fatfEffectivenessRisk,
  fatfSafeguardsRisk,
  governanceSafeguardsRisk,
} from "./countryRiskV3.js";

const assessment: FatfAssessmentRecord = {
  iso2: "GB",
  country: "United Kingdom",
  methodology: "2013",
  assessmentDate: "2024-01-01",
  effectiveness: Object.fromEntries(Array.from({ length: 11 }, (_, index) => [
    `IO${index + 1}`,
    index % 2 ? "SE" : "LE",
  ])),
  technicalCompliance: Object.fromEntries(Array.from({ length: 40 }, (_, index) => [
    `R${index + 1}`,
    index % 4 === 0 ? "C" : "PC",
  ])),
};

describe("country risk v4.2", () => {
  it("assigns the published boundaries independently of the treatment policy", () => {
    expect([3.7, 3.8, 4.9, 5, 6.9, 7].map(x => currentBandFor(x)))
      .toEqual(["low", "moderate", "moderate", "high", "high", "very-high"]);
    expect(currentBandFor(3.7, true)).toBe("moderate");
    expect(computeCountryRiskV3("CY", { asOf: new Date("2027-01-01") }).sensitivity)
      .toMatchObject({ nearThreshold: true, nearestThreshold: 3.8 });
  });
  const asOf = new Date("2026-12-30T00:00:00Z");

  it("counts political stability only once and keeps other governance inputs independent", () => {
    const rate = (pv: number) => computeCountryRiskV3("GB", {
      asOf, assessment, governance: { cc: 80, rl: 80, rq: 80, ge: 80, va: 80, pv },
    });
    const stable = rate(100);
    const unstable = rate(0);
    expect(stable.pillars.governance).toMatchObject({ score: 2, appliedWeight: 0.25, evidenceCount: 5 });
    expect(unstable.pillars.governance).toEqual(stable.pillars.governance);
    expect(stable.pillars.stability).toMatchObject({ score: 0, appliedWeight: 0.1, contribution: 0 });
    expect(unstable.pillars.stability).toMatchObject({ score: 10, appliedWeight: 0.1, contribution: 1 });
    expect([stable.score, unstable.score]).toEqual([4.5, 5.5]);
  });

  it("uses full evaluation month for the five-year test, not the date of a technical follow-up", () => {
    const rate = (month: string) => computeCountryRiskV3("GB", {
      asOf, assessment: { ...assessment, assessmentDate: month, ratingsDate: "2026-11" },
      governance: { cc: 80, rl: 80, rq: 80, ge: 80, va: 80, pv: 80 },
    });
    const younger = rate("2022-01");
    const older = rate("2021-12");
    expect(younger.sensitivity.assessmentAge).toBeUndefined();
    expect(older.sensitivity.assessmentAge).toEqual({ months: 60, fullAssessment: "2021-12", bandSensitive: true });
    expect(older.score).toBe(younger.score);
    expect(older.band).toBe(younger.band);
  });

  it("reconciles age sensitivity across all 214, respecting minimums and provisional scores", () => {
    const rows = pageCountries().map(({ iso2, region }) => ({ region, ...computeCountryRiskV3(iso2, { asOf }) }));
    expect(rows).toHaveLength(214);
    const aged = rows.filter(r => r.sensitivity.assessmentAge);
    expect(aged).toHaveLength(103);
    expect(aged.every(r => r.status === "complete")).toBe(true);
    expect(aged.filter(r => r.region === "Africa")).toHaveLength(26);
    const sensitive = aged.filter(r => r.sensitivity.assessmentAge?.bandSensitive);
    expect(sensitive).toHaveLength(38);
    expect(sensitive.filter(r => r.region === "Africa").map(r => r.iso2).sort())
      .toEqual(["BW", "EG", "GH", "MA", "MW", "SC", "ZA", "ZM"]);
    expect(aged.find(r => r.iso2 === "BY")?.sensitivity.assessmentAge?.bandSensitive).toBe(false);
    expect(aged.some(r => r.iso2 === "SZ")).toBe(false);
  });

  it.each([
    ["AR", 4.84, 4.8, "moderate"], ["AZ", 4.905, 4.9, "moderate"], ["CO", 4.9, 4.9, "moderate"],
    ["GE", 4.85, 4.9, "moderate"], ["ZM", 4.89, 4.9, "moderate"], ["LA", 6.8, 6.8, "high"],
    ["TO", 6.68, 6.7, "high"],
  ] as const)("rounds %s to the nearest tenth before assigning the band", (iso, raw, score, band) => {
    const result = computeCountryRiskV3(iso, { asOf });
    const total = Object.values(result.pillars).reduce((sum, p) => sum + (p.contribution ?? 0), 0);
    expect(total).toBeCloseTo(raw, 6);
    expect(result).toMatchObject({ underlyingScore: score, score, band });
  });

  it("uses all eleven FATF effectiveness outcomes", () => {
    expect(fatfEffectivenessRisk(assessment)).toMatchObject({ score: 7, evidenceCount: 11 });
    expect(fatfEffectivenessRisk({ ...assessment, effectiveness: { IO1: "LE" } })).toMatchObject({ score: null, evidenceCount: 1 });
  });

  it("requires every technical recommendation but excludes explicit NA ratings", () => {
    expect(fatfSafeguardsRisk(assessment)).toMatchObject({ score: 5, evidenceCount: 40 });
    expect(fatfSafeguardsRisk({ ...assessment, technicalCompliance: { ...assessment.technicalCompliance, R40: undefined }, technicalNotApplicable: ["R40"] })).toMatchObject({ score: 5, evidenceCount: 40 });
    expect(fatfSafeguardsRisk({ ...assessment, technicalCompliance: { ...assessment.technicalCompliance, R40: undefined } })).toMatchObject({ score: null, evidenceCount: 39 });
  });

  it("derives beneficial ownership as 80% FATF + 20% register access", () => {
    const weak = {
      ...assessment,
      effectiveness: { ...assessment.effectiveness, IO5: "LE" as const },
      technicalCompliance: { ...assessment.technicalCompliance, R24: "NC" as const, R25: "PC" as const },
    };
    // The FATF half is unchanged: 60% IO5 + 20% R24 + 20% R25 = 9.3.
    expect(beneficialOwnershipRisk(weak, "ZZ")).toMatchObject({
      effectiveness: 10,
      companies: 10,
      trustsAndArrangements: 6.67,
      // ZZ has no register in the snapshot, so absence scores 9.0. The FATF
      // half is carried unrounded: 9.334 x 0.8 + 9.0 x 0.2 = 9.267 -> 9.3.
      score: 9.3,
      evidenceCount: 3,
    });
    // The United Kingdom runs a whole-economy register a firm can read, which
    // pulls the same FATF ratings down: 9.334 x 0.8 + 2.0 x 0.2 = 7.867 -> 7.9.
    const gb = beneficialOwnershipRisk(weak, "GB");
    expect(gb.score).toBe(7.9);
    expect(gb.register.tier).toBe("cdd-accessible");
    expect(gb.formula).toBe("80% FATF (60% IO5 + 20% R24 + 20% R25) + 20% register access");
  });

  it("uses inverted WGI dimensions and withholds governance below five of six", () => {
    expect(governanceSafeguardsRisk({ cc: 80, rl: 80, rq: 80, ge: 80, pv: 80, va: 80 })).toEqual({ score: 2, evidenceCount: 6 });
    // Five of six now scores. Exactly three jurisdictions sit here — Bermuda,
    // Anguilla and US Virgin Islands, each missing only Voice and
    // Accountability — and none has between one and four dimensions, so this
    // threshold admits those three and nothing else. Requiring all six dropped
    // US Virgin Islands from the site entirely over one absent series.
    expect(governanceSafeguardsRisk({ cc: 80, rl: 80, rq: 80, ge: 80, pv: 80 })).toEqual({ score: 2, evidenceCount: 5 });
    expect(governanceSafeguardsRisk({ cc: 80, rl: 80, rq: 80, ge: 80 })).toEqual({ score: null, evidenceCount: 4 });
    expect(governanceSafeguardsRisk(undefined)).toEqual({ score: null, evidenceCount: 0 });
  });

  it("rebalances two available pillars and suppresses a provisional Low band", () => {
    const result = computeCountryRiskV3("GB", {
      assessment,
      governance: {},
      sanctionsCoverageComplete: false,
      sourceStates: { aml: "current", governance: "unavailable", fatfLists: "current", sanctions: "review-required" },
      asOf: new Date("2026-01-01T00:00:00Z"),
    });
    expect(result.status).toBe("provisional");
    expect(result.score).not.toBeNull();
    expect(result.pillars.effectiveness.appliedWeight).toBeCloseTo(0.6923, 4);
    expect(result.pillars.safeguards.appliedWeight).toBeCloseTo(0.3077, 4);
    expect(result.pillars.governance.score).toBeNull();
    expect(result.pillars.stability).toMatchObject({ score: null, contribution: null, appliedWeight: 0 });
  });

  it("keeps non-binding sanctions and FATF listing overlays separate from the four weighted inputs", () => {
    const base = computeCountryRiskV3("GB", {
      assessment,
      governance: { cc: 80, rl: 80, rq: 80, ge: 80, pv: 80, va: 80 },
      sanctionsCoverageComplete: true,
      sourceStates: { aml: "current", governance: "current", fatfLists: "current", sanctions: "current" },
      asOf: new Date("2026-01-01T00:00:00Z"),
    });
    const listed = computeCountryRiskV3("VE", { asOf: new Date("2026-08-20T00:00:00Z") });
    expect(base.score).toBe(4.7);
    expect(listed.score).toBe(7.8);
    expect(listed.score).toBe(listed.underlyingScore);
    expect(listed.overlays.fatf.treatment).toBe("increased-monitoring");
    expect(listed.overlays.sanctions.highestTier).toBe("sectoral");
    // arithmetic is the readable equation only, built from pillar labels; the
    // overlay/substitute caveat now lives in the surrounding explanatory text,
    // not the equation string itself.
    expect(listed.arithmetic).not.toContain("sanctions and FATF listing are overlays");
    expect(listed.arithmetic).toMatch(/AML\/CFT effectiveness|FATF listing status|Governance and institutions|Technical compliance/);
    expect(listed.arithmetic).toContain(` = ${listed.score}`);
  });

  it("marks missing sanctions as unavailable rather than treating absence as no programme", () => {
    const result = computeCountryRiskV3("GB", {
      assessment,
      governance: { cc: 80, rl: 80, rq: 80, ge: 80, pv: 80, va: 80 },
      sanctionsCoverageComplete: false,
      sourceStates: { aml: "current", governance: "current", fatfLists: "current", sanctions: "review-required" },
    });
    expect(result.sanctionsCoverageComplete).toBe(false);
    expect(result.overlays.sanctions.treatment).toBe("unavailable");
    expect(result.limitingReasons).toContain("Sanctions overlay coverage is not complete; no absence is assumed");
  });

  it("publishes Libya from its sole WGI pillar, flagged as indicative", () => {
    // This test previously asserted the opposite: status "insufficient-data",
    // a null score, every appliedWeight zero. That was a deliberate rule — one
    // pillar is evidence, not a composite, so do not normalise it to 100%.
    //
    // It was changed on purpose. Withholding a number for Libya, Somalia,
    // Sudan and twelve others meant the platform said "not enough information"
    // about some of the highest-risk jurisdictions on earth while holding a
    // clear governance reading for every one of them. The score is now
    // published and the thinness of the evidence is disclosed instead of the
    // score being suppressed: status provisional, confidence low, and an
    // explicit limiting reason.
    //
    // The invariant that actually mattered still holds and is asserted below:
    // missing evidence is never scored as zero.
    const result = computeCountryRiskV3("LY", { asOf: new Date("2026-08-20T00:00:00Z") });
    expect(result.status).toBe("provisional");
    expect(result.resultKind).toBe("indicative-governance-proxy");
    expect(result.score).toBe(7.3);
    expect(result.confidence).toBe("low");
    expect(result.pillars.governance.score).toBe(7.3);
    expect(result.pillars.governance.appliedWeight).toBe(1);
    expect(result.limitingReasons).toContain(
      "Only one line of evidence is available, so the score is indicative rather than a composite",
    );
    // Missing pillars contribute nothing — they are not read as zero risk.
    expect(result.pillars.effectiveness.score).toBeNull();
    expect(result.pillars.effectiveness.contribution).toBeNull();
    expect(result.pillars.safeguards.score).toBeNull();
    expect(result.pillars.safeguards.contribution).toBeNull();
  });

  it("publishes sensitivity and near-threshold metadata without changing the score", () => {
    const result = computeCountryRiskV3("GB", {
      assessment,
      governance: { cc: 80, rl: 80, rq: 80, ge: 80, pv: 80, va: 80 },
      sourceStates: { aml: "current", governance: "current", fatfLists: "current", sanctions: "current" },
      asOf: new Date("2026-01-01T00:00:00Z"),
    });
    expect(result.resultKind).toBe("complete");
    expect(result.sensitivity.scoreRange).not.toBeNull();
    expect(result.sensitivity.scoreRange?.low).toBeLessThanOrEqual(result.score!);
    expect(result.sensitivity.scoreRange?.high).toBeGreaterThanOrEqual(result.score!);
    expect(result.sensitivity.nearThreshold).toBe(false);
  });

  it("does not publish a degenerate sensitivity range for a one-pillar proxy", () => {
    const result = computeCountryRiskV3("LY", { asOf: new Date("2026-08-20T00:00:00Z") });
    expect(result.resultKind).toBe("indicative-governance-proxy");
    expect(result.sensitivity.scoreRange).toBeNull();
    expect(result.sensitivity.maxWeightShift).toBe(0);
  });

  it("exposes the ICRG substitute as a visible score input where no MER exists", () => {
    const result = computeCountryRiskV3("IR", { asOf: new Date("2026-08-20T00:00:00Z") });
    expect(result.pillars.icrg).toMatchObject({ score: 9.5, appliedWeight: 0.65, contribution: 6.2 });
  });
});
