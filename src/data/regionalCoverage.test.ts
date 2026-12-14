import { describe, expect, it } from "vitest";
import { getRegionalCoverageSummary, UPCOMING_COVERAGE } from "./regionalCoverage.js";
import { publicRegulatorScope } from "./publicRegulatorScope.js";

describe("honest regional coverage", () => {
  it("keeps Europe at 23 of 26 tracked live with named gaps", () => {
    expect(getRegionalCoverageSummary("Europe")).toMatchObject({ live: 23, pipeline: 2, internal: 1, researched: 26 });
    expect(getRegionalCoverageSummary("Europe").gaps).toEqual(["CONSOB", "Banco de Portugal", "ESMA (internal)"]);
  });

  it("publishes Mexico, Brazil (CVM, BCB), Argentina and both Chilean regulators as live, naming known gaps", () => {
    expect(getRegionalCoverageSummary("Latin America")).toMatchObject({ live: 6, pipeline: 0, internal: 0, researched: 6 });
    expect(getRegionalCoverageSummary("Latin America").gaps).toEqual(["Colombia", "Peru"]);
  });
});

describe("upcoming coverage", () => {
  it("names four new jurisdictions and two extensions without internal diagnostics", () => {
    expect(UPCOMING_COVERAGE.map((item) => item.country)).toEqual(["Mauritius", "Saudi Arabia", "Philippines", "Thailand", "Mexico", "Indonesia"]);
    expect(UPCOMING_COVERAGE.every((item) => Object.keys(item).sort().join(",") === "country,regulator")).toBe(true);
  });

  it("explains coverage limitations without passing along internal notes", () => {
    const coverage = { code: "OJK", fullName: "Financial Services Authority", note: "Machine-readable ingestion failed" };
    expect(publicRegulatorScope(coverage)).toContain("does not include banking, insurance or fintech");
    expect(publicRegulatorScope({ ...coverage, code: "other" })).toContain("may not include every notice");
    expect(publicRegulatorScope(coverage)).not.toMatch(/machine-readable|ingestion/);
  });
});
