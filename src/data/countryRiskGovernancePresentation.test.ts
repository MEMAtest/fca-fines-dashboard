import { describe, expect, it } from "vitest";
import { buildCountryRiskGovernanceEvidenceRows } from "./countryRiskGovernancePresentation.js";
import { WGI_2025 } from "./governanceV4.js";

describe("country-risk governance evidence presentation", () => {
  it("exposes Venezuela corruption risk with dated World Bank provenance", () => {
    const rows = buildCountryRiskGovernanceEvidenceRows("VE");
    expect(rows).toHaveLength(6);
    expect(rows).toContainEqual(expect.objectContaining({
      key: "cc",
      label: "Corruption and integrity",
      percentile: 16.9,
      risk: 8.3,
      // Vintage and retrieval date come from the source module rather than
      // being written out here. Hardcoding the retrieval date meant the
      // monthly WGI ingest broke this test by definition every time it ran,
      // whether or not any governance figure had actually moved. The point of
      // the assertion is that provenance is present and matches the data, so
      // it is checked against the data.
      vintage: WGI_2025.vintage,
      checkedAt: WGI_2025.retrievedAt,
      source: "https://www.worldbank.org/en/publication/worldwide-governance-indicators",
    }));
  });

  it("retains the actual 2024 source date for provisional evidence", () => {
    const rows = buildCountryRiskGovernanceEvidenceRows("vi");
    expect(rows).toHaveLength(5);
    expect(rows.every(r => r.vintage === "2024" && r.checkedAt === "2026-09-13")).toBe(true);
  });

  it("does not invent rows when WGI evidence is unavailable", () => {
    expect(buildCountryRiskGovernanceEvidenceRows("VA")).toEqual([]);
  });
});
