import { it, expect } from "vitest";
import { regulatoryEvidence } from "./countryEvidence.js";
import data from "./countryEvidenceSnapshot.json" with { type: "json" };
import { COUNTRIES } from "./countries.js";
import { policeReport } from "./financialCrimeFacts.js";
it("keeps geographically restricted rows out and treats missing data differently from zero", () => {
  expect(Object.keys(data.offences)).toHaveLength(36);
  expect(policeReport("AL")?.citation.finding).toContain("Fraud: 802 (949 in 2023)");
  expect(policeReport("ME")?.citation.finding).toContain("Fraud: 161.");
  expect(policeReport("SG")?.citation.finding).toContain("41,974 scam and cybercrime cases in 2025, including 37,308 scams");
  for (const iso of ["GB","UKM","XK","UKC-L","EL","US"]) expect(policeReport(iso)).toBeNull();
  expect(policeReport("GR")?.citation.finding).toContain("Fraud: 9,047");
  expect(policeReport("CY")?.citation.finding).toContain("group: 0 (0 in 2023)");
  expect(policeReport("CY")?.citation.finding).not.toContain("Money laundering:");
  expect(policeReport("LI")?.citation.finding).toContain("Fraud: 213.");
  expect(policeReport("DE")?.citation.finding).toContain("746,397 (757,658 in 2023)");
});
it("separates offshore source scope and reporting dates", () => {
  expect(regulatoryEvidence("BS")[0].limitation).toContain("sector assessment");
  expect(regulatoryEvidence("VG")[0]).toMatchObject({date:"2022",scored:false});
  expect(regulatoryEvidence("KY")[0].limitation).toContain("not proven offences");
});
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
