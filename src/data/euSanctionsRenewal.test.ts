import { describe, expect, it } from "vitest";
import { getCountryByIso2 } from "./countries.js";
import { countryRecommendedChecks } from "./countryRecommendedChecks.js";
import { reviewRoute } from "./countrySanctionsReview.js";
import { buildCountryHubView, pageCountries } from "./countryView.js";
import { decisionFor, renewalCovers } from "./euSanctionsRenewal.js";
import { SANCTIONS_APPROVED_STATUS } from "./sanctionsApprovedData.js";
import { endBefore, OPEN_RENEWALS, regimeUrl, RENEWALS, renewalState, shiftDay, type Renewal } from "../test/euRenewals.js";
import { RECORD_MOMENT } from "../test/recordMoment.js";

// The day after the renewals were read. The rules are tested on a regime as the record held it before its renewal,
// so they do not depend on what the record says today.
const read = new Date("2027-01-02T12:00:00Z");
const lapsed = (renewal: Renewal) => ({
  imposer: "EU", tier: "sectoral", relationship: "direct-country-exposure", legalStatus: "active",
  legalEffectiveFrom: "2025-01-01", legalEffectiveTo: endBefore(renewal), officialGuidanceUrl: regimeUrl(renewal[1]),
} as const);
type Lapsed = Omit<ReturnType<typeof lapsed>, "legalEffectiveFrom" | "legalEffectiveTo"> & { legalEffectiveFrom: string; legalEffectiveTo: string };
const covered = (...programs: Lapsed[]) => ({ coverageComplete: true, sourceState: "current" as const, programs });
const of = (iso2: string) => RENEWALS.find(([code]) => code === iso2)!;
const titled = (renewals: readonly Renewal[]) => renewals.map((renewal) => [renewal[0], renewal[1], renewal] as const);

describe("EU decision dates supplement the approved programme without clearing checks", () => {
  it.each(titled(RENEWALS))("covers %s regime %i from the day it was read to the day it ends, and no other place", (iso2, _regime, renewal) => {
    const [, , , , , effectiveFrom, appliesUntil] = renewal;
    const programme = lapsed(renewal);
    // A renewal is not applied to a day before it took effect, or before it was read (1 January 2027).
    const first = effectiveFrom > "2027-01-01" ? effectiveFrom : "2027-01-01";
    expect(renewalCovers(iso2, programme, first)).toBe(true);
    expect(renewalCovers(iso2, programme, appliesUntil)).toBe(true);
    expect(renewalCovers(iso2, programme, shiftDay(first, -1))).toBe(false);
    expect(renewalCovers(iso2, programme, shiftDay(appliesUntil, 1))).toBe(false);
    expect(renewalCovers("VE", programme, first)).toBe(false);
  });

  it.each(titled(RENEWALS))("links %s regime %i to its decision", (iso2, regime, renewal) => {
    const [, , decision, adopted, published, effectiveFrom, appliesUntil] = renewal;
    const programme = lapsed(renewal);
    const found = decisionFor(iso2, programme);
    expect(found).toMatchObject({
      iso2, regime, decision, adopted, published, effectiveFrom, appliesUntil, checkedOn: "2027-01-01",
      recordedTo: programme.legalEffectiveTo, sourceSha256: expect.stringMatching(/^[a-f0-9]{64}$/),
      sourceUrl: `https://eur-lex.europa.eu/eli/dec/${decision}/oj/eng`,
    });
    expect(reviewRoute(covered(programme), read, iso2)).toEqual({
      route: "verify-measures", renewal: found, broadAuthorities: null, targetedProgramme: null,
    });
  });

  // The map gives an end date as midnight in Brussels. The record of 27 December 2026 held it as the day before.
  it.each(titled(RENEWALS))("binds %s regime %i to its old end date in either form, and to no other date", (iso2, _regime, renewal) => {
    const programme = lapsed(renewal);
    const brussels = endBefore(renewal);
    for (const recorded of [brussels, shiftDay(brussels, -1)]) {
      expect(decisionFor(iso2, { ...programme, legalEffectiveTo: recorded })).toMatchObject({ decision: renewal[2], appliesUntil: renewal[6], recordedTo: recorded });
    }
    for (const other of [shiftDay(brussels, -2), shiftDay(brussels, 1), renewal[6], null]) {
      expect(decisionFor(iso2, { ...programme, legalEffectiveTo: other }), String(other)).toBeUndefined();
    }
  });

  it("does not transfer a renewal to another country, regime or status", () => {
    const programme = lapsed(of("SD"));
    expect(decisionFor("BI", programme)).toBeUndefined();
    expect(decisionFor("SD", { ...programme, officialGuidanceUrl: regimeUrl(31) })).toBeUndefined();
    expect(decisionFor("SD", { ...programme, legalStatus: "suspended" })).toBeUndefined();
    expect(decisionFor("SD", { ...programme, relationship: "situation-related" })).toBeUndefined();
    expect(decisionFor("SD", { ...programme, imposer: "UN" })).toBeUndefined();
    const unresolved = { route: "verify-instrument-dates", broadAuthorities: null, targetedProgramme: null };
    expect(reviewRoute(covered(programme), read)).toEqual(unresolved);
    expect(reviewRoute(covered(programme), read, "BI")).toEqual(unresolved);
    const second = { ...programme, officialGuidanceUrl: regimeUrl(31), legalEffectiveTo: "2026-12-31" };
    expect(reviewRoute(covered(programme, second), read, "SD")).toEqual(unresolved);
    expect(reviewRoute(covered(second, programme), read, "SD")).toEqual(unresolved);
  });

  it("respects coverage, review date and inclusive end date even with a matching decision", () => {
    const programme = lapsed(of("BI"));
    const overlay = covered(programme);
    const incomplete = { route: "verify-coverage", broadAuthorities: null, targetedProgramme: null };
    expect(reviewRoute({ ...overlay, sourceState: "stale" }, read, "BI")).toEqual(incomplete);
    expect(reviewRoute({ ...overlay, coverageComplete: false }, read, "BI")).toEqual(incomplete);
    const future = { ...programme, legalEffectiveFrom: "2027-01-03" };
    expect(reviewRoute(covered(future), read, "BI").route).toBe("verify-instrument-dates");
    const at = (day: string) => reviewRoute(overlay, new Date(day), "BI");
    expect(at("2026-12-31").route).toBe("verify-instrument-dates");
    expect(at("2027-01-01").route).toBe("verify-measures");
    expect(at("2027-10-31").route).toBe("verify-measures");
    expect(at("2027-11-01").route).toBe("verify-instrument-dates");
  });
});

// The weekly update replaces the record, and the EU's map shows a renewal in its own time. These follow the record.
describe("EU renewals on the published record", () => {
  it("knows every end date the record gives for a renewed regime", () => {
    // "unknown" is a date the entry does not recognise: the renewal would have silently stopped being shown.
    for (const renewal of RENEWALS) expect(renewalState(renewal), renewal[0]).not.toBe("unknown");
    // A renewal is matched by the map's address for its regime. If the record stopped giving addresses in this form,
    // every renewal would go unmatched without any date looking wrong.
    const addresses = SANCTIONS_APPROVED_STATUS.flatMap(place => place.programs.map(p => p.officialGuidanceUrl ?? ""));
    expect(addresses.filter(address => /^https:\/\/sanctionsmap\.eu\/api\/v1\/regime\/\d+\?lang=en$/.test(address)).length).toBeGreaterThan(20);
  });

  it.each(titled(OPEN_RENEWALS))("shows %s regime %i its decision while the record gives the old end date", (iso2, regime, renewal) => {
    const country = getCountryByIso2(iso2)!;
    const overlay = buildCountryHubView(country, RECORD_MOMENT).riskV3.overlays.sanctions;
    const programme = overlay.programs.find(p => p.officialGuidanceUrl === regimeUrl(regime))!;
    const found = decisionFor(iso2, programme);
    expect(found).toMatchObject({ decision: renewal[2], appliesUntil: renewal[6], recordedTo: programme.legalEffectiveTo });
    expect(reviewRoute(overlay, RECORD_MOMENT, iso2)).toEqual({
      route: "verify-measures", renewal: found, broadAuthorities: null, targetedProgramme: null,
    });
    expect(countryRecommendedChecks(country, RECORD_MOMENT)).toMatchObject({ enhancedScope: "every", euRenewal: found });
  });

  it("publishes a renewal on no other country checklist", () => {
    const countries = pageCountries();
    expect(new Set(countries.map(c => c.iso2)).size).toBe(218);
    const matches = countries.filter(c => "euRenewal" in countryRecommendedChecks(c, RECORD_MOMENT));
    expect(matches.map(c => c.iso2).sort()).toEqual(OPEN_RENEWALS.map(([iso2]) => iso2));
  });
});
