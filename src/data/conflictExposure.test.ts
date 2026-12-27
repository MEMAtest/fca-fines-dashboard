import { describe, expect, it } from "vitest";
import { CONFLICT_DEATHS, UCDP_YEAR } from "./conflictExposureData.js";
import { getConflictExposure } from "./conflictExposure.js";
import { getCountryByIso2 } from "./countries.js";

describe("conflict exposure", () => {
  it("covers only countries we publish", () => {
    expect(Object.keys(CONFLICT_DEATHS)).toHaveLength(193);
    for (const iso2 of Object.keys(CONFLICT_DEATHS)) expect(getCountryByIso2(iso2), iso2).toBeDefined();
  });

  it("matches the published figures and bands", () => {
    expect(UCDP_YEAR).toBe(2025);
    expect(getConflictExposure("UA")).toMatchObject({ level: "high", deaths: 90345, scored: false });
    expect(getConflictExposure("UA").facts).toEqual(["90,345 deaths in organised violence recorded in 2025", "91,779 deaths recorded in 2024"]);
    expect(getConflictExposure("CO")).toMatchObject({ level: "medium", deaths: 986 });
    expect(getConflictExposure("AO")).toMatchObject({ level: "medium", deaths: 25 });
    expect(getConflictExposure("GB")).toMatchObject({ level: "minimal", label: "Little or none recorded" });
  });

  it("explains Gaza and the West Bank on both pages", () => {
    expect(getConflictExposure("IL").facts.join(" ")).toContain("includes deaths in Gaza and the West Bank");
    expect(getConflictExposure("PS")).toMatchObject({ level: "not-covered", deaths: null, basis: expect.stringContaining("under Israel") });
  });

  it("never calls a place it does not cover safe", () => {
    expect(getConflictExposure("HK").basis).toContain("does not mean there is no conflict");
  });
});
