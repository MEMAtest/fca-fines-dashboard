import type { FatfAssessmentRecord } from "./fatfAssessmentData.js";

/**
 * Evaluations and follow-up reports published after FATF last updated its
 * ratings workbook, copied from the reports themselves. FATF's own site refuses
 * automated reading, so these come from the regional bodies that publish the
 * same reports openly. The ingest uses an entry only until the workbook carries
 * ratings at least as recent, so entries here retire themselves.
 */
interface SupplementSource {
  sourceUrl: string;
  sourcePage: number;
  publishedAt: string;
  /** When our scores started using it. */
  addedAt: string;
  sha256: string;
}

export interface FatfAssessmentSupplementEntry extends SupplementSource {
  record: FatfAssessmentRecord;
}

/** A follow-up report. Only the ratings the report itself changed are listed. */
export interface FatfReratingEntry extends SupplementSource {
  iso2: string;
  country: string;
  ratingsDate: string;
  reratings: FatfAssessmentRecord["technicalCompliance"];
}

export const FATF_ASSESSMENT_SUPPLEMENT: readonly FatfAssessmentSupplementEntry[] = [
  {
    // FATF/APG/CFATF Mutual Evaluation Report of the United States, December 2026.
    sourceUrl: "https://apgml.org/sites/default/files/2026-12/us-mer-2026.pdf",
    sourcePage: 5,
    publishedAt: "2026-12-01",
    addedAt: "2026-12-27",
    sha256: "f230635cf480c388eb95740409138e2369cc753dae18fd6ba1f9a3ac33bec382",
    record: {
      iso2: "US", country: "United States", methodology: "2022", ratingsDate: "2026-12",
      effectiveness: { IO1: "SE", IO2: "HE", IO3: "SE", IO4: "LE", IO5: "LE", IO6: "SE", IO7: "SE", IO8: "HE", IO9: "HE", IO10: "SE", IO11: "HE" },
      technicalCompliance: {
        R1: "PC", R2: "C", R3: "LC", R4: "LC", R5: "C", R6: "LC", R7: "LC", R8: "PC", R9: "C", R10: "LC",
        R11: "LC", R12: "PC", R13: "LC", R14: "LC", R15: "LC", R16: "PC", R17: "LC", R18: "LC", R19: "LC", R20: "PC",
        R21: "C", R22: "NC", R23: "NC", R24: "PC", R25: "PC", R26: "LC", R27: "C", R28: "NC", R29: "C", R30: "LC",
        R31: "LC", R32: "C", R33: "LC", R34: "LC", R35: "LC", R36: "LC", R37: "LC", R38: "LC", R39: "LC", R40: "LC",
      },
      assessmentDate: "2026-12",
    },
  },
  {
    // FATF/GAFILAT Mutual Evaluation Report of Mexico, December 2026.
    sourceUrl: "https://biblioteca.gafilat.org/wp-content/uploads/2026/12/Mutual-Evaluation-Report-from-Mexico-2026.pdf",
    sourcePage: 6,
    publishedAt: "2026-12-17",
    addedAt: "2026-12-27",
    sha256: "6c24c1cc14da614121ddf8e1a387a5b3d3b303e0b6265540c624263b04710613",
    record: {
      iso2: "MX", country: "Mexico", methodology: "2022", ratingsDate: "2026-12",
      effectiveness: { IO1: "ME", IO2: "SE", IO3: "ME", IO4: "LE", IO5: "LE", IO6: "SE", IO7: "LE", IO8: "LE", IO9: "SE", IO10: "ME", IO11: "ME" },
      technicalCompliance: {
        R1: "PC", R2: "PC", R3: "C", R4: "PC", R5: "LC", R6: "C", R7: "C", R8: "PC", R9: "C", R10: "LC",
        R11: "LC", R12: "LC", R13: "LC", R14: "LC", R15: "PC", R16: "LC", R17: "C", R18: "LC", R19: "LC", R20: "PC",
        R21: "LC", R22: "PC", R23: "PC", R24: "PC", R25: "PC", R26: "LC", R27: "LC", R28: "PC", R29: "C", R30: "LC",
        R31: "LC", R32: "PC", R33: "LC", R34: "LC", R35: "LC", R36: "LC", R37: "C", R38: "LC", R39: "LC", R40: "PC",
      },
      assessmentDate: "2026-12",
    },
  },
  {
    // ESAAMLG Mutual Evaluation Report of Burundi, adopted 2026. Recommendation 25 is not applicable.
    sourceUrl: "https://www.esaamlg.org/reports/MER%20of%20Burundi-%20September%202026.pdf",
    sourcePage: 6,
    publishedAt: "2026-12-11",
    addedAt: "2026-12-27",
    sha256: "14f45d88de0b522c49b9d28da9113ba1cbd31d9c44f0bce810051e97c9d63680",
    record: {
      iso2: "BI", country: "Burundi", methodology: "2022", ratingsDate: "2026-09",
      effectiveness: { IO1: "LE", IO2: "LE", IO3: "LE", IO4: "LE", IO5: "LE", IO6: "LE", IO7: "LE", IO8: "LE", IO9: "LE", IO10: "LE", IO11: "LE" },
      technicalCompliance: {
        R1: "PC", R2: "PC", R3: "C", R4: "NC", R5: "PC", R6: "PC", R7: "PC", R8: "NC", R9: "C", R10: "NC",
        R11: "LC", R12: "PC", R13: "PC", R14: "PC", R15: "NC", R16: "NC", R17: "PC", R18: "PC", R19: "PC", R20: "PC",
        R21: "C", R22: "PC", R23: "PC", R24: "PC", R26: "PC", R27: "PC", R28: "PC", R29: "LC", R30: "LC",
        R31: "PC", R32: "NC", R33: "NC", R34: "PC", R35: "PC", R36: "PC", R37: "PC", R38: "NC", R39: "PC", R40: "NC",
      },
      technicalNotApplicable: ["R25"],
      assessmentDate: "2026-09",
    },
  },
];

export const FATF_RERATINGS: readonly FatfReratingEntry[] = [
  {
    iso2: "AI", country: "Anguilla", ratingsDate: "2026-11",
    reratings: { R22: "C", R23: "C", R28: "C" },
    sourceUrl: "https://cfatf-gafic.org/anguilla-2nd-enhanced-follow-up-report-technical-compliance-re-rating/",
    sourcePage: 7, publishedAt: "2026-11-11", addedAt: "2026-12-27",
    sha256: "a6ccdcf92f3cd58eb554201b1df85915ac39cb0b507097e6c2db01c040962a2a",
  },
  {
    iso2: "SZ", country: "Eswatini", ratingsDate: "2026-09",
    reratings: { R5: "LC", R28: "LC", R37: "LC", R39: "LC" },
    sourceUrl: "https://www.esaamlg.org/reports/Eswatini%20FUR-September%202026.pdf",
    sourcePage: 17, publishedAt: "2026-12-11", addedAt: "2026-12-27",
    sha256: "0d532fdafab846e4805512e84de52f4f983e8ce20b8054c74ea0393096b0bd83",
  },
  {
    iso2: "KN", country: "St Kitts and Nevis", ratingsDate: "2026-11",
    reratings: { R7: "LC", R15: "LC", R28: "C" },
    sourceUrl: "https://cfatf-gafic.org/download/st-kitts-nevis-5th-enhanced-follow-up-report-technical-compliance-re-rating/",
    sourcePage: 17, publishedAt: "2026-11-18", addedAt: "2026-12-27",
    sha256: "91ee46eee52ac14fd971244230ddd3da45afaa821c1742a7d3604fb5ac8a37b8",
  },
  {
    iso2: "SL", country: "Sierra Leone", ratingsDate: "2026-05",
    reratings: { R19: "LC", R34: "LC" },
    sourceUrl: "https://www.giaba.org/mutualevaluation/3758__sierra-leone-(2026):-6th-enhanced-follow-up-report.html",
    sourcePage: 12, publishedAt: "2026-12", addedAt: "2026-12-27",
    sha256: "0737d23b5bac04c0eb7f5dce69accfc75fb02b605146c0e06e1ae8e116e1b116",
  },
  {
    // Its summary table prints R16 as LC, but the 2023 follow-up report raised R16 to C, as FATF records.
    iso2: "ZM", country: "Zambia", ratingsDate: "2026-09",
    reratings: { R24: "LC", R26: "C", R28: "LC" },
    sourceUrl: "https://www.esaamlg.org/reports/Zambia%20FUR-%20September%202026.pdf",
    sourcePage: 22, publishedAt: "2026-12-11", addedAt: "2026-12-27",
    sha256: "0b9630ed816d4cf7a4d7d27d293e784f5f2d3db0c70f36fba8c76f0897729c7f",
  },
];

/** The follow-up report behind a record's latest re-ratings. It holds no effectiveness grades. */
export function fatfReratingFor(published: FatfAssessmentRecord | undefined): FatfReratingEntry | undefined {
  return FATF_RERATINGS.find((entry) => entry.iso2 === published?.iso2 && entry.ratingsDate === published.ratingsDate);
}

/** The evaluation report a whole record came from, or undefined when it came from the workbook. */
export function fatfSupplementFor(published: FatfAssessmentRecord | undefined): FatfAssessmentSupplementEntry | undefined {
  return FATF_ASSESSMENT_SUPPLEMENT.find(({ record }) => record.iso2 === published?.iso2
    && record.methodology === published.methodology
    && record.assessmentDate === published.assessmentDate
    && record.ratingsDate === published.ratingsDate);
}

/** Replace or update a workbook record only when the supplement is newer. */
export function applyFatfSupplement(records: Map<string, FatfAssessmentRecord>): Map<string, FatfAssessmentRecord> {
  const merged = new Map(records);
  for (const { record } of FATF_ASSESSMENT_SUPPLEMENT) {
    const current = merged.get(record.iso2);
    const isNewer = !current || current.methodology < record.methodology
      || (current.methodology === record.methodology && (current.assessmentDate ?? "") < (record.assessmentDate ?? ""));
    if (isNewer) merged.set(record.iso2, record);
  }
  for (const { iso2, ratingsDate, reratings } of FATF_RERATINGS) {
    const current = merged.get(iso2);
    if (!current || (current.ratingsDate ?? "") >= ratingsDate) continue;
    merged.set(iso2, { ...current, ratingsDate, technicalCompliance: { ...current.technicalCompliance, ...reratings } });
  }
  return merged;
}
