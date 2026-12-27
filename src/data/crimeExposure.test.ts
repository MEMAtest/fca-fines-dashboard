import { describe, expect, it } from "vitest";
import { getCountryByIso2 } from "./countries.js";
import { CRIME_EXPOSURE_RULE, getCrimeExposure, ratedCrimeExposureIso2 } from "./crimeExposure.js";

describe("crime exposure", () => {
  it("rates the 38 countries named at least five times, and only those", () => {
    const rated = ratedCrimeExposureIso2();
    expect(rated).toHaveLength(38);
    for (const iso2 of rated) {
      expect(getCountryByIso2(iso2), iso2).toBeDefined();
      expect(getCrimeExposure(iso2).level).not.toBe("not-rated");
    }
  });

  it("matches the published lists", () => {
    expect(getCrimeExposure("GB")).toMatchObject({ level: "high", scored: false });
    expect(getCrimeExposure("GB").facts).toEqual([
      "Ranked 8th out of 97 countries as a source of cybercrime (1st is the worst)",
      "Ranked 5th for cashing out and money laundering",
      "Ranked 9th for scams",
      "The 9th most common overseas destination for fraudulent wire payments reported to the FBI in 2025 (767 payments)",
    ]);
    expect(getCrimeExposure("FR").level).toBe("medium");
    // Top ten for scams or laundering alone is shown as a fact but is not a High.
    expect(getCrimeExposure("GH")).toMatchObject({ level: "medium", basis: expect.stringContaining("outside the top ten overall") });
    expect(CRIME_EXPOSURE_RULE).toContain("overall");
  });

  it("says when there is not enough information, and never calls that low", () => {
    for (const iso2 of ["PA", "HK", "CR", "KH"]) {
      const exposure = getCrimeExposure(iso2);
      expect(exposure.level).toBe("not-rated");
      expect(exposure.label).toBe("Not enough information");
      expect(exposure.basis).toContain("does not mean its exposure is low");
    }
    expect(getCrimeExposure("HK").facts).toHaveLength(1);
  });
});
