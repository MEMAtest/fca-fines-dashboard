import { describe, expect, it } from "vitest";
import { pageCountries, buildCountryView } from "../../data/countryView.js";
import { indicatorsFor } from "./indicators.js";

describe("what stands behind each part of the score", () => {
  it("averages back to the published figure for every country", () => {
    for (const country of pageCountries()) {
      const { pillars } = buildCountryView(country).riskV3;
      for (const key of ["effectiveness", "safeguards"] as const) {
        const ratings = indicatorsFor(country.iso2, key).flatMap((group) => group.ratings);
        if (pillars[key].score === null) continue;
        expect(ratings, `${country.name} ${key}`).toHaveLength(key === "effectiveness" ? 11 : 40);
        const values = ratings.flatMap((item) => (item.risk === null ? [] : [item.risk]));
        const mean = values.reduce((sum, value) => sum + value, 0) / values.length;
        expect(Math.abs(mean - pillars[key].score!), `${country.name} ${key}`).toBeLessThanOrEqual(0.0501);
      }
    }
  });
  it("never shows a missing rating as low risk", () => {
    expect(indicatorsFor("IR", "effectiveness")).toEqual([]);
    for (const country of pageCountries()) {
      for (const group of indicatorsFor(country.iso2, "safeguards")) {
        for (const item of group.ratings) if (/^Not (rated|applicable)$/.test(item.rating)) expect(item.risk).toBeNull();
      }
    }
  });
});
