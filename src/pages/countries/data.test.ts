import { describe, expect, it } from "vitest";
import { COUNTRIES, FORMER_OFFSHORE_IFC, isTerritory } from "../../data/countries.js";
import { readerLimitingReason } from "../../data/countryRiskV3Presentation.js";
import { buildCountryIndex } from "../../data/countryView.js";
import { matchesFilters, readFilters, upgradeFilterParams } from "./data.js";

describe("the former offshore group", () => {
  it("now sits in geographic regions only", () => {
    expect([...new Set(COUNTRIES.map((country) => country.region))].sort()).toEqual(["Africa", "Americas", "Asia Pacific", "Europe", "Middle East"]);
    expect(FORMER_OFFSHORE_IFC).toHaveLength(20);
  });

  it.each(["region=Offshore%20%2F%20IFC", "region=offshore+%2F+ifc", "region=OFFSHORE / IFC"])("reads the old link %s as territories only", (query) => {
    const filters = readFilters(new URLSearchParams(query));
    expect(filters).toMatchObject({ region: "", territories: "1" });
    const shown = buildCountryIndex().filter((entry) => matchesFilters(entry, filters, true));
    expect(shown.length).toBeGreaterThan(0);
    expect(shown.every((entry) => isTerritory(entry.country))).toBe(true);
    expect(upgradeFilterParams(new URLSearchParams(query)).toString()).toBe("territories=1");
  });
});

it("puts the provisional reason in reader's words and leaves other reasons alone", () => {
  expect(readerLimitingReason("Provisional: we retain the previous calculation because a full assessment or governance evidence is missing.")).toMatch(/uses only the parts we can score/);
  expect(readerLimitingReason("FATF effectiveness ratings are incomplete")).toBe("FATF effectiveness ratings are incomplete");
});
