import { describe, expect, it } from "vitest";
import { bandFor } from "../../data/countryRiskScore.js";
import { RISK_BANDS } from "./riskBands.js";

describe("risk bands", () => {
  it("shows the same band edges the scoring code uses", () => {
    for (let tenth = 0; tenth <= 100; tenth += 1) {
      const score = tenth / 10;
      const band = RISK_BANDS[bandFor(score)];
      expect(score).toBeGreaterThanOrEqual(band.min);
      expect(score).toBeLessThanOrEqual(band.max);
    }
  });
});
