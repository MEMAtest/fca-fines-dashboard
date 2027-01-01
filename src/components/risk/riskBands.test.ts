import { describe, expect, it } from "vitest";
import { currentBandFor } from "../../data/countryRiskV3.js";
import { RISK_BANDS } from "./riskBands.js";

describe("risk bands", () => {
  it("shows the same band edges the scoring code uses", () => {
    for (let tenth = 0; tenth <= 100; tenth += 1) {
      const score = tenth / 10;
      const band = RISK_BANDS[currentBandFor(score)];
      expect(score).toBeGreaterThanOrEqual(band.min);
      if (score < 10) expect(score).toBeLessThan(band.max);
      else expect(score).toBe(band.max);
      const [start, end] = band.range.split(" to ").map(Number);
      expect(score).toBeGreaterThanOrEqual(start);
      expect(score).toBeLessThanOrEqual(end);
    }
  });
});
