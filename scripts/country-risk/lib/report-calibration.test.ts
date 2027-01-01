import { describe, expect, it } from "vitest";
import { buildCalibrationReport } from "../report-calibration.js";

describe("country-risk calibration report", () => {
  it("reports the all-country publication and sensitivity contract", async () => {
    const report = await buildCalibrationReport(undefined, new Date("2026-12-30"));
    expect(report.methodologyVersion).toBe("4.2.0");
    expect(report.completeProfileWeights).toEqual({ effectiveness: 0.35, safeguards: 0.3, governance: 0.25, stability: 0.1 });
    expect(report.allCountries).toMatchObject({
      total: 214,
      band: { low: 39, moderate: 66, high: 86, "very-high": 23 },
      rankedEligible: 205,
      completeRanked: 191,
      provisionalCompositeRanked: 14,
      indicativeProxyUnranked: 9,
    });
    expect(report.allCountries.sensitivity).toMatchObject({
      onePillarRangeNotApplicable: 9,
      bandCrossingCount: 45,
      maxSpan: 0.6,
    });
    expect(report.allCountries.nearThresholdCounts).toEqual({
      // Integer-tenths audit of the v4.2 snapshot, excluding five binding minimums.
      within0_1: 39,
      within0_2: 60,
      within0_3: 78,
    });
    expect(report.basel.status).toBe("not-loaded");
  });
});
