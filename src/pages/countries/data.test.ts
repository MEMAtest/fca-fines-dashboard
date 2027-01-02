import { describe, expect, it } from "vitest";
import { COUNTRIES, FORMER_OFFSHORE_IFC, isTerritory } from "../../data/countries.js";
import { computeCountryRiskV3, currentBandFor } from "../../data/countryRiskV3.js";
import { readerLimitingReason } from "../../data/countryRiskV3Presentation.js";
import { buildCountryIndex, type CountryIndexEntry } from "../../data/countryView.js";
import { BANDS_ASCENDING, RISK_BANDS } from "../../components/risk/riskBands.js";
import { countCountries, matchesFilters, readFilters, sortEntries, upgradeFilterParams } from "./data.js";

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

  it("filters arms embargoes apart from sector-wide sanctions", () => {
    const shown = (query: string) => index.filter((entry) => matchesFilters(entry, readFilters(new URLSearchParams(query)), true)).map((entry) => entry.country.iso2);
    const arms = shown("sanctions=arms-embargo");
    expect(arms).toEqual(expect.arrayContaining(["CN", "LB", "ZW"]));
    const sectoral = shown("sanctions=sectoral");
    expect(sectoral).toContain("BY");
    expect(sectoral.filter((code) => arms.includes(code))).toEqual([]);
    // An old claims rule is not sanctions: Serbia and Montenegro are found under "None".
    expect(shown("sanctions=none")).toEqual(expect.arrayContaining(["RS", "ME", "GB"]));
    // Every country is in exactly one group.
    const groups = ["comprehensive", "sectoral", "arms-embargo", "targeted", "none"].map((group) => shown(`sanctions=${group}`));
    expect(groups.flat().sort()).toEqual(index.map((entry) => entry.country.iso2).sort());
  });

  it("never sorts a country without a score as the lowest risk", () => {
    const unscored = { ...index[0], score: null, band: null } as CountryIndexEntry;
    for (const sort of ["risk", "lower"] as const) {
      const sorted = sortEntries([unscored, ...index.slice(1, 4)], sort);
      expect(sorted[sorted.length - 1]).toBe(unscored);
    }
  });
});

describe("the former offshore group", () => {
  it("now sits in geographic regions only", () => {
    expect([...new Set(COUNTRIES.map((country) => country.region))].sort()).toEqual(["Africa", "Americas", "Asia Pacific", "Europe", "Middle East"]);
    expect(FORMER_OFFSHORE_IFC).toHaveLength(20);
    for (const code of FORMER_OFFSHORE_IFC) expect(COUNTRIES.some((country) => country.iso2 === code), code).toBe(true);
  });

  it.each(["region=Offshore%20%2F%20IFC", "region=offshore+%2F+ifc", "region=OFFSHORE / IFC"])("reads the old link %s as territories only", (query) => {
    const filters = readFilters(new URLSearchParams(query));
    expect(filters).toMatchObject({ region: "", territories: "1" });
    const shown = index.filter((entry) => matchesFilters(entry, filters, true));
    expect(shown.length).toBeGreaterThan(0);
    expect(shown.every((entry) => isTerritory(entry.country))).toBe(true);
    expect(upgradeFilterParams(new URLSearchParams(query)).toString()).toBe("territories=1");
  });

  it("lists a territory under its own region as well", () => {
    const europe = index.filter((entry) => matchesFilters(entry, readFilters(new URLSearchParams("region=Europe&territories=1")), true));
    expect(europe.map((entry) => entry.country.iso2).sort()).toEqual(["GG", "GI", "IM", "JE"]);
  });
});

describe("the provisional reason a reader sees", () => {
  it("puts the engine's sentence in reader's words and leaves other reasons alone", () => {
    expect(readerLimitingReason("Provisional: we retain the previous calculation because a full assessment or governance evidence is missing.")).toMatch(/uses only the parts we can score/);
    expect(readerLimitingReason("FATF effectiveness ratings are incomplete")).toBe("FATF effectiveness ratings are incomplete");
  });

  it("covers every provisional sentence the engine writes today", () => {
    const written = new Set(COUNTRIES.flatMap((country) => computeCountryRiskV3(country.iso2).limitingReasons).filter((reason) => /^Provisional: we retain/.test(reason)));
    expect(written.size).toBeGreaterThan(0);
    // If the engine's sentence is reworded, this fails until the reader's version is matched to it again.
    for (const reason of written) expect(readerLimitingReason(reason), reason).not.toBe(reason);
  });
});
