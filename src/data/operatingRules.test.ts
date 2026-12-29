import { describe, expect, it } from "vitest";
import { getCountryByIso2 } from "./countries.js";
import { buildCountryHubView, pageCountries } from "./countryView.js";
import { EU_HIGH_RISK_LIST } from "./euHighRiskList.js";
import { controlRating, countryDuty, crimeAndControls, dutyCountries } from "./operatingRules.js";
import { placeFromSlug, rulesRows } from "./rulesPage.js";
import { CustomerCheckInputError, readCustomerLinks, readPlace, runCustomerCheck } from "./customerCheck.js";

const asOf = new Date("2026-12-28T12:00:00Z");
const links = (...countries: string[]) => countries.map((country) => ({ type: "incorporation" as const, country }));

describe("what each law requires because of a country alone", () => {
  it("follows the official lists", () => {
    expect(dutyCountries("UK").sort()).toEqual(["IR", "KP", "MM"]);
    expect(dutyCountries("EU").sort()).toEqual(Object.keys(EU_HIGH_RISK_LIST).sort());
    expect(dutyCountries("US").sort()).toEqual(["IR", "KP", "MM"]);
  });
  it("does not turn a grey listing or a coming EU change into a duty", () => {
    expect(countryDuty("KW", "UK")).toMatchObject({ status: "none", summary: expect.stringContaining("grey list") });
    expect(countryDuty("KW", "EU")).toMatchObject({ status: "none", summary: expect.stringContaining("has not taken effect yet") });
    expect(countryDuty("MC", "EU")).toMatchObject({ status: "enhanced-checks", summary: expect.stringContaining("applies until that takes effect") });
  });
  it("never says US law requires enhanced checks on every customer", () => {
    for (const country of pageCountries()) expect(countryDuty(country.iso2, "US").status).not.toBe("enhanced-checks");
  });
});

describe("crime and controls", () => {
  it("are rated apart: strong controls can sit beside high crime exposure", () => {
    expect(crimeAndControls("GB")).toMatchObject({ crime: "high", controls: "strong" });
    expect(crimeAndControls("KM").crimeLabel).toBe("Not rated");
  });
  it("leaves a country with no evaluation unrated", () => {
    expect(controlRating("AF")).toBe("not-evaluated");
  });
  it("covers every country once, legal duties first", () => {
    for (const place of ["UK", "EU", "US"] as const) {
      const rows = rulesRows(place);
      expect(new Set(rows.map((row) => row.iso2)).size).toBe(pageCountries().length);
      expect(rows.slice(0, dutyCountries(place).length).every((row) => row.status !== "none")).toBe(true);
    }
    expect(rulesRows("UK").find((row) => row.iso2 === "CU")!.sanctions).toBe("No country sanctions");
    expect(rulesRows("US").find((row) => row.iso2 === "CU")!.sanctions).toBe("Broad");
  });
  it("never shows an unfinished sanctions check, or Ukraine's occupied regions, as none", () => {
    for (const place of ["UK", "EU", "US"] as const) for (const row of rulesRows(place)) {
      if (!row.sanctioned && !buildCountryHubView(getCountryByIso2(row.iso2)!).sanctionsCoverageComplete) expect(row.sanctions, row.name).toBe("Check not finished");
    }
    expect(rulesRows("UK").find((row) => row.iso2 === "UA")!.sanctions).toBe("Occupied regions only");
  });
  it("knows its three addresses only", () => {
    expect([placeFromSlug("uk"), placeFromSlug("fr"), placeFromSlug(undefined)]).toEqual(["UK", null, null]);
  });
});

describe("the customer check under one set of rules", () => {
  it("applies the EU list to EU firms only, and never changes the level", () => {
    const [none, uk, eu, us] = [null, "UK", "EU", "US"].map((place) => runCustomerCheck(links("GB", "MC"), asOf, place as "UK" | null));
    expect(new Set([none, uk, eu, us].map((result) => result.level)).size).toBe(1);
    expect(none.rules).toBeNull();
    expect(eu.rules).toMatchObject({ dutyApplies: true, duties: [{ country: "MC", applies: "yes", status: "enhanced-checks" }] });
    expect(eu.checks.join()).toContain("Carry out enhanced due diligence, because of Monaco");
    for (const result of [uk, us]) {
      expect(result.rules).toMatchObject({ dutyApplies: false, duties: [] });
      expect(result.checks.join()).not.toMatch(/EU firms|Carry out enhanced due diligence/);
    }
  });
  it("claims a duty only for the kind of link the law turns on", () => {
    const run = (type: "incorporation" | "operating_market" | "source_of_funds" | "bank_location" | "owner_nationality", place: "UK" | "EU" | "US") => runCustomerCheck([{ type, country: "IR" }], asOf, place).rules;
    expect(run("incorporation", "UK")).toMatchObject({ dutyApplies: true });
    for (const type of ["operating_market", "source_of_funds", "bank_location"] as const) {
      expect(run(type, "UK")).toMatchObject({ dutyApplies: false, duties: [{ applies: "depends", summary: expect.stringContaining("Find out whether") }] });
    }
    expect(run("source_of_funds", "EU")).toMatchObject({ dutyApplies: true });
    expect(run("incorporation", "US")).toMatchObject({ dutyApplies: false, duties: [] });
    expect(run("bank_location", "US")).toMatchObject({ dutyApplies: false, duties: [{ applies: "depends", status: "bank-accounts" }] });
    expect(run("owner_nationality", "UK")).toBeNull();
    // Two links to one country: the stronger one counts, whichever comes last.
    expect(runCustomerCheck([{ type: "incorporation", country: "IR" }, { type: "bank_location", country: "IR" }], asOf, "UK").rules).toMatchObject({ dutyApplies: true });
  });
  it("states the UK duty for a black-listed country, with its source", () => {
    const result = runCustomerCheck(links("MM"), asOf, "UK");
    expect(result.rules!.summary[0]).toContain("UK law requires enhanced checks");
    expect(result.sources.some((source) => source.url.includes("legislation.gov.uk"))).toBe(true);
  });
  it("reads the rules from a request and refuses anything else", () => {
    expect(readPlace({ links: [], rules: "EU" })).toBe("EU");
    expect(readPlace({ links: [] })).toBeNull();
    for (const rules of ["eu", "FR", 1, ["UK"]]) expect(() => readPlace({ rules })).toThrow(CustomerCheckInputError);
    expect(readCustomerLinks({ links: links("GB"), rules: "UK" })).toHaveLength(1);
  });
});
