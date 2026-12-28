import { describe, expect, it } from "vitest";
import { getCountryByIso2 } from "./countries.js";
import { NARRATIVES } from "./countryNarratives.js";
import {
  EU_TAX_LIST,
  EU_TAX_LIST_NEXT_REVIEW,
  EU_TAX_LIST_REVIEWED,
  EU_TAX_LIST_SOURCE_URL,
  euTaxListedIso2,
  isEuTaxListed,
} from "./euTaxList.js";

describe("EU list of non-cooperative jurisdictions (Annex I)", () => {
  it("holds the 8 jurisdictions from the 9 October 2026 Council update", () => {
    expect(euTaxListedIso2()).toEqual(["AS","AI","GU","PW","RU","TC","VI","VU"]);
  });

  it("never tells readers a past review is still to come", () => {
    const next = new Date(`${EU_TAX_LIST_NEXT_REVIEW}-01T00:00:00Z`).toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });
    const mentions = Object.entries(NARRATIVES).flatMap(([iso2, item]) =>
      [...JSON.stringify(item).matchAll(/next (?:scheduled|expected|revision)[^.;)]*?([A-Z][a-z]+ 20\d\d)/g)]
        .filter((match) => /Annex I|revision|tax list/.test(JSON.stringify(item).slice(Math.max(0, match.index - 120), match.index + 60)))
        .map((match) => `${iso2} ${match[1]}`));
    expect(mentions.length).toBeGreaterThan(0);
    expect(mentions.filter((mention) => !mention.endsWith(next))).toEqual([]);
  });

  it("resolves every listed ISO2 against countries.ts", () => {
    for (const entry of EU_TAX_LIST) {
      const country = getCountryByIso2(entry.iso2);
      expect(country, entry.iso2).toBeTruthy();
    }
  });

  it("spot-checks known listed jurisdictions (verified against the Council list)", () => {
    expect(isEuTaxListed("PA")).toBe(false);
    expect(isEuTaxListed("RU")).toBe(true); // Russia
    expect(isEuTaxListed("VN")).toBe(false);
    expect(isEuTaxListed("TC")).toBe(true); // Turks and Caicos (added Feb 2026)
    expect(isEuTaxListed("VU")).toBe(true); // Vanuatu
  });

  it("spot-checks jurisdictions NOT on the list", () => {
    // Removed at the Feb 2026 update:
    expect(isEuTaxListed("FJ")).toBe(false); // Fiji (removed)
    expect(isEuTaxListed("WS")).toBe(false); // Samoa (removed)
    expect(isEuTaxListed("TT")).toBe(false); // Trinidad and Tobago (removed)
    // Never listed:
    expect(isEuTaxListed("GB")).toBe(false);
    expect(isEuTaxListed("US")).toBe(false);
    expect(isEuTaxListed("DE")).toBe(false);
  });

  it("is case-insensitive on the ISO2 lookup", () => {
    expect(isEuTaxListed("pa")).toBe(false);
    expect(isEuTaxListed("ru")).toBe(true);
  });

  it("exposes a de-duplicated ISO2 list matching the entries", () => {
    const iso2s = euTaxListedIso2();
    expect(iso2s.length).toBe(EU_TAX_LIST.length);
    expect(new Set(iso2s).size).toBe(iso2s.length);
  });

  it("carries a reviewed date and a Council source URL", () => {
    expect(EU_TAX_LIST_REVIEWED).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(EU_TAX_LIST_SOURCE_URL).toMatch(/^https:\/\/www\.consilium\.europa\.eu\//);
  });
});
