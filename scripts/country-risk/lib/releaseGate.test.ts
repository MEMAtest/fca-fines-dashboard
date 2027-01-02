import { describe, expect, it } from "vitest";
import { pageCountries } from "../../../src/data/countryView.js";
import { countryRiskReleaseReadiness } from "./releaseGate.js";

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
});
