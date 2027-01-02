import { describe, expect, it } from "vitest";
import { CustomerCheckInputError, LINK_TYPES, readCustomerLinks, runCustomerCheck, type CustomerLink, type LinkType } from "./customerCheck.js";
import { computeCountryRiskV3 } from "./countryRiskV3.js";
import { reviewRoute } from "./countrySanctionsReview.js";
import { buildSanctionsStatement } from "./countrySanctionsStatement.js";
import { buildCountryView, pageCountries } from "./countryView.js";
import { OPEN_RENEWALS } from "../test/euRenewals.js";
import { RECORD_MOMENT } from "../test/recordMoment.js";

// These answers need the sanctions record in date, so the day follows the record.
const asOf = RECORD_MOMENT;
const check = (...links: Array<[LinkType, string]>) => runCustomerCheck(links.map(([type, country]) => ({ type, country })), asOf);
const ORDER = ["low", "moderate", "high", "very-high"];

describe("customer check", () => {
  it("separates the reported rating from reviews, link-specific evidence and the scope of checks", () => {
    const when = asOf;
    const source = (country: string): CustomerLink => ({ country, type: "source_of_funds" });
    const us = runCustomerCheck([source("US")], when);
    expect(us.level).toBe("low");
    expect(us.checks).toContain("Carry out your normal customer checks, and go further if anything looks unusual.");
    expect(us.reasons.join(" ")).toContain("Keep the existing checks");

    const mixed = runCustomerCheck([source("AR"), { type: "bank_location", country: "GB" }], when);
    expect(mixed).toMatchObject({ level: "moderate", humanReview: "recommended" });
    expect(mixed.checks.join(" ")).toContain("Decide whether this customer needs enhanced due diligence");
    expect(mixed.checks.join(" ")).toContain("Get evidence of how the money from Argentina was earned");
    for (const place of ["UK", "EU"] as const) {
      const laos = runCustomerCheck([source("LA")], when, place);
      expect(laos).toMatchObject({ level: "high", humanReview: "required" });
      expect(laos.checks.join(" ")).toContain("Carry out enhanced due diligence");
    }
    const nationality = runCustomerCheck([source("GB"), { type: "owner_nationality", country: "GA" }], when);
    expect(nationality).toMatchObject({ level: "low", humanReview: "not-indicated", checks: ["Carry out your normal customer checks."] });
    expect(nationality.reasons.join(" ")).not.toContain("Keep the existing checks");
  });

  it("lets the riskiest link set the level, never an average", () => {
    const result = check(["incorporation", "GB"], ["owner_residence", "FR"], ["source_of_funds", "RU"]);
    expect(result.level).toBe("very-high");
    expect(result.drivenBy).toEqual([{ type: "source_of_funds", country: "RU" }]);
    expect(result.humanReview).toBe("required");
    const russia = computeCountryRiskV3("RU", { asOf }).score!.toFixed(1);
    expect(result.reasons[0]).toBe(`The level is very high because of Russia, where the money comes from (${russia} out of 10).`);
  });

  it("keeps previously reported restrictions and review requirements while sanctions dates are checked", () => {
    // Burundi, DR Congo, Guinea, Niger and Sudan when this was written: each for as long as the record gives its old end date.
    for (const [country] of OPEN_RENEWALS) {
      const result = runCustomerCheck([{ type: "incorporation", country }], asOf, "UK");
      const restriction = ["GN", "NE"].includes(country) ? "not-confirmed" : "partial-sanctions";
      expect(result.humanReview, country).toBe("required");
      expect(result.legalRestrictions[0], country).toMatchObject({ restriction });
      expect(result.legalRestrictions[0].summary).toMatch(/EU decision 2026\/\d+ extended the measures until .*2027/);
      expect(result.legalRestrictions[0].summary).toContain("Check current measures and screen named parties before proceeding");
      expect(result.legalRestrictions[0].summary).not.toContain("is under sanctions");
      expect(result.checks.join(" ")).toMatch(/screen everyone involved/i);
      expect(result.checks.join(" ")).toContain("Carry out enhanced due diligence");
    }
  });

  it("shows full sanctions even when the score is moderate", () => {
    // Cuba was rated moderate until a minimum for its US transfer restrictions applied from 29 December 2026.
    const links: CustomerLink[] = [{ type: "incorporation", country: "GB" }, { type: "source_of_funds", country: "CU" }];
    const result = runCustomerCheck(links, new Date("2026-12-28T12:00:00Z"));
    expect(result.level).toBe("moderate");
    expect(result.legalRestrictions[0]).toMatchObject({ country: "CU", restriction: "broad-sanctions" });
    expect(result.humanReview).toBe("required");
  });

  it("never marks a customer down for a passport", () => {
    for (const country of ["IR", "RU", "KP", "SY"]) {
      const result = check(["incorporation", "GB"], ["owner_nationality", country]);
      expect(result.level).toBe("low");
      expect(result.legalRestrictions).toEqual([]);
      expect(result.humanReview).toBe("recommended");
      expect(result.checks).toHaveLength(1);
      expect(result.checks[0]).toMatch(/^Screen the owner/);
    }
    expect(check(["owner_nationality", "IR"]).level).toBeNull();
  });

  it("agrees with the published score for every country and every kind of link", () => {
    for (const country of pageCountries()) {
      const published = computeCountryRiskV3(country.iso2, { asOf });
      for (const type of Object.keys(LINK_TYPES) as LinkType[]) {
        const result = check([type, country.iso2]);
        expect(result.links[0].score, country.name).toBe(published.score);
        expect(result.level, `${country.name} ${type}`).toBe(LINK_TYPES[type].setsLevel ? published.band : null);
      }
    }
  });

  it("never lowers the level when a link is added, and ignores the order", () => {
    const countries = pageCountries().map((country) => country.iso2);
    const types = (Object.keys(LINK_TYPES) as LinkType[]).filter((type) => LINK_TYPES[type].setsLevel);
    for (let i = 0; i < 400; i += 1) {
      const links: CustomerLink[] = [1, 7, 31].map((step, n) => ({ type: types[(i + n) % types.length], country: countries[(i * step + n * 53) % countries.length] }));
      const all = runCustomerCheck(links, asOf);
      const fewer = runCustomerCheck(links.slice(0, 2), asOf);
      if (all.level && fewer.level) expect(ORDER.indexOf(all.level)).toBeGreaterThanOrEqual(ORDER.indexOf(fewer.level));
      const reversed = runCustomerCheck([...links].reverse(), asOf);
      expect(reversed.level).toBe(all.level);
      expect(reversed.humanReview).toBe(all.humanReview);
    }
  });

  it("says the same about sanctions and enhanced checks as the published country report", () => {
    for (const country of pageCountries()) {
      const view = buildCountryView(country);
      const statement = buildSanctionsStatement({ name: country.name, iso2: country.iso2, sanctions: view.sanctions, coverageComplete: view.sanctionsCoverageComplete });
      const result = check(["incorporation", country.iso2]);
      const summary = result.legalRestrictions[0]?.summary ?? "";
      if (reviewRoute(computeCountryRiskV3(country.iso2, { asOf }).overlays.sanctions, asOf).route.startsWith("verify-")) {
        expect(summary, country.name).toMatch(/have not finished checking|under broad|under sanctions|extended the measures until/i);
        expect(result.humanReview, country.name).not.toBe("not-indicated");
        continue;
      }
      if (country.iso2 === "UA") {
        expect(result.legalRestrictions[0]).toMatchObject({ restriction: "occupied-regions", summary: expect.stringContaining("occupied regions") });
        continue;
      }
      const imposers = ["US", "UK", "EU", "UN"].filter((name) => new RegExp(`\\b${name}\\b`).test(statement.imposers));
      expect(result.links[0].sanctionsBy, country.name).toEqual(imposers);
      for (const name of imposers) expect(summary, country.name).toMatch(new RegExp(`\\b${name}\\b`));
      const text = result.checks.join(" ");
      expect(text.includes("Carry out enhanced due diligence"), country.name).toBe(view.decision.enhancedScope === "every");
      expect(text.includes("UK rules require it"), country.name).toBe(view.fatf?.listing === "call-for-action");
      if (view.sanctions?.programs.some((item) => !/satisfying of certain claims/i.test(item.program))) expect(text, country.name).toMatch(/screen everyone involved/i);
    }
  });

  it("does not turn an arms embargo or an old claims clause into something wider", () => {
    expect(check(["incorporation", "CN"]).legalRestrictions[0]).toMatchObject({ restriction: "arms-embargo", summary: expect.stringContaining("an arms embargo from the UK and EU") });
    expect(check(["incorporation", "RS"])).toMatchObject({ humanReview: "not-indicated", legalRestrictions: [{ restriction: "old-claims" }] });
  });

  it("asks for more when only a nationality is given, instead of saying the usual checks are enough", () => {
    expect(check(["owner_nationality", "GB"])).toMatchObject({ level: null, humanReview: "more-information-needed", checks: [] });
  });

  it("stays short with twenty links, and keeps every UN source", () => {
    const risky = pageCountries().filter((country) => computeCountryRiskV3(country.iso2, { asOf }).band === "very-high").slice(0, 20);
    const result = check(...risky.map((country): [LinkType, string] => ["operating_market", country.iso2]));
    expect(result.reasons[0]).toMatch(/and 17 more, listed under the countries checked/);
    const scores = result.drivenBy.map((driver) => result.links.find((link) => link.country.iso2 === driver.country)!.score!);
    expect(scores).toEqual([...scores].sort((x, y) => y - x));
    expect(result.reasons.length).toBeLessThanOrEqual(6);
    expect(result.checks.filter((line) => line.startsWith("Ask what the customer does"))).toHaveLength(1);
    const un = check(["incorporation", "CF"], ["operating_market", "SD"], ["bank_location", "YE"]).sources.filter((source) => source.name.startsWith("UN:"));
    expect(new Set(un.map((source) => source.url)).size).toBe(3);
  });

  it("keeps a safe customer simple and says what it does not cover", () => {
    const result = check(["incorporation", "GB"], ["bank_location", "FR"]);
    expect(result).toMatchObject({ level: "low", humanReview: "not-indicated", legalRestrictions: [], checks: ["Carry out your normal customer checks."] });
    expect(result.limits).toMatch(/does not screen people or companies/);
    expect(result.limits).toMatch(/not a decision to accept or refuse/);
    expect(result.sources.every((source) => source.url.startsWith("https://"))).toBe(true);
  });

  it("refuses names, unknown countries and malformed requests in plain words", () => {
    const refuse = (body: unknown) => { try { readCustomerLinks(body); } catch (error) { expect(error).toBeInstanceOf(CustomerCheckInputError); return (error as Error).message; } throw new Error("accepted"); };
    expect(refuse({ links: [{ type: "incorporation", country: "GB" }], name: "Jane Doe" })).toMatch(/Do not send names/);
    expect(refuse({ links: [{ type: "incorporation", country: "GB", owner: "Jane Doe" }] })).toMatch(/Do not send names/);
    expect(refuse({ links: [{ type: "incorporation", country: "ZZ" }] })).toMatch(/do not cover/);
    expect(refuse({ links: [{ type: "constructor", country: "GB" }] })).toMatch(/unknown type/);
    expect(refuse({ links: [] })).toMatch(/at least one/);
    expect(refuse({ links: Array(21).fill({ type: "incorporation", country: "GB" }) })).toMatch(/20 links or fewer/);
    for (const bad of [null, [], "x", 4, { links: "GB" }, { links: [null] }]) refuse(bad);
    expect(readCustomerLinks({ links: [{ type: "incorporation", country: " gb " }] })).toEqual([{ type: "incorporation", country: "GB" }]);
  });
});
