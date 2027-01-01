import { describe, expect, it } from "vitest";
import { cafcReports, cafcSource } from "./cafcReports.js";
import { fraudNotices } from "./fraudNotices.js";
import { otherFraudAlerts } from "./otherFraudAlerts.js";
import { getCrimeExposure } from "./crimeExposure.js";
import { fatfSupplementFor } from "./fatfAssessmentSupplement.js";
import { getFatfAssessment, FATF_ASSESSMENT_SOURCE } from "./fatfAssessmentData.js";
import { buildCountryRiskEvidenceBundle, countryRiskEvidenceRows } from "./countryRiskEvidenceExport.js";
import {
  buildCountryRiskContext,
  COUNTRY_RISK_CONTEXT_SCHEMA_VERSION,
  listCountryRiskContextFactors,
  listCountryRiskContexts,
} from "./countryRiskContext.js";

describe("country-risk contextual evidence", () => {
  it("reports a stability score rather than a percentile, with the right vintage", () => {
    const stability = (code: string) => buildCountryRiskContext(code)!.factors.find(f => f.factor === "political-stability-conflict");
    expect(stability("NG")).toMatchObject({
      value: { kind: "score", raw: 35.142676, label: expect.stringContaining("35.1/100") },
      source: { effectiveAt: "2025", retrievedAt: "2026-12-28" }, scored: false,
    });
    expect(stability("LY")).toMatchObject({ source: { effectiveAt: "2025" }, value: { raw: 33.425175 } });
    expect(stability("VG")).toMatchObject({ availability: "unavailable", value: null, source: null });
  });
  it.each(["US","MX","PA"])("uses the source of the actual financing assessment in %s and the pack", code => {
    const report = fatfSupplementFor(getFatfAssessment(code));
    const factor = buildCountryRiskContext(code)!.factors.find(f=>f.factor==="terrorism-proliferation")!;
    expect(factor.source?.url).toBe(report?.sourceUrl ?? FATF_ASSESSMENT_SOURCE);
    if (report) {
      expect(factor.source?.retrievedAt).toBe(report.addedAt);
      expect(factor.source?.provider).toContain("p. " + report.sourcePage);
    }
    const rows = countryRiskEvidenceRows(buildCountryRiskEvidenceBundle(code)!);
    expect(rows.find(row=>row.key===factor.factor && row.section==="country-context")).toMatchObject({
      sourceUrl:factor.source!.url, retrievedAt:factor.source!.retrievedAt, scored:"false",
    });
  });
  it("covers every country and every requested factor without scoring them", () => {
    const contexts = listCountryRiskContexts();
    expect(contexts.length).toBeGreaterThanOrEqual(200);
    expect(new Set(contexts.map((entry) => entry.country.iso2)).size).toBe(contexts.length);
    for (const context of contexts) {
      expect(context.schemaVersion).toBe(COUNTRY_RISK_CONTEXT_SCHEMA_VERSION);
      expect(context.factors.map((factor) => factor.factor)).toEqual([...listCountryRiskContextFactors()]);
      expect(context.factors.every((factor) => factor.scored === false)).toBe(true);
    }
  });

  it("returns checked-in provenance for tax, stability and beneficial ownership", () => {
    const context = buildCountryRiskContext("GB")!;
    expect(context.factors.find((factor) => factor.factor === "tax-cooperation")).toMatchObject({
      availability: "available",
      source: { provider: "Council of the European Union" },
    });
    expect(context.factors.find((factor) => factor.factor === "political-stability-conflict")).toMatchObject({
      availability: "available",
      source: { provider: "World Bank Worldwide Governance Indicators" },
    });
    expect(context.factors.find((factor) => factor.factor === "beneficial-ownership")).toMatchObject({
      scored: false,
      source: { provider: "Open Ownership" },
    });
  });

  it("fails closed for threat families without a reviewed dataset", () => {
    const context = buildCountryRiskContext("GU")!;
    for (const factorId of [
      "organised-crime",
      "terrorism-proliferation",
      "trafficking",
      "financial-secrecy-offshore",
    ] as const) {
      const factor = context.factors.find((candidate) => candidate.factor === factorId)!;
      expect(factor.availability).toBe("unavailable");
      expect(factor.value).toBeNull();
      expect(factor.source).toBeNull();
      expect(factor.scored).toBe(false);
      expect(factor.sourceCandidates.length).toBeGreaterThan(0);
      expect(
        factor.sourceCandidates.every((candidate) => candidate.reviewStatus === "candidate-not-ingested"),
      ).toBe(true);
    }
  });

  it("keeps Panama's OECD review year, EU commitments and UN commitments separate", () => {
    const pa = buildCountryRiskContext("PA")!;
    const find = (key: string) => pa.factors.find((row) => row.factor === key)!;
    expect(find("tax-cooperation").value?.label).toContain("Annex II");
    expect(find("financial-secrecy-offshore").source?.effectiveAt).toEqual("2019");
    expect(find("financial-secrecy-offshore").value?.label).toContain("Partially Compliant");
    expect(find("trafficking").source?.effectiveAt).toEqual("2004-08-18");
    expect(find("terrorism-proliferation").source?.effectiveAt).toEqual("2018-01");
    expect(find("fraud-cybercrime").value?.label).toContain("3,395 fraud reports");
    expect(find("fraud-cybercrime").value?.label).toContain("including 149");
    expect(find("fraud-cybercrime").source?.licence).toBe("CC BY");
  });
  it("retains independent fraud sources and never sums wire destinations and complaints", () => {
    const uk = buildCountryRiskContext("GB")!;
    const value = uk.publications.find(x=>x.id==="ic3")!.finding;
    expect(value).toContain("4,106 complaints");
    expect(value).toContain("767 reported fraudulent wires");
    expect(uk.publications.find((p) => p.id === "wci")?.date).toBe("2021");
  });
  it("carries the crime exposure rating, and never calls an unrated country low", () => {
    const factor = (iso2: string) => buildCountryRiskContext(iso2)!.factors.find((item) => item.factor === "fraud-cybercrime")!;
    expect(factor("GB")).toMatchObject({ availability: "available", scored: false, value: { raw: "high" } });
    expect(factor("VA")).toMatchObject({ scored:false, value:{kind:"categorical",direction:"descriptive"} });
    expect(factor("VA").value?.label).toContain("potential");
    expect(factor("VA").source?.effectiveAt).toBe("2021-04");
    expect(factor("GU").value?.label).toContain("171 complaints");
    expect(factor("HK").value?.label).toContain("1,858 reported fraudulent wires");
    expect(factor("SZ").value?.label).toContain("26.6%");
    expect(factor("SZ").source?.licence).toBe("CC BY 4.0");
    expect(factor("SZ").limitation).toContain("not confirmed fraud");
  });

  it("keeps all 82 supplemental sources distinct from national ratings and carries them into country exports", () => {
    const ids = [...Object.keys(cafcReports), ...Object.keys(fraudNotices), ...Object.keys(otherFraudAlerts)];
    expect(ids).toHaveLength(82);
    expect(new Set(ids).size).toBe(82);
    for (const code of ids) {
      const item = buildCountryRiskContext(code)!.factors.find(f=>f.factor==="fraud-cybercrime")!;
      expect(item).toMatchObject({availability:"available",scored:false,value:{kind:"categorical",direction:"descriptive"}});
      expect(item.source?.url).toMatch(/^https:\/\//);
      expect(item.source?.effectiveAt).toBeTruthy();
      expect(getCrimeExposure(code).level).toBe("not-rated");
      if(cafcReports[code]) {
        expect(item.source?.licence).toBe(cafcSource.licence);
        expect(item.limitation).toContain("does not establish");
      } else {
        expect(item.source?.provider).toBe((fraudNotices[code]??otherFraudAlerts[code])[0]);
        expect(item.limitation).toContain("not a national fraud rate");
      }
      const exported = countryRiskEvidenceRows(buildCountryRiskEvidenceBundle(code)!)
        .find(row=>row.key==="fraud-cybercrime" && row.section==="country-context");
      expect(exported).toMatchObject({sourceUrl:item.source!.url, scored:"false"});
    }
  });

  it("returns null for unknown jurisdictions", () => {
    expect(buildCountryRiskContext("ZZ")).toBeNull();
  });
});
