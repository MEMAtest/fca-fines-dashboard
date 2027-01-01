import { describe, expect, it } from "vitest";
import { computeCountryRiskCurrent } from "./countryRiskMethodology.js";
import { countryRiskMinimumScore, countryRiskMinimumScoreV4, minimumScoreSentence } from "./countryRiskMinimumScore.js";
import { computeCountryRiskV3 } from "./countryRiskV3.js";
import { estimateGovernance } from "./estimatedGovernance.js";

const current = (iso2: string) => computeCountryRiskCurrent(iso2);

describe("estimated governance for dependent territories (4.3.0)", () => {
  it("applies to exactly the eight territories, with their scores and bands", () => {
    const expected = {
      GG: [3, "moderate"], IM: [4, "moderate"], GI: [4, "moderate"], MS: [4.1, "moderate"],
      TC: [4.4, "moderate"], CW: [4.6, "moderate"], SX: [5.5, "high"], VG: [5, "high"],
    } as const;
    for (const [iso2, [score, band]] of Object.entries(expected)) {
      const result = current(iso2);
      expect(result, iso2).toMatchObject({ score, band, status: "provisional", resultKind: "provisional", confidence: "low" });
      for (const pillar of [result.pillars.governance, result.pillars.stability!]) {
        expect(pillar, iso2).toMatchObject({ coverageStatus: "estimated", evidenceCount: 0 });
        expect(pillar.explanation, iso2).toMatch(/^Estimated\. /);
      }
      expect(result.limitingReasons.join(" "), iso2).toContain("are estimated");
      expect(result.arithmetic, iso2).toContain("Governance and political stability are estimated.");
    }
  });

  it("applies the minimum after the estimate", () => {
    expect(current("VG")).toMatchObject({ underlyingScore: 4.8, score: 5, minimumScore: { applied: true, value: 5 } });
  });

  it("takes the weakest figure in the family, and nothing when the family has none", () => {
    const own = undefined;
    const family = [
      { iso2: "AA", name: "Parent", governance: { cc: 80, rl: 80, rq: 80, ge: 80, pv: 80, va: 80 } },
      { iso2: "BB", name: "Territory", governance: { cc: 60, rl: 60, rq: 60, ge: 60, pv: 90, va: 60 } },
    ];
    expect(estimateGovernance("GG", own, family)).toMatchObject({ governance: { from: { iso2: "BB" } }, stability: { score: 2, from: { iso2: "AA" } } });
    expect(estimateGovernance("GG", own, [])).toBeNull();
    expect(estimateGovernance("VA")).toBeNull();
    expect(current("VA").pillars.governance.score).toBeNull();
  });
});

describe("FATF list minimums (4.3.0)", () => {
  it("raises Myanmar to the call for action minimum", () => {
    expect(current("MM")).toMatchObject({ underlyingScore: 7.2, score: 8, band: "very-high" });
    expect(minimumScoreSentence(current("MM"))).toBe("Raised from 7.2 to our 8.0 minimum because it is subject to a FATF call for action.");
  });

  it("sets 5.0 for increased monitoring and 8.0 for a call for action", () => {
    for (const minimum of [countryRiskMinimumScore, countryRiskMinimumScoreV4]) {
      const call = (listing: "increased-monitoring" | "call-for-action" | null) => minimum === countryRiskMinimumScore
        ? countryRiskMinimumScore("GB", 2, [], false, listing) : countryRiskMinimumScoreV4("GB", 2, [], false, undefined, listing);
      expect(call("increased-monitoring")).toMatchObject({ value: 5, applied: true });
      expect(call("call-for-action")).toMatchObject({ value: 8, applied: true });
      expect(call(null)).toBeNull();
    }
  });

  it("names both reasons on a tie, the EU one first", () => {
    const reason = "on the EU high-risk list and under increased monitoring by the FATF";
    expect(countryRiskMinimumScore("GB", 4.8, [], true, "increased-monitoring")?.reason).toBe(reason);
    expect(countryRiskMinimumScoreV4("GB", 4.8, [], true, undefined, "increased-monitoring")?.reason).toBe(reason);
  });
});

describe("a FATF listing never lowers a rating (4.3.0)", () => {
  it("leaves the stand-in out where it is lower than governance", () => {
    for (const [iso2, score] of [["SS", 8], ["SY", 7.6], ["YE", 7.8]] as const) {
      const result = current(iso2);
      expect(result, iso2).toMatchObject({ score, band: "very-high", resultKind: "indicative-governance-proxy" });
      expect(result.pillars.icrg, iso2).toMatchObject({ score: null, appliedWeight: 0 });
      expect(result.limitingReasons.join(" "), iso2).toContain("A listing can raise a rating but never reduce it.");
    }
  });

  it("keeps the stand-in where it raises the result", () => {
    for (const iso2 of ["IR", "KP"]) {
      expect(current(iso2), iso2).toMatchObject({ score: 8.6, pillars: { icrg: { score: 9.5 } } });
    }
  });

  it("works from a supplied listing", () => {
    expect(computeCountryRiskV3("SS", { fatfStatus: null }).pillars.icrg.score).toBeNull();
  });
});

describe("jurisdictions added in 4.3.0", () => {
  it("publishes governance-only estimates that are not ranked", () => {
    for (const [iso2, score] of [["PR", 3.9], ["KI", 3.6], ["FM", 3.4], ["TV", 3.3]] as const) {
      expect(current(iso2), iso2).toMatchObject({ score, band: "moderate", status: "provisional", resultKind: "indicative-governance-proxy" });
    }
  });
});
