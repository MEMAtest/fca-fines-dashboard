import { describe, it, expect } from "vitest";
import { getCountryByIso2 } from "./countries.js";
import { buildCountryIndex, buildCountryView } from "./countryView.js";
import { buildCountryFaqs } from "./countryFaq.js";
import { buildSanctionsStatement, sanctionsCheckedDate, sanctionsGroup, SCREENING_LINE } from "./countrySanctionsStatement.js";
import {
  DOMESTIC_SANCTIONS_REGIMES,
  domesticSanctionsCountries,
  getDomesticSanctionsRegime,
} from "./domesticSanctionsRegimes.js";
import { SANCTIONS_APPROVED_SNAPSHOT } from "./sanctionsApprovedData.js";

function stmt(iso2: string) {
  const view = buildCountryView(getCountryByIso2(iso2)!);
  return buildSanctionsStatement({
    name: view.country.name,
    iso2,
    sanctions: view.sanctions,
    coverageComplete: view.sanctionsCoverageComplete,
  });
}

const BANNED = /legal treatment overlay|direct country-level|No direct programme|None identified|\bmay\b|stale/i;

describe("domestic sanctions regimes data", () => {
  it("has official https sources, list names and a review date for every entry", () => {
    for (const regime of DOMESTIC_SANCTIONS_REGIMES) {
      expect(regime.iso2.length).toBeGreaterThan(0);
      expect(regime.laws.length).toBeGreaterThan(0);
      expect(regime.listName.length).toBeGreaterThan(3);
      expect(regime.sourceUrl).toMatch(/^https:\/\//);
      expect(regime.listUrl).toMatch(/^https:\/\//);
      expect(regime.reviewed).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    }
  });
  it("covers Canada, the UK, the US and EU members, and nothing for unlisted countries", () => {
    expect(getDomesticSanctionsRegime("CA")?.laws.join(" ")).toContain("Special Economic Measures Act");
    expect(getDomesticSanctionsRegime("CA")?.laws.join(" ")).toContain("Magnitsky");
    expect(getDomesticSanctionsRegime("CA")?.laws.join(" ")).toContain("United Nations Act");
    expect(getDomesticSanctionsRegime("GB")).toBeDefined();
    expect(getDomesticSanctionsRegime("US")).toBeDefined();
    expect(getDomesticSanctionsRegime("FR")?.supranational).toBe("EU");
    for (const iso of ["AU", "CH", "JP"]) expect(getDomesticSanctionsRegime(iso)).toBeDefined();
    expect(getDomesticSanctionsRegime("AU")?.laws).toContain("Autonomous Sanctions Act 2011");
    expect(getDomesticSanctionsRegime("CH")?.laws).toContain("Embargo Act (EmbA)");
    expect(getDomesticSanctionsRegime("JP")?.laws).toContain("Foreign Exchange and Foreign Trade Act");
    expect(getDomesticSanctionsRegime("NO")?.laws.join(" ")).toContain("sanksjonsloven");
    expect(getDomesticSanctionsRegime("NO")?.sourceUrl).toBe("https://lovdata.no/dokument/NL/lov/2021-04-16-18");
    expect(getDomesticSanctionsRegime("NO")?.listName).not.toMatch(/consolidated/i);
    expect(getDomesticSanctionsRegime("NG")).toBeUndefined();
    expect(domesticSanctionsCountries()).toContain("DE");
  });
});

describe("sanctions statement wording", () => {
  it("uses the promoted snapshot date as the single check date", () => {
    expect(sanctionsCheckedDate()).toBe(SANCTIONS_APPROVED_SNAPSHOT.effectiveAt);
  });

  it("(a) Canada: not under country sanctions, plus its own regime", () => {
    const s = stmt("CA");
    expect(s.headline).toBe(`Canada is not under UN, UK, EU or US country sanctions.`);
    expect(s.domestic).toBe(
      "Canada's own sanctions: Special Economic Measures Act, Justice for Victims of Corrupt Foreign Officials Act (Sergei Magnitsky Law), United Nations Act. Official list: Consolidated Canadian Autonomous Sanctions List.",
    );
    expect(s.screening).toBe(SCREENING_LINE);
    for (const text of [s.headline, s.domestic!, s.screening]) expect(text).not.toMatch(BANNED);
  });

  it("(b) Iran and North Korea: comprehensive sanctions, named imposers", () => {
    for (const iso2 of ["IR", "KP"]) {
      const s = stmt(iso2);
      expect(s.state).toBe("comprehensive");
      expect(s.headline).toMatch(/is under comprehensive sanctions from the US/);
      expect(s.headline).not.toMatch(BANNED);
    }
  });

  it("(c) targeted or sectoral: states who imposes what", () => {
    const ve = stmt("VE");
    expect(ve.headline).toBe(`Venezuela is under sectoral sanctions from the US, UK and EU.`);
    const ru = stmt("RU");
    expect(ru.state).not.toBe("none");
    expect(ru.headline).not.toMatch(BANNED);
  });

  it("(d) no sanctions and no domestic entry: says nothing about a domestic regime", () => {
    const s = stmt("NG");
    expect(s.headline).toBe(`Nigeria is not under UN, UK, EU or US country sanctions.`);
    expect(s.domestic).toBeNull();
    expect(s.domesticRegime).toBeUndefined();
  });

  it("FAQ answer carries all three parts for Canada, in one place", () => {
    const view = buildCountryView(getCountryByIso2("CA")!);
    const answer = buildCountryFaqs(view).find((f) => f.question.includes("subject to sanctions"))!.answer;
    expect(answer).toContain("No. Canada is not under UN, UK, EU or US country sanctions");
    expect(answer).toContain("Consolidated Canadian Autonomous Sanctions List");
    expect(answer.split(SCREENING_LINE).length).toBe(2);
  });
});

describe("arms embargo wording", () => {
  it("calls China's sector-wide measures arms embargoes, not sectoral sanctions", () => {
    const cn = stmt("CN");
    expect(cn.short).toBe("Arms embargo in force");
    expect(cn.headline).toBe("China is under arms embargoes from the UK and EU and targeted sanctions from the US.");
    expect(cn.state).toBe("sectoral");
  });

  it("calls Lebanon's and Zimbabwe's sector-wide measures arms embargoes", () => {
    expect(stmt("LB").short).toBe("Arms embargo in force");
    expect(stmt("ZW").short).toBe("Arms embargo in force");
    expect(stmt("ZW").headline).toContain("arms embargoes from the UK and EU");
  });

  it("keeps the label where wider sectoral measures apply", () => {
    expect(stmt("VE").short).toBe("Sectoral sanctions in force");
  });
});

describe("old claims rules", () => {
  it("does not call a rule on old claims sanctions on the country", () => {
    for (const code of ["RS", "ME"]) {
      const statement = stmt(code);
      expect(statement.state, code).toBe("none");
      expect(statement.oldClaimsOnly, code).toBe(true);
      expect(statement.short, code).toBe("Old claims rule only");
      expect(statement.headline, code).toContain("is not under UN, UK, EU or US country sanctions. One EU rule still bars settling certain old claims");
      expect(statement.headline, code).not.toMatch(/sectoral/i);
    }
  });

  it("shows no sanctions tier for them on the list and map, and a low trade row", () => {
    const view = buildCountryView(getCountryByIso2("RS")!);
    expect(view.sanctionsTier).toBeUndefined();
    expect(view.sectorExposure.find((row) => row.sector === "Trade & export controls")).toMatchObject({ level: "Low" });
    expect(view.attribution.sanctions.imposers.find((row) => row.imposer === "EU")).toMatchObject({ active: true, tierLabel: "Old claims rule" });
    expect(buildCountryIndex().find((entry) => entry.country.iso2 === "ME")?.sanctionsTier).toBeUndefined();
  });

  it("leaves the recommended treatment as it was", () => {
    // The treatment logic already read these rules as narrow. The wording caught up; the advice did not move.
    expect(buildCountryView(getCountryByIso2("RS")!).decision.treatmentHeadline).toBe("Standard + Enhanced Checks");
    expect(buildCountryView(getCountryByIso2("ME")!).decision.treatmentHeadline).toBe("Standard + Enhanced Checks");
  });

  it("changes nothing where a claims rule sits beside real measures", () => {
    expect(stmt("HT").headline).toBe("Haiti is under sectoral sanctions from the EU and targeted sanctions from the UK and UN.");
    expect(stmt("LY").state).toBe("sectoral");
    expect(buildCountryView(getCountryByIso2("LY")!).sanctionsTier).toBe("sectoral");
  });
});

describe("where lists, filters and the map put a country", () => {
  const index = buildCountryIndex();
  const entry = (iso2: string) => index.find((item) => item.country.iso2 === iso2)!;

  it("says the same as the statement on every country's page", () => {
    for (const item of index) {
      if (!item.sanctionsCoverageComplete) continue;
      const statement = stmt(item.country.iso2);
      expect(item.sanctionsGroup, item.country.name).toBe(statement.armsEmbargoOnly ? "arms-embargo" : statement.state);
    }
  });

  it("keeps an arms embargo apart from sector-wide sanctions", () => {
    for (const code of ["LB", "ZW", "CN"]) {
      expect(entry(code).sanctionsGroup, code).toBe("arms-embargo");
      expect(entry(code).sanctionsLabel, code).toBe("Arms embargo");
    }
    expect(entry("BY")).toMatchObject({ sanctionsGroup: "sectoral", sanctionsLabel: "Sectoral" });
    expect(entry("IR")).toMatchObject({ sanctionsGroup: "comprehensive", sanctionsLabel: "Comprehensive" });
  });

  it("does not count an old claims rule, and says it is there", () => {
    for (const code of ["RS", "ME"]) {
      expect(entry(code).sanctionsGroup, code).toBe("none");
      expect(entry(code).sanctionsLabel, code).toBe("No country sanctions (old claims rule only)");
    }
    expect(entry("GB")).toMatchObject({ sanctionsGroup: "none", sanctionsLabel: "No country sanctions" });
    // Beside real measures the rule changes nothing.
    expect(entry("HT").sanctionsGroup).toBe("sectoral");
    expect(sanctionsGroup(undefined)).toBe("none");
  });
});
