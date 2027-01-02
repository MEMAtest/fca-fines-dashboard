import { describe, expect, it } from "vitest";
import { buildCountryView, buildCountryHubView, pageCountries } from "./countryView.js";
import { countryBrief } from "./countryBrief.js";
import { getCountryByIso2 } from "./countries.js";
import { OPEN_RENEWALS, renewalOpen } from "../test/euRenewals.js";
import { DATES_TO_CHECK, RECORD_MOMENT } from "../test/recordMoment.js";

const when = new Date("2026-12-27T12:00:00Z");
const summary = (iso: string) => countryBrief(buildCountryView(getCountryByIso2(iso)!), when);

describe("Country onboarding summary", () => {
  it("has a concise non-numeric brief for every published profile without changing scores", () => {
    const countries = pageCountries();
    expect(countries).toHaveLength(218);
    for (const country of countries) {
      const view = buildCountryView(country);
      const before = JSON.stringify(view.riskV3);
      const { context, checks, sources, restriction } = countryBrief(view, when);
      expect(JSON.stringify(view.riskV3)).toBe(before);
      expect(context).toContain(country.name);
      expect(checks.length).toBeGreaterThan(30);
      expect((context + " " + checks).split(/\s+/).length).toBeLessThan(100);
      expect([context, checks, restriction].join(" ")).not.toMatch(/undefined|\bnull\b|\bNaN\b|\/\s*10|risk score|no sanctions/i);
      expect(sources.every(s => s.url.startsWith("https://"))).toBe(true);
    }
  });
  it("distinguishes monitoring, case warnings, and restrictions", () => {
    const ng = summary("NG");
    expect(ng.context).toMatch(/24 Oct 2025.*warned.*CBEX/);
    expect(ng.context).not.toMatch(/fined/i);
    expect(ng.context).toContain("CBEX (Crypto Bridge Exchange)");
    expect(ng.checks).toContain("If it offers investments");
    expect(ng.checks).not.toMatch(/for an investment firm/i);
    expect(ng.sources.some(s => s.url.startsWith("https://sec.gov.ng/") && s.url.includes("cbex"))).toBe(true);
    expect(ng.restriction).toContain("separately");
    const ru = summary("RU");
    expect(ru.context).toMatch(/suspended.*29 Jan 2026.*Dec 2019/);
    expect(ru.sources.some(s => s.url.endsWith("/Russian-Federation.html"))).toBe(true);
    // Who restricts Russia is stated on a day its recorded dates cover. A start date is the date of the latest
    // consolidated act, so a fixed day falls before it as soon as the EU amends one.
    const today = countryBrief(buildCountryView(getCountryByIso2("RU")!), RECORD_MOMENT);
    if (!DATES_TO_CHECK.includes("RU")) {
      expect(today.restriction).toContain("US, UK and EU");
      expect(today.checks).toContain("payment route");
    } else expect(today.restriction).toContain("could not confirm which restrictions still apply");
    expect(summary("SZ").context).toContain("Aug 2022");
    expect(summary("KP").context).toContain("countermeasures");
    expect(summary("LY").context).toContain("don’t have a dated assessment");
  });
  it("does not infer an end date or clearance from missing evidence", () => {
    // Burundi, DR Congo, Guinea, Niger and Sudan when this was written: each for as long as the record gives its old end date.
    for (const [country, , decision] of OPEN_RENEWALS) {
      const brief = summary(country);
      expect(brief.verify).toBe(true);
      expect(brief.restriction).toContain(decision);
      expect(brief.sources.some(s => s.url.endsWith("/" + decision + "/oj/eng"))).toBe(true);
    }
    const burundi = getCountryByIso2("BI")!;
    if (renewalOpen("BI")) expect(buildCountryHubView(burundi).sanctionsCoverageComplete).toBe(false);
    expect(buildCountryHubView(burundi).riskV3.score).toBe(buildCountryView(burundi).riskV3.score);
    expect(summary("CD").context).toContain("not yet in force");
    expect(summary("IQ").context).toContain("not yet in force");
    const view = buildCountryView(getCountryByIso2("NG")!);
    view.riskV3.overlays.sanctions.coverageComplete = false;
    expect(countryBrief(view, when).restriction).toContain("incomplete");
  });
});
