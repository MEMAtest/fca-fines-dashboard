import { describe, expect, it } from "vitest";
import { pageCountries } from "../../../src/data/countryView.js";
import { countryRiskSourceStatus } from "../../../src/data/countryRiskSources.js";
import { countryRiskReleaseReadiness, releaseGateSources } from "./releaseGate.js";

describe("the gate the weekly and monthly country updates must pass", () => {
  // Sources are left out: whether a download is still in date changes with the calendar,
  // and the job checks that itself. Everything else the gate reads is in this repo.
  it("passes for every place on the list", () => {
    const readiness = countryRiskReleaseReadiness(new Date("2027-01-02T12:00:00.000Z"), []);
    // A place the published method cannot rate, or whose sanctions coverage is incomplete,
    // is named here. Give it what it lacks before merging, or every update stops.
    expect(readiness.reasons).toEqual([]);
    expect(readiness.readyForDefault).toBe(true);
    expect(readiness.coverage).toMatchObject({ total: pageCountries().length, insufficientData: 0 });
    expect(readiness.coverage.complete + readiness.coverage.provisional).toBe(pageCountries().length);
  });

  it("holds the lists, the assessments, the World Bank figures and the sanctions record to their age limits", () => {
    const asOf = new Date("2027-01-02T12:00:00.000Z");
    // Sanctions and the FATF lists carry no weight in a score but can set a minimum rating,
    // so an update must not publish on an old copy of either.
    expect(releaseGateSources(asOf).filter((source) => source.scored).map((source) => source.id))
      .toEqual(["fatf-lists", "fatf-assessments", "world-bank-wgi", "sanctions-regimes"]);
    // The World Bank figures are the ones a published rating uses, not the 2024 copy kept for the 2.0.0 model.
    expect(releaseGateSources(asOf).find((source) => source.id === "world-bank-wgi"))
      .toEqual(countryRiskSourceStatus("world-bank-wgi", asOf, "GB"));
  });

  it("refuses an update once those sources are out of date", () => {
    const readiness = countryRiskReleaseReadiness(new Date("2099-01-01T00:00:00.000Z"));
    expect(readiness.readyForDefault).toBe(false);
    expect(readiness.reasons[0]).toContain("Scored sources not current");
    expect(readiness.reasons[0]).toContain("world-bank-wgi");
    expect(readiness.reasons[0]).toContain("sanctions-regimes");
  });
});
