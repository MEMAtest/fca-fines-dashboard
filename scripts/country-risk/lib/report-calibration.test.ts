import { describe, expect, it } from "vitest";
import { buildCalibrationReport } from "../report-calibration.js";

describe("country-risk calibration report", () => {
  it("reports the all-country publication and sensitivity contract", async () => {
    const report = await buildCalibrationReport(undefined, new Date("2026-12-30"));
    expect(report.methodologyVersion).toBe("4.1.0");
    expect(report.completeProfileWeights).toEqual({ effectiveness: 0.4, safeguards: 0.3, governance: 0.2, stability: 0.1 });
    expect(report.allCountries).toMatchObject({
      total: 214,
      band: { low: 9, moderate: 86, high: 91, "very-high": 28 },
      rankedEligible: 205,
      completeRanked: 191,
      provisionalCompositeRanked: 14,
      indicativeProxyUnranked: 9,
    });
    expect(report.allCountries.sensitivity).toMatchObject({
      onePillarRangeNotApplicable: 9,
      bandCrossingCount: 44,
      maxSpan: 0.7,
    });
    expect(report.allCountries.nearThresholdCounts).toEqual({
      // Integer-tenths audit of the v4.1 snapshot, excluding five binding minimums.
      within0_1: 34,
      within0_2: 63,
      within0_3: 88,
    });
    expect(report.basel.status).toBe("not-loaded");
  });
});
