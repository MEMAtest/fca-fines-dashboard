import { describe, expect, it } from "vitest";
import { getCountryByIso2 } from "./countries.js";
import { countryRecommendedChecks } from "./countryRecommendedChecks.js";
import { reviewRoute } from "./countrySanctionsReview.js";
import { buildCountryHubView, pageCountries } from "./countryView.js";
import { decisionFor } from "./euSanctionsRenewal.js";

const asOf = new Date("2027-01-01T12:00:00Z");
// ISO, Sanctions Map regime, OJ decision, adoption, publication, entry into force, applies until.
const cases = [
  ["BI", 7, "2026/2197", "2026-09-28", "2026-09-29", "2026-09-30", "2027-10-31"],
  ["CD", 11, "2026/2731", "2026-12-10", "2026-12-11", "2026-12-11", "2027-12-12"],
  ["GN", 14, "2026/2317", "2026-10-13", "2026-10-14", "2026-10-15", "2027-10-27"],
  ["NE", 58, "2026/2277", "2026-10-09", "2026-10-12", "2026-10-13", "2027-10-24"],
  ["SD", 57, "2026/2261", "2026-10-09", "2026-10-09", "2026-10-10", "2027-10-10"],
] as const;

function fixture(iso2: string, regime: number) {
  const country = getCountryByIso2(iso2)!;
  const overlay = buildCountryHubView(country, asOf).riskV3.overlays.sanctions;
  const programme = overlay.programs.find(p => p.officialGuidanceUrl === `https://sanctionsmap.eu/api/v1/regime/${regime}?lang=en`)!;
  expect(programme, iso2).toBeDefined();
  return { country, overlay, programme };
}

describe("EU decision dates supplement the approved programme without clearing checks", () => {
  it.each(cases)("links %s regime %i to decision %s", (iso2, regime, decision, adopted, published, effectiveFrom, appliesUntil) => {
    const { country, overlay, programme } = fixture(iso2, regime);
    const renewal = decisionFor(iso2, programme);
    expect(renewal).toMatchObject({
      iso2, regime, decision, adopted, published, effectiveFrom, appliesUntil, checkedOn: "2027-01-01",
      recordedTo: programme.legalEffectiveTo, sourceSha256: expect.stringMatching(/^[a-f0-9]{64}$/),
      sourceUrl: `https://eur-lex.europa.eu/eli/dec/${decision}/oj/eng`,
    });
    expect(reviewRoute(overlay, asOf, iso2)).toEqual({
      route: "verify-measures", renewal, broadAuthorities: null, targetedProgramme: null,
    });
    expect(countryRecommendedChecks(country, asOf)).toMatchObject({ enhancedScope: "every", euRenewal: renewal });
  });

  it("does not transfer a renewal to another country, regime, status or snapshot date", () => {
    const { overlay, programme } = fixture("SD", 57);
    const other = fixture("SD", 31).programme;
    expect(decisionFor("BI", programme)).toBeUndefined();
    expect(decisionFor("SD", { ...programme, officialGuidanceUrl: other.officialGuidanceUrl })).toBeUndefined();
    expect(decisionFor("SD", { ...programme, legalStatus: "suspended" })).toBeUndefined();
    expect(decisionFor("SD", { ...programme, relationship: "situation-related" })).toBeUndefined();
    expect(decisionFor("SD", { ...programme, imposer: "UN" })).toBeUndefined();
    expect(decisionFor("SD", { ...programme, legalEffectiveTo: "2026-10-10" })).toBeUndefined();
    const unresolved = { route: "verify-instrument-dates", broadAuthorities: null, targetedProgramme: null };
    expect(reviewRoute(overlay, asOf)).toEqual(unresolved);
    expect(reviewRoute(overlay, asOf, "BI")).toEqual(unresolved);
    const second = { ...other, legalEffectiveTo: "2026-12-31" };
    expect(reviewRoute({ ...overlay, programs: [programme, second] }, asOf, "SD")).toEqual(unresolved);
    expect(reviewRoute({ ...overlay, programs: [second, programme] }, asOf, "SD")).toEqual(unresolved);
  });

  it("respects coverage, review date and inclusive end date even with a matching decision", () => {
    const { overlay, programme } = fixture("BI", 7);
    const incomplete = { route: "verify-coverage", broadAuthorities: null, targetedProgramme: null };
    expect(reviewRoute({ ...overlay, sourceState: "stale" }, asOf, "BI")).toEqual(incomplete);
    expect(reviewRoute({ ...overlay, coverageComplete: false }, asOf, "BI")).toEqual(incomplete);
    const future = { ...programme, legalEffectiveFrom: "2027-01-02" };
    expect(reviewRoute({ ...overlay, programs: [future] }, asOf, "BI").route).toBe("verify-instrument-dates");
    // Freeze source freshness so the temporal boundaries are checked independently.
    const at = (day: string) => reviewRoute(overlay, new Date(day), "BI");
    expect(at("2026-12-31").route).toBe("verify-instrument-dates");
    expect(at("2027-01-01").route).toBe("verify-measures");
    expect(at("2027-10-31").route).toBe("verify-measures");
    expect(at("2027-11-01").route).toBe("verify-instrument-dates");
  });

  it("publishes no renewal on the other 209 country checklists", () => {
    const countries = pageCountries();
    expect(new Set(countries.map(c => c.iso2)).size).toBe(218);
    const matches = countries.filter(c => "euRenewal" in countryRecommendedChecks(c, asOf));
    expect(matches.map(c => c.iso2).sort()).toEqual(cases.map(([iso2]) => iso2));
  });
});
