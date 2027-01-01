import { describe, expect, it } from "vitest";
import { pageCountries } from "./countryView.js";
import { computeCountryRiskV3 } from "./countryRiskV3.js";
import { countryRiskMinimumScore, countryRiskMinimumScoreV4, minimumScoreSentence } from "./countryRiskMinimumScore.js";
import { getApprovedSanctions } from "./sanctionsApprovedData.js";
import { EU_HIGH_RISK_LIST } from "./euHighRiskList.js";
import { getCountryByIso2 } from "./countries.js";
import { SCORE_RULE_CHANGE } from "./countryRiskMethodology.js";
import { buildCountryRiskV3PublicExplanation } from "./countryRiskV3Presentation.js";
import { compareEuHighRiskList, parseEuHighRiskTable } from "../../scripts/country-risk/check-eu-high-risk-list.js";
import { buildCountryChanges, scoreDeltaEvents } from "./countryChanges.js";
import { computeMovers } from "./scoreMovers.js";
import { countrySnapshot, snapshotChanges } from "./countryWatchSnapshot.js";
import { buildCountryDecisionPackEvidence } from "./countryDecisionPack.js";

const broad = [{ imposer: "OFAC", tier: "sectoral" }, { imposer: "UK", tier: "sectoral" }, { imposer: "EU", tier: "comprehensive" }] as const;
const asOf = new Date("2026-12-29T12:00:00Z");
const approved = (iso: string) => getApprovedSanctions(iso)?.programs ?? [];

describe("minimum country scores", () => {
  it("raises only the five weighted values below a reviewed minimum", () => {
    const moved = pageCountries()
      .map((country) => computeCountryRiskV3(country.iso2, { asOf }))
      .filter((result) => result.score !== result.underlyingScore)
      .map((result) => ({ iso2: result.iso2, before: result.underlyingScore, after: result.score }))
      .sort((a, b) => b.iso2.localeCompare(a.iso2));
    expect(moved).toEqual([
      { iso2: "VG", before: 4.8, after: 5 },
      { iso2: "TT", before: 4.8, after: 5 },
      { iso2: "RU", before: 4.5, after: 8 },
      { iso2: "MM", before: 7.2, after: 8 },
      { iso2: "MC", before: 4.1, after: 5 },
      { iso2: "CU", before: 4.3, after: 5 },
      { iso2: "BY", before: 4.7, after: 7 },
    ]);
    expect(computeCountryRiskV3("RU", { asOf }).band).toBe("very-high");
    expect(computeCountryRiskV3("MC").band).toBe("high");
    expect(computeCountryRiskV3("GB")).toMatchObject({ score: 2.3, band: "low", minimumScore: null });
  });

  it("retains the established EU list and broad sanctions safety net", () => {
    expect(countryRiskMinimumScore("RU", 8.6, broad)).toMatchObject({ value: 7, applied: false });
    expect(countryRiskMinimumScore("RU", 4, broad.slice(0, 2))).toMatchObject({ value: 5, applied: true });
    expect(countryRiskMinimumScore("RU", 4, broad.map((item) => ({ ...item, tier: "targeted" as const })))).toMatchObject({ value: 5 });
    expect(countryRiskMinimumScore("GB", 2.4, broad)).toBeNull();
    expect(countryRiskMinimumScore("RU", null, broad)).toBeNull();
  });

  it("preserves every existing minimum, including provisional and above-minimum ratings", () => {
    for (const { iso2 } of pageCountries()) {
      const result = computeCountryRiskV3(iso2, { asOf });
      const prior = countryRiskMinimumScore(iso2, result.underlyingScore, approved(iso2));
      expect(result.minimumScore?.value ?? 0, iso2).toBeGreaterThanOrEqual(prior?.value ?? 0);
      if (result.underlyingScore !== null) {
        expect(result.score, iso2).toBe(Math.max(result.underlyingScore, result.minimumScore?.value ?? 0));
      }
    }
    for (const [iso, score] of [["IR", 8.6], ["KP", 8.6]] as const) {
      expect(computeCountryRiskV3(iso, { asOf })).toMatchObject({
        score, status: "provisional", minimumScore: { value: 8, applied: false },
      });
    }
    expect(computeCountryRiskV3("VE", { asOf })).toMatchObject({ score: 7.8, minimumScore: { value: 7, applied: false } });
  });

  it("counts each authority once per financial restriction, irrespective of the EU AML list", () => {
    const european = approved("RU").filter(p => p.imposer !== "OFAC");
    expect(countryRiskMinimumScoreV4("RU", 4.5, european, false, asOf)).toMatchObject({
      value: 8, applied: true, checkedAt: "2026-12-29",
    });
    const uk = european.filter(p => p.imposer === "UK");
    expect(countryRiskMinimumScoreV4("RU", 4.5, [...uk, ...uk], false, asOf)).toBeNull();
    expect(countryRiskMinimumScoreV4("RU", null, approved("RU"), true, asOf)).toBeNull();
    expect(countryRiskMinimumScoreV4("BY", 4.9, approved("BY"), false, asOf)?.evidence?.map(e => e.authority)).toEqual(["EU", "UK"]);
    expect(countryRiskMinimumScoreV4("BY", 4.7, approved("BY"), false, asOf)).toMatchObject({ value: 7, applied: true });
    expect(countryRiskMinimumScoreV4("BY", 7.3, approved("BY"), false, asOf)).toMatchObject({ value: 7, applied: false });
    expect(countryRiskMinimumScoreV4("RU", 8.3, approved("RU"), true, asOf)).toMatchObject({ value: 8, applied: false });
    // Belarus's OFAC programme is not a second central-bank measure.
    expect(countryRiskMinimumScoreV4("BY", 4.9, approved("BY").filter(p => p.imposer !== "UK"), false, asOf)).toBeNull();
    expect(countryRiskMinimumScoreV4("BY", 4.9, approved("BY"), false, new Date("2027-03-01"))).toBeNull();
    expect(countryRiskMinimumScoreV4("NG", 4.5, approved("RU"), false, asOf)).toBeNull();
  });

  it("states the US nexus and rejects unsupported, premature or unrelated Cuba controls", () => {
    const cuba = approved("CU");
    const result = computeCountryRiskV3("CU", { asOf });
    expect(result.minimumScore).toMatchObject({ value: 5, checkedAt: "2026-12-29", sourceUrl: "https://ofac.treasury.gov/faqs/736" });
    expect(minimumScoreSentence(result)).toContain("US exposure, not a blanket UK or EU ban");
    expect(countryRiskMinimumScoreV4("CU", 4.5, cuba, false, new Date("2026-12-28"))).toBeNull();
    expect(countryRiskMinimumScoreV4("CU", 4.5, broad, false, asOf)).toBeNull();
    expect(countryRiskMinimumScoreV4("CU", 4.5, [], false, asOf)).toBeNull();
    const excluded: Array<Partial<typeof cuba[number]>> = [
      { tier: "targeted" }, { program: "Other" }, { measures: [] },
      { legalEffectiveFrom: "2027-01-01" }, { legalEffectiveTo: "2026-12-28" },
    ];
    for (const change of excluded) {
      expect(countryRiskMinimumScoreV4("CU", 4.5, [{ ...cuba[0], ...change }], false, asOf)).toBeNull();
    }
  });

  it("explains itself and keeps the sums honest", () => {
    const russia = computeCountryRiskV3("RU", { asOf });
    expect(minimumScoreSentence(russia)).toBe("Raised from 4.5 to our 8.0 minimum because it is subject to restrictions on central bank reserves and specific banks in multiple jurisdictions.");
    expect(russia.arithmetic).toMatch(/= 4\.5; raised to the 8\.0 minimum/);
    expect(russia.sensitivity).toMatchObject({ nearThreshold: false, scoreRange: null });
    const calculation = buildCountryRiskV3PublicExplanation(russia).calculation!;
    expect(calculation.total).toBe(4.5);
    expect(calculation.minimum?.value).toBe(8);
    expect(buildCountryRiskV3PublicExplanation(computeCountryRiskV3("GB")).calculation!.minimum).toBeNull();
  });

  it("retains the V3.2 event without treating it as V4 news", () => {
    const events = buildCountryChanges().filter((event) => event.title.includes("minimum-score rule"));
    expect(SCORE_RULE_CHANGE.version).toBe("3.2.0");
    expect(events.map((event) => event.iso2).sort()).toEqual(["MC", "RU"]);
    const snapshots = [
      { date: "2026-12-21", scores: { RU: 4.6, FR: 3 }, methodologyVersion: "3.1.0" },
      { date: "2026-12-28", scores: { RU: 7, FR: 3.6 }, methodologyVersion: "3.2.0" },
    ];
    expect(scoreDeltaEvents(snapshots)).toEqual([]);
    expect(computeMovers(1, snapshots, []).status).toBe("insufficient");
    const prior = [...snapshots,
      { date: "2026-12-29", scores: { RU: 7, FR: 3 }, methodologyVersion: "4.0.0" },
      { date: "2027-01-05", scores: { RU: 7, FR: 3.6 }, methodologyVersion: "4.0.0" },
    ];
    expect(scoreDeltaEvents(prior, 0.5, "4.0.0").map(event => event.iso2)).toEqual(["FR"]);
    const previousMovers = computeMovers(1, prior, [], 10, "4.0.0");
    expect(previousMovers.status === "ready" && previousMovers.risers.map(mover => mover.iso2)).toEqual(["FR"]);
    const rebase = [...prior,
      { date: "2027-01-06", scores: { RU: 8, FR: 3 }, methodologyVersion: "4.3.0" },
    ];
    expect(scoreDeltaEvents(rebase)).toEqual([]);
    expect(computeMovers(1, rebase, []).status).toBe("insufficient");
    const current = [...rebase,
      { date: "2027-01-13", scores: { RU: 8, FR: 3.6 }, methodologyVersion: "4.3.0" },
    ];
    expect(scoreDeltaEvents(current).map(event => event.iso2)).toEqual(["FR"]);
    const movers = computeMovers(1, current, []);
    expect(movers.status === "ready" && movers.risers.map((mover) => mover.iso2)).toEqual(["FR"]);
  });

  it("attributes the historical Monaco minimum and does not misreport the V4 rebase as a score movement", () => {
    const snapshot = (iso2: string) => countrySnapshot(getCountryByIso2(iso2)!);
    const monaco = { ...snapshot("MC"), methodology: "3.2.0" };
    const old = { ...monaco, score: 4.7, methodology: "3.1.0", dueDiligence: "Standard + Enhanced Checks" };
    expect(snapshotChanges("Monaco", old, monaco, "MC").map((change) => change.what))
      .toEqual(["Recommended due diligence (we changed our scoring rule)"]);
    const france = snapshot("FR");
    expect(snapshotChanges("France", { ...france, score: france.score! - 1, methodology: "3.2.0" }, france, "FR")).toEqual([]);
    expect(snapshotChanges("France", { ...france, score: france.score! - 1 }, france, "FR").map((change) => change.what))
      .toEqual(["Risk score"]);
    expect(buildCountryDecisionPackEvidence("RU", asOf).baseline.minimumNote).toContain("8.0 minimum");
  });

  it("holds only real countries and spots a change in the Commission's table", () => {
    expect(Object.keys(EU_HIGH_RISK_LIST)).toHaveLength(26);
    for (const iso2 of Object.keys(EU_HIGH_RISK_LIST)) expect(getCountryByIso2(iso2), iso2).toBeDefined();
    const html = `<table><tr><th>High-risk third country</th><th>Date of entry into force</th></tr>
      <tr><td><p>Democratic People's Republic of Korea (DPRK)</p></td><td>23 September 2016</td></tr>
      <tr><td>C&ocirc;te d&rsquo;Ivoire</td><td>5 August 2025</td></tr><tr><td>Atlantis</td><td>5 August 2025</td></tr></table>`;
    expect(parseEuHighRiskTable(html)).toEqual({ iso2: ["CI", "KP"], unknown: ["Atlantis"] });
    expect(compareEuHighRiskList(["IQ", "KP"], ["KP", "MC"])).toEqual({ added: ["IQ"], removed: ["MC"] });
  });
});
