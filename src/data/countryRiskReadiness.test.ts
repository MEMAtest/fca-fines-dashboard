import { describe, expect, it } from "vitest";
import { assessCountryRiskReadiness, assessCountryRiskRelease } from "./countryRiskReadiness.js";
import type { CountryRiskV2Result } from "./countryRiskV2.js";
import type { CountryRiskSourceStatus } from "./countryRiskSources.js";

const result = (status: CountryRiskV2Result["status"], score: number | null): CountryRiskV2Result => ({
  methodologyVersion: "2.0.0",
  iso2: "GB",
  asOf: "2026-07-17T00:00:00.000Z",
  score,
  preFloorScore: score,
  band: score === null ? null : "moderate",
  bandAdjustment: null,
  status,
  confidence: status === "complete" ? "high" : "low",
  sanctionsCoverageComplete: true,
  pillars: {} as CountryRiskV2Result["pillars"],
  floors: [],
  regulatoryFlags: [],
  limitingReasons: [],
  arithmetic: "fixture",
});

const source = (state: CountryRiskSourceStatus["state"]): CountryRiskSourceStatus => ({
  id: "fatf-lists",
  name: "FATF",
  sourceUrl: "https://example.test",
  scored: true,
  cadence: "weekly",
  state,
  effectiveAt: "2026-06-01",
  retrievedAt: "2026-07-17T00:00:00.000Z",
  sha256: "a".repeat(64),
  note: "fixture",
});

describe("country-risk default readiness", () => {
  it("allows explicit provisional results", () => {
    expect(assessCountryRiskReadiness([result("complete", 4), result("provisional", 5)], [source("current")]))
      .toMatchObject({ readyForDefault: true, coverage: { provisional: 1, insufficientData: 0 } });
  });

  it("fails closed on insufficient data, stale sources or a zero headline", () => {
    expect(assessCountryRiskReadiness([result("insufficient-data", null)], [source("current")]).readyForDefault).toBe(false);
    expect(assessCountryRiskReadiness([result("complete", 4)], [source("stale")]).readyForDefault).toBe(false);
    expect(assessCountryRiskReadiness([result("complete", 0)], [source("current")]).readyForDefault).toBe(false);
  });
});

describe("the gate for the weekly and monthly updates", () => {
  const place = (iso2: string, status: CountryRiskV2Result["status"], score: number | null, sanctionsCoverageComplete = true) =>
    ({ ...result(status, score), iso2, sanctionsCoverageComplete });

  it("passes complete and provisional results whose sanctions coverage is complete", () => {
    expect(assessCountryRiskRelease([place("GB", "complete", 4), place("GI", "provisional", 5)], [source("current")]))
      .toMatchObject({ readyForDefault: true, reasons: [], coverage: { total: 2, provisional: 1 } });
  });

  it("names the places it cannot rate", () => {
    const results = [place("GB", "complete", 4), place("KI", "insufficient-data", null), place("TV", "insufficient-data", null)];
    expect(assessCountryRiskRelease(results, [source("current")])).toMatchObject({
      readyForDefault: false,
      reasons: ["No rating under the published method: KI, TV"],
      coverage: { total: 3, insufficientData: 2 },
    });
  });

  it("names the places whose sanctions coverage is incomplete, even when they have a score", () => {
    const results = [place("GB", "complete", 4), place("FM", "complete", 4, false), place("PR", "provisional", 5, false)];
    expect(assessCountryRiskRelease(results, [source("current")]))
      .toMatchObject({ readyForDefault: false, reasons: ["Sanctions coverage not complete: FM, PR"] });
  });

  it("refuses a source out of date and a zero score", () => {
    expect(assessCountryRiskRelease([place("GB", "complete", 4)], [source("stale")]).reasons)
      .toEqual(["Scored sources not current: fatf-lists"]);
    expect(assessCountryRiskRelease([place("GB", "complete", 0)], [source("current")]).reasons)
      .toEqual(["A zero headline score requires investigation before release: GB"]);
  });

  it("gives every reason at once", () => {
    const results = [place("KI", "insufficient-data", null), place("GB", "complete", 0), place("FM", "complete", 4, false)];
    expect(assessCountryRiskRelease(results, [source("stale")]).reasons).toEqual([
      "Scored sources not current: fatf-lists",
      "No rating under the published method: KI",
      "A zero headline score requires investigation before release: GB",
      "Sanctions coverage not complete: FM",
    ]);
  });

  it("shortens a long list of places", () => {
    const results = Array.from({ length: 11 }, (_, index) => place(`A${index}`, "complete", 4, false));
    expect(assessCountryRiskRelease(results, []).reasons)
      .toEqual(["Sanctions coverage not complete: A0, A1, A2, A3, A4, A5, A6, A7 and 3 more"]);
  });
});
