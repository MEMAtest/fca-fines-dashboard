import { describe, expect, it } from "vitest";
import {
  buildCountryRiskEvidenceBundle,
  countryRiskEvidenceCsv,
  countryRiskEvidenceRows,
} from "./countryRiskEvidenceExport.js";

describe("country-risk public evidence exports", () => {
  it("builds lossless JSON evidence and flattened CSV rows", () => {
    const bundle = buildCountryRiskEvidenceBundle("CD", new Date("2026-08-06T12:00:00.000Z"));
    expect(bundle).not.toBeNull();
    expect(bundle!.methodologyVersion).toBe("4.2.0");
    expect(bundle!.result).toBe(bundle!.v3);
    expect(bundle!.v3).toMatchObject({ score: 7.4, band: "very-high", status: "complete" });
    expect(bundle!.evidence.sanctions.coverage).toHaveLength(4);
    expect(bundle!.assurance).toMatchObject({
      scoreIsPublicBaseline: true,
      contextualSignalsScored: false,
      missingEvidenceTreatedAsZero: false,
    });
    const rows = countryRiskEvidenceRows(bundle!);
    // CD was removed from the FATF grey list at the October 2026 plenary.
    const greyRows = countryRiskEvidenceRows(buildCountryRiskEvidenceBundle("VE", new Date("2026-08-06T12:00:00.000Z"))!);
    expect(greyRows).toContainEqual(expect.objectContaining({ section: "fatf-action", key: "increased-monitoring" }));
    expect(rows).toContainEqual(expect.objectContaining({ section: "context", key: "transparency-cpi", scored: "false" }));
    const csv = countryRiskEvidenceCsv(bundle!);
    expect(csv).toContain('"pillar","effectiveness"');
    expect(rows).toContainEqual(expect.objectContaining({
      section: "pillar", key: "stability", value: "7.2", scored: "true",
      sourceUrl: "https://www.worldbank.org/en/publication/worldwide-governance-indicators",
    }));
    expect(csv).toContain('"context","transparency-cpi"');
    expect(csv).toContain('"country-context","tax-cooperation"');
    expect(rows.find((row) => row.section === "country-context" && row.key === "organised-crime")).toMatchObject({ effectiveAt: "2005-10-28", retrievedAt: "2026-12-27", sourceUrl: expect.stringMatching(/^https:\/\/treaties.un.org/) });
    const guam = countryRiskEvidenceRows(buildCountryRiskEvidenceBundle("GU")!);
    expect(guam.find(row=>row.section==="country-context" && row.key==="organised-crime")).toMatchObject({effectiveAt:"",retrievedAt:"",sourceUrl:"",value:"Not available"});
    expect(rows.find(row=>row.key==="notice")).toMatchObject({effectiveAt:"",scored:"false",value:expect.stringContaining("2026-12-07")});
  });

  it("keeps assessment age separate from the score on evidence exports", () => {
    const date = new Date("2026-12-30T12:00:00Z");
    const rows = countryRiskEvidenceRows(buildCountryRiskEvidenceBundle("GH", date)!);
    expect(rows.find(r => r.key === "full-assessment")).toMatchObject({
      value: expect.stringContaining("could change the band"),
      scored: "false", status: "context",
    });
    expect(rows.filter(r => r.section === "pillar").map(r => r.key).sort())
      .toEqual(["effectiveness", "governance", "safeguards", "stability"]);
  });

  it("returns null for an unknown jurisdiction", () => {
    expect(buildCountryRiskEvidenceBundle("ZZ")).toBeNull();
  });

  it("retains the v2 evidence shape only when explicitly requested", () => {
    const bundle = buildCountryRiskEvidenceBundle("CD", new Date("2026-08-06T12:00:00.000Z"), "v2");
    expect(bundle?.methodologyVersion).toBe("2.0.0");
    expect(bundle?.v3).toBeUndefined();
    expect(bundle?.result).toBe(bundle?.v2);
    expect(countryRiskEvidenceCsv(bundle!)).toContain('"pillar","sanctions"');
  });

  it("exports v3 pillars, beneficial ownership and legal overlays", () => {
    const bundle = buildCountryRiskEvidenceBundle("VE", new Date("2026-08-20T00:00:00.000Z"), "v3");
    expect(bundle?.methodologyVersion).toBe("4.2.0");
    expect(bundle?.v3?.pillars).toHaveProperty("effectiveness");
    expect(bundle?.v3?.beneficialOwnership).toHaveProperty("formula");
    const rows = countryRiskEvidenceRows(bundle!);
    expect(rows).toContainEqual(expect.objectContaining({ section: "beneficial-ownership", key: "score" }));
    expect(rows).toContainEqual(expect.objectContaining({ section: "overlay", key: "sanctions", scored: "false" }));
  });

  it("excludes the uninstantiated ICRG pillar for assessed/proxy countries and includes it for no-MER countries", () => {
    for (const iso2 of ["GB", "VE", "LY", "VI"]) {
      const rows = countryRiskEvidenceRows(buildCountryRiskEvidenceBundle(iso2, new Date("2026-08-20T00:00:00Z"))!);
      expect(rows.some((row) => row.section === "pillar" && row.key === "icrg"), iso2).toBe(false);
    }
    const iranRows = countryRiskEvidenceRows(buildCountryRiskEvidenceBundle("IR", new Date("2026-08-20T00:00:00Z"))!);
    expect(iranRows).toContainEqual(expect.objectContaining({ section: "pillar", key: "icrg", scored: "true" }));
  });
});
