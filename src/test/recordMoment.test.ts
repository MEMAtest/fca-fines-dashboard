import { describe, expect, it } from "vitest";
import { getCountryByIso2 } from "../data/countries.js";
import { countryRiskSourcesAsOf } from "../data/countryRiskSources.js";
import { buildCountryHubView } from "../data/countryView.js";
import { DATES_TO_CHECK, RECORD_MOMENT } from "./recordMoment.js";

describe("the moment tests take from the sanctions record", () => {
  it("is one at which the record is in date, so a finished check reads as finished", () => {
    const sanctions = countryRiskSourcesAsOf(RECORD_MOMENT, undefined, "v3").find((source) => source.id === "sanctions-regimes")!;
    expect(sanctions.state).toBe("current");
    // France has no country sanctions, and only a record in date can say so.
    expect(buildCountryHubView(getCountryByIso2("FR")!, RECORD_MOMENT).sanctionsCoverageComplete).toBe(true);
    expect(DATES_TO_CHECK).not.toContain("FR");
  });

  it("lists a place for checking only while one of its recorded dates is out", () => {
    const day = RECORD_MOMENT.toISOString().slice(0, 10);
    for (const iso2 of DATES_TO_CHECK) {
      expect(buildCountryHubView(getCountryByIso2(iso2)!, RECORD_MOMENT).sanctionsCoverageComplete, `${iso2} on ${day}`).toBe(false);
    }
  });
});
