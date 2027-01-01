import { describe, expect, it } from "vitest";
import { buildCalibrationReport } from "../report-calibration.js";

describe("country-risk calibration report", () => {
  it("reports the all-country publication and sensitivity contract", async () => {
    const report = await buildCalibrationReport(undefined, new Date("2026-12-30"));
    expect(report.methodologyVersion).toBe("4.3.0");
    expect(report.completeProfileWeights).toEqual({ effectiveness: 0.35, safeguards: 0.3, governance: 0.25, stability: 0.1 });
    expect(report.allCountries).toMatchObject({
      total: 218,
      band: { low: 39, moderate: 75, high: 82, "very-high": 22 },
      rankedEligible: 202,
      completeRanked: 191,
      provisionalCompositeRanked: 11,
      indicativeProxyUnranked: 16,
    });
    expect(report.allCountries.sensitivity).toMatchObject({
      onePillarRangeNotApplicable: 16,
      bandCrossingCount: 40,
      maxSpan: 0.6,
    });
    expect(report.allCountries.nearThresholdCounts).toEqual({
      // Integer-tenths audit of the v4.3 snapshot, excluding five binding minimums.
      within0_1: 36,
      within0_2: 55,
      within0_3: 72,
    });
    expect(report.basel.status).toBe("not-loaded");
  });
});
