import { describe, expect, it } from "vitest";
import { buildCountryIndex, type CountryIndexEntry } from "../../data/countryView.js";
import { currentBandFor } from "../../data/countryRiskV3.js";
import { BANDS_ASCENDING, RISK_BANDS } from "../../components/risk/riskBands.js";
import { countCountries, matchesFilters, readFilters, sortEntries } from "./data.js";

const index = buildCountryIndex();

describe("country index helpers", () => {
  it("keeps band ranges in step with the scoring code", () => {
    for (const band of BANDS_ASCENDING) {
      const { min, max } = RISK_BANDS[band];
      expect(currentBandFor(min)).toBe(band);
      expect(currentBandFor(Math.min(10, max - 0.1))).toBe(band);
    }
  });

  it("counts every country once", () => {
    const counts = countCountries(index);
    expect(counts.total).toBe(index.length);
    expect(counts.complete + counts.partial + counts.unscored).toBe(counts.total);
    expect(BANDS_ASCENDING.reduce((sum, band) => sum + counts.bands[band], 0)).toBe(index.filter((e) => e.band).length);
  });

  it("filters by what the address asks for", () => {
    const filters = readFilters(new URLSearchParams("fatf=black"));
    const rows = index.filter((entry) => matchesFilters(entry, filters, true));
    expect(rows.length).toBe(countCountries(index).black);
  });

  it("never sorts a country without a score as the lowest risk", () => {
    const unscored = { ...index[0], score: null, band: null } as CountryIndexEntry;
    for (const sort of ["risk", "lower"] as const) {
      const sorted = sortEntries([unscored, ...index.slice(1, 4)], sort);
      expect(sorted[sorted.length - 1]).toBe(unscored);
    }
  });
});
