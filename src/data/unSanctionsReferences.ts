import type { ApprovedCountrySanctions, ApprovedSanctionsCoverageCell } from "./sanctionsApprovedData.js";
import type { SanctionsMeasureType } from "./sanctionsEvidence.js";

// Programme identifiers, not a claim that a founding resolution contains every
// current measure. Verify against main.un.org/securitycouncil/en/sanctions/{id}.
const committees: Record<string, [number, number]> = {
  AF: [1988, 2011],
  CD: [1533, 2004],
  CF: [2745, 2024],
  GW: [2048, 2012],
  HT: [2653, 2022],
  IQ: [1518, 2003],
  IR: [1737, 2006],
  KP: [1718, 2006],
  LB: [1636, 2005],
  LY: [1970, 2011],
  SD: [1591, 2005],
  SO: [2713, 2023],
  SS: [2206, 2015],
  YE: [2140, 2014],
};

// Selected categories from the committees' measures tables. Do not classify
// based on page-wide keywords (including exemptions and designation criteria).
const targeted: SanctionsMeasureType[] = ["asset-freeze", "travel-ban"];
const embargo: SanctionsMeasureType[] = [...targeted, "arms-embargo"];
const reviewed: Record<string, SanctionsMeasureType[]> = {
  AF: embargo, CD: embargo, CF: embargo, GW: ["travel-ban"], HT: embargo,
  IQ: ["arms-embargo", "asset-freeze"],
  IR: [...embargo, "financial-restriction", "services-restriction"],
  KP: [...embargo, "financial-restriction", "commodity-restriction", "transport-restriction",
    "services-restriction", "import-restriction", "export-restriction"],
  LB: targeted, LY: [...embargo, "commodity-restriction"], SD: embargo,
  SO: [...embargo, "commodity-restriction"], SS: embargo, YE: embargo,
};

export function committeeMeasures(iso2: string, headings?: string[]) {
  const measures = reviewed[iso2];
  if (!measures) throw new Error("UN measures require review: " + iso2);
  if (headings) {
    const primary = {
      "travel-ban": /travel ban/i, "asset-freeze": /assets? freeze/i,
      "arms-embargo": /arms (and related materiel )?embargo/i,
      "financial-restriction": /^financial measures/i,
      "commodity-restriction": /^(coal|charcoal ban|measures in relation to attempts to illicitly export petroleum)/i,
      "services-restriction": /bunkering services/i,
      "transport-restriction": /interdiction and transportation/i,
      "import-restriction": /seafood ban/i, "export-restriction": /luxury goods ban/i,
    };
    for (const [key, pattern] of Object.entries(primary)) {
      const expected = measures.includes(key as SanctionsMeasureType);
      const observed = headings.some(text => pattern.test(text));
      if (expected !== observed) {
        throw new Error("UN measure requires review: " + iso2 + " " + key);
      }
    }
  }
  return [...measures];
}

export function unCommitteeReference(iso2: string, page: string | null, title: string) {
  const expected = committees[iso2];
  const match = title.match(/\bcommittee (?:established )?pursuant to resolution (\d+)\s*\((\d{4})\)/i);
  if (!expected || !match || Number(match[1]) !== expected[0] || Number(match[2]) !== expected[1]
    || page?.replace(/\/$/, "") !== "https://main.un.org/securitycouncil/en/sanctions/" + expected[0]) {
    throw new Error("UN committee identity requires review: " + iso2);
  }
  const id = "S/RES/" + expected[0] + "(" + expected[1] + ")";
  return { id, number: id, title: id, url: "https://docs.un.org/en/" + id, type: "UN committee resolution" };
}

// Preserve the exact approved inputs and digest. Only project the documented
// link correction for the affected snapshot; never change status, dates or tier.
export function resolveCommitteeReferences(
  version: string | null,
  countries: ApprovedCountrySanctions[],
  coverage: ApprovedSanctionsCoverageCell[],
) {
  if (version !== "sanctions-2026-12-27-a941304611e7") return { countries, coverage };
  const navigation = "https://main.un.org/securitycouncil/en/content/2231/background";
  const replacements = new Map<string, string>();
  const corrected = countries.map(country => ({
    ...country,
    programs: country.programs.map(program => {
      if (program.imposer !== "UN") return program;
      const ref = unCommitteeReference(country.iso2, program.officialGuidanceUrl, program.evidenceLocator);
      const correction = {
        measures: committeeMeasures(country.iso2),
        // Retrieval of the committee measures page, not the original list or legal commencement.
        measuresSource: { url: program.officialGuidanceUrl!, retrievedAt: "2026-12-31" },
      };
      if (program.legalInstrumentUrl !== navigation) return { ...program, ...correction };
      replacements.set(country.iso2, ref.url);
      return { ...program, ...correction, legalInstrumentId: ref.id, legalInstrumentUrl: ref.url, evidenceUrl: ref.url, sourceUrl: ref.url };
    }),
  }));
  return {
    countries: corrected,
    coverage: coverage.map(cell => {
      const url = cell.imposer === "UN" && replacements.get(cell.iso2);
      if (!url) return cell;
      return { ...cell, evidenceUrls: cell.evidenceUrls.map(link => link === navigation ? url : link) };
    }),
  };
}
