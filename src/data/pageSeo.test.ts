import { describe, expect, it } from "vitest";
import { lastSnapshotDate } from "./scoreMovers.js";
import { getCountryByIso2 } from "./countries.js";
import { buildCompareView, emittedComparePairs } from "./countryCompare.js";
import ranked from "./rankedComparePairs.json" with { type: "json" };
import { buildCountryView, pageCountries } from "./countryView.js";
import { countrySeo, fatfListSeo } from "./pageSeo.js";
import { fcaSeo, regulatorSeo } from "./regulatorSeo.js";
import { REGULATOR_COVERAGE } from "./regulatorCoverage.js";
import { listingDescription, listingTitle } from "../utils/searchListing.js";

const seo = (iso2: string) => countrySeo(buildCountryView(getCountryByIso2(iso2)!));

describe("titles and descriptions Google shows", () => {
  it("answers the search in the title", () => {
    expect(seo("LB").title).toMatch(/^Lebanon FATF Status \d{4}: Grey List/);
    expect(seo("IR").title).toMatch(/Black List/);
    expect(seo("HK").title).toMatch(/^Is Hong Kong Sanctioned\?/);
    expect(seo("SG").title).toMatch(/^Singapore Country Risk/);
    expect(seo("SG").description).toContain("not on the FATF grey or black list");
  });

  it("takes the title year from the latest published ratings", () => {
    const year = lastSnapshotDate()!.slice(0, 4);
    expect(seo("LB").title).toContain(`FATF Status ${year}`);
    expect(fatfListSeo().title).toContain(`FATF Grey List ${year}`);
  });

  it("keeps every country title unique, and free of raw dates and gaps", () => {
    const all = pageCountries().map((country) => countrySeo(buildCountryView(country)));
    expect(new Set(all.map((item) => item.title)).size).toBe(all.length);
    for (const item of all) {
      expect(item.title.length).toBeLessThanOrEqual(90);
      expect(`${item.title} ${item.description}`).not.toMatch(/\d{4}-\d{2}-\d{2}|undefined|null| {2}/);
    }
  });

  it("fits every country and regulator listing without cutting it", () => {
    const all = [
      ...pageCountries().map((country) => countrySeo(buildCountryView(country))),
      ...Object.entries(REGULATOR_COVERAGE).map(([code, coverage]) => regulatorSeo(code, coverage)),
    ];
    const cut = all.filter((item) => listingTitle(item.title).endsWith("…") || listingDescription(item.description).endsWith("…"));
    expect(cut.map((item) => item.title)).toEqual([]);
  });

  it("keeps building the comparison pages Google shows", () => {
    const built = new Set(emittedComparePairs().map((pair) => pair.slug));
    expect(ranked.filter((slug) => !built.has(slug))).toEqual([]);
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

  it("does not claim a material difference between ratings a tenth apart", () => {
    for (const [a, b, scores] of [["DE", "US", "3.3 and 3.4"], ["IR", "KP", "8.6 and 8.6"]]) {
      const view = buildCompareView(getCountryByIso2(a)!, getCountryByIso2(b)!);
      expect(view.metaDescription).toContain(`score about the same for country risk (${scores} out of 10)`);
      expect(view.verdict).toContain("similar scores");
    }
    expect(buildCompareView(getCountryByIso2("ER")!, getCountryByIso2("IR")!).metaDescription)
      .toContain("Iran is higher risk: 8.6 out of 10, against 8.3");
  });

  it("names the heavier legal status when the lower-scoring country carries it", () => {
    for (const [hi, lo, status] of [["ER", "MM", "FATF black list"], ["DZ", "CU", "comprehensive sanctions"]] as const) {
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

  it("keeps last year's fines in the FCA title until the new year has one", () => {
    const empty = fcaSeo(2027, { count: 0, amount: 0 }, { count: 20, amount: 20613006 });
    expect(empty.title).toContain("FCA Fines 2026");
    expect(listingTitle(empty.title)).toBe(empty.title);
    expect(listingDescription(empty.description)).toBe(empty.description);
    expect(fcaSeo(2027, { count: 1, amount: 500000 }, { count: 20, amount: 20613006 }).title).toContain("FCA Fines 2027");
  });
});
