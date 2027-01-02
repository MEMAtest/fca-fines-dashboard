import { describe, expect, it } from "vitest";
import { buildCountryRiskEvidenceBundle, countryRiskEvidenceCsv, countryRiskEvidenceRows } from "./countryRiskEvidenceExport.js";
import { SANCTIONS_APPROVED_SNAPSHOT, SANCTIONS_APPROVED_STATUS, SANCTIONS_APPROVED_COVERAGE } from "./sanctionsApprovedData.js";
import { committeeMeasures, unCommitteeReference, resolveCommitteeReferences } from "./unSanctionsReferences.js";
import { RECORD_MOMENT } from "../test/recordMoment.js";

describe("UN programme evidence", () => {
  const date = RECORD_MOMENT;
  // The record of 27 December 2026 cited a navigation page and is corrected when read. Records made since
  // hold the committee's resolution and measures themselves, and must be shown exactly as they are.
  const corrected = SANCTIONS_APPROVED_SNAPSHOT.version === "sanctions-2026-12-27-a941304611e7";
  const readOn = (url: string | null | undefined) => (corrected ? { measuresSource: { url, retrievedAt: "2026-12-31" } } : {});
  const cases = {
    AF: "1988(2011)", CD: "1533(2004)", CF: "2745(2024)", GW: "2048(2012)",
    HT: "2653(2022)", IQ: "1518(2003)", KP: "1718(2006)", LB: "1636(2005)",
    LY: "1970(2011)", SD: "1591(2005)", SO: "2713(2023)", SS: "2206(2015)", YE: "2140(2014)",
  };
  it.each(Object.entries(cases))("resolves %s in both JSON and CSV", (iso2, resolution) => {
    const bundle = buildCountryRiskEvidenceBundle(iso2, date)!;
    const url = "https://docs.un.org/en/S/RES/" + resolution;
    const programme = bundle.evidence.sanctions.approvedPrograms.find(p => p.imposer === "UN");
    const original = SANCTIONS_APPROVED_STATUS.find(c => c.iso2 === iso2)!.programs.find(p => p.imposer === "UN")!;
    expect(programme).toEqual({ ...original, measures: corrected ? committeeMeasures(iso2) : original.measures,
      legalInstrumentId: "S/RES/" + resolution, ...readOn(original.officialGuidanceUrl),
      legalInstrumentUrl: url, evidenceUrl: url, sourceUrl: url });
    expect([...programme!.measures].sort()).toEqual(committeeMeasures(iso2).sort());
    expect(bundle.evidence.sanctions.coverage.find(c => c.imposer === "UN")?.evidenceUrls).toContain(url);
    expect(JSON.stringify(bundle)).not.toContain("2231/background");
    expect(countryRiskEvidenceCsv(bundle)).toContain(url);
    const row = countryRiskEvidenceRows(bundle).find(item => item.sourceUrl === url && item.section === "sanctions-programme");
    expect(row?.effectiveAt).toBe("");
    // Only the corrected record says when its measures were read; nothing else is passed off as that date.
    expect(row?.retrievedAt).toBe(corrected ? "2026-12-31" : "");
  });
  it("distinguishes targeted measures from unrelated navigation or exemption language", () => {
    expect(committeeMeasures("GW", ["Travel Ban"])).toEqual(["travel-ban"]);
    expect(committeeMeasures("LB", ["Travel Ban", "Assets freeze"])).toEqual(["asset-freeze", "travel-ban"]);
    expect(() => committeeMeasures("LB", ["Travel Ban"])).toThrow();
    expect(() => committeeMeasures("GW", ["Travel Ban", "Assets Freeze"])).toThrow();
    expect(committeeMeasures("KP")).toContain("asset-freeze");
    expect(committeeMeasures("IQ")).not.toContain("travel-ban");
  });
  it("rejects unknown, redirected or mismatched committees", () => {
    const page = "https://main.un.org/securitycouncil/en/sanctions/1718";
    const title = "Security Council Committee established pursuant to resolution 1718 (2006)";
    expect(unCommitteeReference("KP", page, title).id).toBe("S/RES/1718(2006)");
    expect(() => unCommitteeReference("KP", page, title.replace("2006", "2007"))).toThrow();
    expect(() => unCommitteeReference("KP", page + "/other", title)).toThrow();
    expect(() => unCommitteeReference("IR", page, title)).toThrow();
    expect(() => unCommitteeReference("ZZ", page, title)).toThrow();
  });
  it("does not rewrite unrelated citations, historical input or a subsequent snapshot", () => {
    const source = SANCTIONS_APPROVED_STATUS.find(c => c.iso2 === "IR")!;
    expect(buildCountryRiskEvidenceBundle("IR", date)!.evidence.sanctions.approvedPrograms).toEqual(
      source.programs.map(p => p.imposer === "UN" && corrected ? { ...p, measures: committeeMeasures("IR"),
        ...readOn(p.officialGuidanceUrl) } : p));
    const un = source.programs.find(p => p.imposer === "UN")!;
    if (!corrected) expect([...un.measures].sort()).toEqual(committeeMeasures("IR").sort());
    const future = resolveCommitteeReferences("future", SANCTIONS_APPROVED_STATUS, SANCTIONS_APPROVED_COVERAGE);
    expect(future.countries).toBe(SANCTIONS_APPROVED_STATUS);
    expect(future.coverage).toBe(SANCTIONS_APPROVED_COVERAGE);
  });
});
