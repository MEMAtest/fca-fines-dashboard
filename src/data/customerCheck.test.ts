import { describe, expect, it } from "vitest";
import { CustomerCheckInputError, LINK_TYPES, readCustomerLinks, runCustomerCheck, type CustomerLink, type LinkType } from "./customerCheck.js";
import { computeCountryRiskV3 } from "./countryRiskV3.js";
import { pageCountries } from "./countryView.js";

const asOf = new Date("2026-12-28T12:00:00Z");
const check = (...links: Array<[LinkType, string]>) => runCustomerCheck(links.map(([type, country]) => ({ type, country })), asOf);
const ORDER = ["low", "moderate", "high", "very-high"];

describe("customer check", () => {
  it("lets the riskiest link set the level, never an average", () => {
    const result = check(["incorporation", "GB"], ["owner_residence", "FR"], ["source_of_funds", "RU"]);
    expect(result.level).toBe("very-high");
    expect(result.drivenBy).toEqual([{ type: "source_of_funds", country: "RU" }]);
    expect(result.humanReview).toBe("required");
    expect(result.reasons[0]).toBe("The level is very high because of Russia, where the money comes from (7.0 out of 10).");
  });

  it("shows full sanctions even when the score is moderate", () => {
    const result = check(["incorporation", "GB"], ["source_of_funds", "CU"]);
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
