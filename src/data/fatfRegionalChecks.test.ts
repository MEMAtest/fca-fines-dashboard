import { describe, expect, it } from "vitest";
import { checkBody, REGIONAL_BODIES } from "../../scripts/country-risk/check-regional-reports.js";
import { assessCountryRiskReadiness } from "./countryRiskReadiness.js";
import { countryRiskSourcesAsOf, fatfAssessmentStateFor } from "./countryRiskSources.js";
import { FATF_ASSESSMENT_RETRIEVED_AT } from "./fatfAssessmentData.js";
import { FATF_REGIONAL_CHECKS, regionalCheckFor } from "./fatfRegionalChecks.js";

const day = (date: string, add = 0) => new Date(new Date(date).getTime() + add * 86_400_000);
const held = { APG: "2027-02-01", CFATF: "2027-02-01", ESAAMLG: "2027-02-01", GAFILAT: "2027-02-01", GIABA: "2027-01-28" };

describe("ratings kept current by the regional bodies", () => {
  it("vouches only for countries whose every publisher was checked", () => {
    const asOf = day("2027-02-03");
    expect(regionalCheckFor("ZM", asOf, held)).toBe("2027-02-01");
    // FATF members, and bodies we cannot read, are never vouched for.
    for (const iso2 of ["GB", "US", "MX", "IN", "AE", "UA", "KZ", "XX"]) expect(regionalCheckFor(iso2, asOf, held), iso2).toBeNull();
    expect(regionalCheckFor("ZM", day("2027-04-01"), held)).toBeNull();
    expect(regionalCheckFor("ZM", asOf, { ...held, ESAAMLG: "" })).toBeNull();
  });

  it("labels countries honestly once FATF's file is too old, without stopping the weekly jobs", () => {
    // Zambia's reports come from ESAAMLG alone. The bodies are not all checked on the same day: one whose
    // listing cannot be read keeps its older date.
    const checked = FATF_REGIONAL_CHECKS.ESAAMLG;
    const asOf = day(checked, 44);
    // Holds only while the workbook is older than the checks, which is the case this rule is for.
    if (asOf.getTime() - new Date(FATF_ASSESSMENT_RETRIEVED_AT).getTime() <= 45 * 86_400_000) return;
    expect(fatfAssessmentStateFor("ZM", asOf)).toBe("current");
    expect(fatfAssessmentStateFor("GB", asOf)).toBe("stale");
    const fatf = (date: Date) => countryRiskSourcesAsOf(date).filter((source) => source.id === "fatf-assessments");
    expect(assessCountryRiskReadiness([], fatf(asOf)).readyForDefault).toBe(true);
    const neither = day(Object.values(FATF_REGIONAL_CHECKS).sort().slice(-1)[0], 60);
    expect(fatfAssessmentStateFor("ZM", neither)).toBe("stale");
    expect(assessCountryRiskReadiness([], fatf(neither)).readyForDefault).toBe(false);
  });
});

describe("weekly check of the regional bodies", () => {
  const page = (names: string[]) => names.map((name) => `<a href="https://www.esaamlg.org/reports/${name}">Download</a>`).join("");
  const many = Array.from({ length: 45 }, (_, index) => `Country${index} FUR-2025.pdf`);

  it("reports a new document once", async () => {
    const load = async () => page([...many, "MER of Newland-2027.pdf", "Annual Report.pdf"]);
    expect((await checkBody("ESAAMLG", many, load)).added).toEqual(["MER of Newland-2027.pdf"]);
    expect((await checkBody("ESAAMLG", [...many, "MER of Newland-2027.pdf"], load)).added).toEqual([]);
  });

  it("recognises a report whatever separates the words in its name", async () => {
    const load = async () => page([...many, "MER_of_Newland-2027.pdf"]);
    expect((await checkBody("ESAAMLG", many, load)).added).toEqual(["MER_of_Newland-2027.pdf"]);
  });

  it("picks reports out of the Asia-Pacific list by any of the names it uses", () => {
    const names = ["Nauru’s Follow-up Report Oct 2025.pdf", "Mongolia_FUR_2025.pdf", "mer-canada-2026_1.pdf", "Mutual Evaluation of Singapore 2026.pdf"];
    expect(REGIONAL_BODIES.APG.reports(page([...names, "APG Annual Report 2024-25.pdf"]))).toEqual([...names].sort());
  });

  it("refuses to vouch when the list no longer reaches reports already handled", async () => {
    expect((await checkBody("ESAAMLG", ["Oldland FUR-2024.pdf"], async () => page(many))).error).toContain("may have been missed");
  });

  it("treats a refusal or a changed page as an error, never as nothing new", async () => {
    expect((await checkBody("ESAAMLG", many, async () => "<html></html>")).error).toContain("layout");
    expect((await checkBody("ESAAMLG", many, async () => { throw new Error("HTTP 403"); })).error).toBe("HTTP 403");
  });

  it("never reads FATF or a body that refuses automated reading", () => {
    expect(Object.keys(REGIONAL_BODIES).sort()).toEqual(["APG", "CFATF", "ESAAMLG", "GAFILAT", "GIABA"]);
    for (const url of Object.values(REGIONAL_BODIES).flatMap(({ urls }) => urls)) expect(url).not.toContain("fatf-gafi.org");
  });
});
