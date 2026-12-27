import { it, expect } from "vitest";
import { regulatoryEvidence } from "./countryEvidence.js";
import data from "./countryEvidenceSnapshot.json" with { type: "json" };
import { COUNTRIES } from "./countries.js";
it("distinguishes in-force EU dates, pending changes and tax status", () => {
  expect(regulatoryEvidence("IQ").filter((r) => r.id === "eu")).toHaveLength(0);
  expect(regulatoryEvidence("IQ").find((r) => r.id === "notice")?.finding).toContain("addition");
  expect(regulatoryEvidence("CI").map((r) => r.id)).toEqual(["eu", "notice"]);
  expect(regulatoryEvidence("pa").filter((r) => r.id.startsWith("pa-"))).toHaveLength(8);
  expect(regulatoryEvidence("ZZ")).toEqual([]);
});
it("never maps institutional proposals or repealed measures to a country rule", () => {
  expect(Object.keys(data.fin)).toEqual(["IR", "KP", "MM"]);
  expect(regulatoryEvidence("MM").find((r) => r.id === "fin")?.limitation).toContain("relief");
  expect(regulatoryEvidence("AE").some((r) => r.id === "fin")).toBe(false);
  expect(data.regimes.ca).not.toContain("LR");
});
it("keeps complete citations without adding score inputs", () => {
  for (const { iso2 } of COUNTRIES) {
    const rows = regulatoryEvidence(iso2);
    expect(new Set(rows.map((r) => r.id)).size).toBe(rows.length);
    for (const row of rows)
      expect(row).toMatchObject({
        scored: false,
        url: expect.stringMatching(/^https:\/\//),
        checked: expect.stringMatching(/^20\d\d-\d\d-\d\d$/),
      });
  }
});
