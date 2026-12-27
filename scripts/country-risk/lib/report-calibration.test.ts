import { describe, expect, it } from "vitest";
import { buildCalibrationReport } from "../report-calibration.js";

describe("country-risk calibration report", () => {
  it("reports the all-country publication and sensitivity contract", async () => {
    const report = await buildCalibrationReport();
    expect(report.methodologyVersion).toBe("3.2.0");
    expect(report.allCountries).toMatchObject({
      total: 214,
      rankedEligible: 205,
      completeRanked: 191,
      provisionalCompositeRanked: 14,
      indicativeProxyUnranked: 9,
    });
    expect(report.allCountries.sensitivity).toMatchObject({
      onePillarRangeNotApplicable: 9,
      bandCrossingCount: 46,
      maxSpan: 0.7,
    });
    expect(report.allCountries.nearThresholdCounts).toEqual({
      // Near-threshold counts drift whenever the underlying evidence refreshes.
      // One country crossed into each of the 0.2 and 0.3 bands when #221
      // refreshed the FATF ratings, and again at the Oct 2026 plenary delistings (BG, CD, CI, MC); the shape of the distribution is unchanged.
      // Scores set by a minimum (RU, MC) sit on a threshold by rule and are left out.
      within0_1: 43,
      within0_2: 67,
      within0_3: 94,
    });
    expect(report.basel.status).toBe("not-loaded");
  });
});
