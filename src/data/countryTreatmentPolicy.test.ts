import { afterEach, describe, expect, it, vi } from "vitest";
import { getCountryByIso2 } from "./countries.js";
import { buildDecision } from "./countryDecision.js";
import { bandFor, bandLabel, scoreBreakdown } from "./countryRiskScore.js";
import { COUNTRY_TREATMENT_POLICY_VERSION, COUNTRY_TREATMENT_RELEASES, countryTreatmentPolicy } from "./countryTreatmentPolicy.js";
import { buildCountryHubView, buildCountryIndex, buildCountryView } from "./countryView.js";
import snapshots from "./scoreSnapshots.json" with { type: "json" };
import { DATES_TO_CHECK, RECORD_MOMENT } from "../test/recordMoment.js";

// The decision-impact review also caught six band changes with no score movement.
const toLower = "AD AT AU AW BZ CA CH CY DE DK FI HK IE IL IT JP KR LI MO MY NO NZ OM PT QA SE SM TW US UY".split(" ");
const toModerate = "AR AZ BB BG CO FJ GE KN PW ZM".split(" ");
const toHigh = "GA LA LR TG TO".split(" ");
const retained = [...toLower, ...toModerate, ...toHigh];
// Policy 1.1.0: the only releases from the 4.1.0 minimum, and the jurisdictions added since it.
const released: Record<string, string> = { SX: "high", CW: "moderate", TC: "moderate", GI: "moderate", IM: "moderate", MS: "moderate" };
const added = ["FM", "KI", "PR", "TV"];

describe("country checks after the V4.2 change of method", () => {
  afterEach(() => vi.useRealTimers());

  it("matches the published V4.1 decision minimum for every other jurisdiction without reclassifying provisional results", () => {
    const before = snapshots.find((s) => s.date === "2026-12-30" && s.methodologyVersion === "4.1.0")!;
    const index = buildCountryIndex();
    expect(Object.keys(before.scores)).toHaveLength(214);
    expect(index).toHaveLength(218);
    for (const { country: { iso2 }, band } of index) {
      if (added.includes(iso2)) {
        expect(countryTreatmentPolicy(iso2, "low").controlBand, iso2).toBe("moderate");
        continue;
      }
      const score = before.scores[iso2 as keyof typeof before.scores];
      if (typeof score !== "number") throw new Error(`Missing V4.1 baseline for ${iso2}`);
      const expected = released[iso2] ?? (iso2 === "AS" || iso2 === "GU" ? "moderate" : bandFor(score));
      expect(countryTreatmentPolicy(iso2, "low").controlBand, iso2).toBe(expected);
      expect(countryTreatmentPolicy(iso2, band).retained, iso2).toBe(retained.includes(iso2));
    }
  });

  it("records the six releases and asks for no retained checks on them", () => {
    expect(COUNTRY_TREATMENT_POLICY_VERSION).toBe("1.1.0");
    expect(Object.fromEntries(COUNTRY_TREATMENT_RELEASES.map((r) => [r.code, r.to]))).toEqual(released);
    const index = buildCountryIndex();
    for (const release of COUNTRY_TREATMENT_RELEASES) {
      expect(release.reviewed).toBe("2027-01-01");
      expect(release.reason).toBeTruthy();
      const band = index.find((e) => e.country.iso2 === release.code)!.band;
      expect(countryTreatmentPolicy(release.code, band), release.code)
        .toEqual({ controlBand: band, retained: false, note: null });
    }
    // A lower rating on its own still never removes a check.
    expect(countryTreatmentPolicy("SX", "low")).toMatchObject({ controlBand: "high", retained: true });
    expect(countryTreatmentPolicy("VG", "moderate")).toMatchObject({ controlBand: "high", retained: true });
    expect(countryTreatmentPolicy("GG", "low")).toMatchObject({ controlBand: "moderate", retained: true });
  });

  it("cannot cap stricter checks, turn missing evidence into a rating or skip an unknown country", () => {
    expect(countryTreatmentPolicy("GB", "high")).toEqual({ controlBand: "high", retained: false, note: null });
    expect(countryTreatmentPolicy(" ar ", "very-high").controlBand).toBe("very-high");
    expect(countryTreatmentPolicy("LA", null).controlBand).toBeNull();
    const unscored = buildDecision({
      name: "United Kingdom", iso2: "GB", scoreAvailable: true,
      riskResult: { score: null, band: null, status: "insufficient-data" },
      breakdown: scoreBreakdown("GB"), enforcementAssessed: false,
      sanctionsCoverageComplete: false, lastPlenary: "2026-10",
    });
    expect(unscored).toMatchObject({
      treatmentHeadline: "More Information Needed", enhancedScope: "every", enhancedScopeOutsideEu: "every",
    });
    for (const code of [undefined, "", "ZZ", "constructor"]) {
      expect(() => countryTreatmentPolicy(code, "low")).toThrow(/reviewed country treatment/);
    }
  });

  it("preserves screening and both scopes when instrument dates need checking, without claiming measures are current", () => {
    const when = RECORD_MOMENT;
    const pending: string[] = [];
    for (const { country } of buildCountryIndex()) {
      const canonical = buildCountryView(country).decision;
      const hub = buildCountryHubView(country, when);
      const { decision } = hub;
      expect(decision.treatmentPolicyVersion).toBe("1.1.0");
      expect(decision.treatmentHeadline, country.iso2).toBe(canonical.treatmentHeadline);
      expect(decision.enhancedScope, country.iso2).toBe(canonical.enhancedScope);
      expect(decision.enhancedScopeOutsideEu, country.iso2).toBe(canonical.enhancedScopeOutsideEu);
      // A comprehensive programme whose dates need checking is not claimed as current. Its first check becomes the
      // general one, which still asks for prohibitions, licences and exemptions before any dealing.
      const general = "Check prohibitions, licences and exemptions before any dealing and screen every party";
      expect(decision.treatmentChecklist, country.iso2).toEqual(hub.sanctionsCoverageComplete ? canonical.treatmentChecklist
        : canonical.treatmentChecklist.map(line => line.includes("(comprehensive programme)") ? general : line));
      if (hub.sanctionsCoverageComplete) continue;
      pending.push(country.iso2);
      expect(hub.riskCurrent.asOf).toBe(when.toISOString());
      expect(hub.publicSurface.asOf).toBe(when.toISOString());
      expect(hub.sanctionsTier).toBeUndefined();
      expect(decision.enhancedScopeOutsideEu).toBe("every");
      // The treatment keeps its own opening words (senior approval for most, restriction or prohibition for Iran)
      // and adds the sanctions check to them.
      expect(decision.treatment, country.iso2).toContain(canonical.treatment.split(". ")[0]);
      expect(decision.treatment).toContain("Check the current sanctions position");
      expect(decision.treatmentChecklist.join(" "), country.iso2).toMatch(/Screen parties, owners and cargo|screen every party/);
      expect(decision.treatmentOverlays.join(" ")).toContain("not complete");
      expect(hub.sectorExposure.find((item) => item.sector === "Trade & export controls")?.rationale)
        .toContain("Verify sanctions dates");
    }
    // Five places when this was written (BI, CD, GN, NE, SD): the ones whose recorded dates had passed.
    expect(pending.sort()).toEqual(DATES_TO_CHECK);
  });

  it("keeps all 45 recommendations on map and hub, including the scope outside the EU", () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(RECORD_MOMENT);
    for (const iso2 of retained) {
      const country = getCountryByIso2(iso2)!;
      const target = toLower.includes(iso2) ? "low" : toModerate.includes(iso2) ? "moderate" : "high";
      const scope = toHigh.includes(iso2) ? "every" : "triggers";
      for (const { decision, riskCurrent } of [buildCountryView(country), buildCountryHubView(country)]) {
        expect(riskCurrent.band, iso2).toBe(target);
        expect(decision.verdictHeadline, iso2).toMatch(new RegExp(`^${bandLabel(target)} country risk`));
        expect(decision.verdictParagraph, iso2).toContain("additional scrutiny");
        expect(decision.treatmentNote, iso2).toContain("Keep the existing checks");
        expect(decision.treatmentHeadline, iso2).toBe(target === "low" ? "Standard + Enhanced Checks" : "Enhanced Due Diligence");
        expect([decision.enhancedScope, decision.enhancedScopeOutsideEu], iso2).toEqual([scope, scope]);
        expect(decision.mitigatingFactors.join(" "), iso2).not.toContain("institutional quality are relatively strong");
        expect(decision.businessImpact.map((row) => row.driver).join(" "), iso2).not.toContain("country-risk band applies");
        expect(decision.businessImpact.find((row) => row.activity === "Ongoing monitoring")?.level, iso2)
          .toBe(target === "low" ? "Elevated" : "Enhanced");
        if (target === "low") {
          expect(decision.treatmentChecklist, iso2).toContain("Document transaction purpose and source of funds");
          const sensitive = ["AD", "CY", "DK", "JP", "PT", "KR", "UY"].includes(iso2);
          expect(decision.treatmentNote?.includes("full assessment dates from"), iso2).toBe(sensitive);
        }
      }
    }
  });
});
