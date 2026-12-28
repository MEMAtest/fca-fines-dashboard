import { describe, expect, it } from "vitest";
import { getCountryByIso2 } from "./countries.js";
import { buildCompareView } from "./countryCompare.js";
import { buildCountryView, pageCountries } from "./countryView.js";
import { countrySeo, fatfListSeo } from "./pageSeo.js";
import { fcaSeo } from "./regulatorSeo.js";

const seo = (iso2: string) => countrySeo(buildCountryView(getCountryByIso2(iso2)!));

describe("titles and descriptions Google shows", () => {
  it("answers the search in the title", () => {
    expect(seo("LB").title).toMatch(/^Lebanon FATF Status \d{4}: Grey List/);
    expect(seo("IR").title).toMatch(/Black List/);
    expect(seo("HK").title).toMatch(/^Is Hong Kong Sanctioned\?/);
    expect(seo("SG").title).toMatch(/^Singapore Country Risk/);
    expect(seo("SG").description).toContain("not on the FATF grey or black list");
  });

  it("keeps every country title unique, and free of raw dates and gaps", () => {
    const all = pageCountries().map((country) => countrySeo(buildCountryView(country)));
    expect(new Set(all.map((item) => item.title)).size).toBe(all.length);
    for (const item of all) {
      expect(item.title.length).toBeLessThanOrEqual(90);
      expect(`${item.title} ${item.description}`).not.toMatch(/\d{4}-\d{2}-\d{2}|undefined|null| {2}/);
    }
  });

  it("states the grey list count, the month and what changed", () => {
    expect(fatfListSeo().title).toMatch(/^FATF Grey List \d{4}: All \d+ Countries \(\w+ \d{4}\)$/);
    expect(fatfListSeo().description).toMatch(/(Added|Removed): /);
  });

  it("says which country is higher risk, whichever order they are in", () => {
    const [af, kp] = [getCountryByIso2("AF")!, getCountryByIso2("KP")!];
    for (const view of [buildCompareView(af, kp), buildCompareView(kp, af)]) {
      expect(view.metaDescription).toMatch(/^North Korea is higher risk: \d\.\d out of 10, against \d\.\d for Afghanistan\./);
    }
  });

  it("names the heavier legal status when the lower-scoring country carries it", () => {
    for (const [hi, lo, status] of [["ER", "IR", "FATF black list"], ["DZ", "CU", "comprehensive sanctions"]] as const) {
      const view = buildCompareView(getCountryByIso2(hi)!, getCountryByIso2(lo)!);
      expect(view.metaDescription).toContain("scores higher");
      expect(view.metaDescription).not.toContain("is higher risk");
      expect(view.metaDescription).toContain(status);
      expect(view.verdict).toContain(status);
    }
  });

  it("gives the FCA total only when it is known", () => {
    expect(fcaSeo(2026, { count: 20, amount: 20613006 }).description).toContain("20 fines worth £20,613,006 in 2026");
    expect(fcaSeo(2027, { count: 0, amount: 0 }).description).not.toContain("£");
    expect(fcaSeo(2026).description).not.toContain("£");
  });
});
