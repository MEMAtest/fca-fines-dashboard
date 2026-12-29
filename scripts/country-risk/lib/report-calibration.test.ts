import { describe, expect, it } from "vitest";
import { buildCalibrationReport } from "../report-calibration.js";

describe("country-risk calibration report", () => {
  it("reports the all-country publication and sensitivity contract", async () => {
    const report = await buildCalibrationReport();
    expect(report.methodologyVersion).toBe("4.0.0");
    expect(report.allCountries).toMatchObject({
      total: 214,
      rankedEligible: 205,
      completeRanked: 191,
      provisionalCompositeRanked: 14,
      indicativeProxyUnranked: 9,
    });
    expect(report.allCountries.sensitivity).toMatchObject({
      onePillarRangeNotApplicable: 9,
      bandCrossingCount: 50,
      maxSpan: 0.7,
    });
    expect(report.allCountries.nearThresholdCounts).toEqual({
      // Integer-tenths audit of the launch snapshot, excluding four binding minimums.
      within0_1: 41,
      within0_2: 71,
      within0_3: 89,
    });
    expect(report.basel.status).toBe("not-loaded");
  });
});
