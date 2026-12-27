import { describe, expect, it } from "vitest";
import { pageCountries } from "./countryView.js";
import { computeCountryRiskV3 } from "./countryRiskV3.js";
import { countryRiskMinimumScore, minimumScoreSentence } from "./countryRiskMinimumScore.js";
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

describe("minimum country scores", () => {
  it("raises Russia to 7.0 and Monaco to 5.0, and moves no other country", () => {
    const moved = pageCountries()
      .map((country) => computeCountryRiskV3(country.iso2))
      .filter((result) => result.score !== result.underlyingScore)
      .map((result) => ({ iso2: result.iso2, before: result.underlyingScore, after: result.score }))
      .sort((a, b) => b.iso2.localeCompare(a.iso2));
    expect(moved).toEqual(SCORE_RULE_CHANGE.moved.map(({ iso2, before, after }) => ({ iso2, before, after })));
    expect(computeCountryRiskV3("RU").band).toBe("very-high");
    expect(computeCountryRiskV3("MC").band).toBe("high");
    expect(computeCountryRiskV3("GB")).toMatchObject({ score: 2.4, band: "low", minimumScore: null });
  });

  it("never lowers a score and needs all three of the US, UK and EU for the higher minimum", () => {
    expect(countryRiskMinimumScore("RU", 8.6, broad)).toMatchObject({ value: 7, applied: false });
    expect(countryRiskMinimumScore("RU", 4, broad.slice(0, 2))).toMatchObject({ value: 5, applied: true });
    expect(countryRiskMinimumScore("RU", 4, broad.map((item) => ({ ...item, tier: "targeted" as const })))).toMatchObject({ value: 5 });
    expect(countryRiskMinimumScore("GB", 2.4, broad)).toBeNull();
    expect(countryRiskMinimumScore("RU", null, broad)).toBeNull();
  });

  it("explains itself and keeps the sums honest", () => {
    const russia = computeCountryRiskV3("RU");
    expect(minimumScoreSentence(russia)).toBe("Raised from 4.6 to our 7.0 minimum because it is on the EU high-risk list and under broad US, UK and EU sanctions.");
    expect(russia.arithmetic).toMatch(/= 4\.6; raised to the 7\.0 minimum/);
    expect(russia.sensitivity).toMatchObject({ nearThreshold: false, scoreRange: null });
    const calculation = buildCountryRiskV3PublicExplanation(russia).calculation!;
    expect(calculation.total).toBe(4.6);
    expect(calculation.minimum?.value).toBe(7);
    expect(buildCountryRiskV3PublicExplanation(computeCountryRiskV3("GB")).calculation!.minimum).toBeNull();
  });

  it("announces the move as our rule change, not as news about the country", () => {
    const events = buildCountryChanges().filter((event) => event.title.includes("minimum-score rule"));
    expect(events.map((event) => event.iso2).sort()).toEqual(["MC", "RU"]);
    const snapshots = [
      { date: "2026-12-21", scores: { RU: 4.6, FR: 3 }, methodologyVersion: "3.1.0" },
      { date: "2026-12-28", scores: { RU: 7, FR: 3.6 }, methodologyVersion: "3.2.0" },
    ];
    expect(scoreDeltaEvents(snapshots).map((event) => event.iso2)).toEqual(["FR"]);
    const movers = computeMovers(1, snapshots, []);
    expect(movers.status === "ready" && movers.risers.map((mover) => mover.iso2)).toEqual(["FR"]);
  });

  it("tells a watcher when it was our rule, and still reports real moves across the version change", () => {
    const snapshot = (iso2: string) => countrySnapshot(getCountryByIso2(iso2)!);
    const monaco = snapshot("MC");
    const old = { ...monaco, score: 4.7, methodology: "3.1.0", dueDiligence: "Standard + Enhanced Checks" };
    expect(snapshotChanges("Monaco", old, monaco, "MC").map((change) => change.what))
      .toEqual(["Recommended due diligence (we changed our scoring rule)"]);
    const france = snapshot("FR");
    expect(snapshotChanges("France", { ...france, score: france.score! - 1, methodology: "3.1.0" }, france, "FR").map((change) => change.what))
      .toEqual(["Risk score"]);
    expect(buildCountryDecisionPackEvidence("RU", new Date()).baseline.minimumNote).toContain("7.0 minimum");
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
