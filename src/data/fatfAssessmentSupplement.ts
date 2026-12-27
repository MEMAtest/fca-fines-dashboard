import type { FatfAssessmentRecord } from "./fatfAssessmentData.js";

/**
 * Evaluations published after FATF last updated its ratings workbook, copied
 * from the ratings table in the report itself. The ingest uses an entry only
 * until the workbook carries an evaluation at least as recent, so entries here
 * retire themselves.
 */
export interface FatfAssessmentSupplementEntry {
  record: FatfAssessmentRecord;
  sourceUrl: string;
  sourcePage: number;
  publishedAt: string;
  /** When our scores started using it. */
  addedAt: string;
  sha256: string;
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
];

/** The report a published record came from, or undefined when it came from the workbook. */
export function fatfSupplementFor(published: FatfAssessmentRecord | undefined): FatfAssessmentSupplementEntry | undefined {
  return FATF_ASSESSMENT_SUPPLEMENT.find(({ record }) => record.iso2 === published?.iso2
    && record.methodology === published.methodology
    && record.assessmentDate === published.assessmentDate
    && record.ratingsDate === published.ratingsDate);
}

/** Replace a workbook record only when the supplement's evaluation is newer. */
export function applyFatfSupplement(records: Map<string, FatfAssessmentRecord>): Map<string, FatfAssessmentRecord> {
  const merged = new Map(records);
  for (const { record } of FATF_ASSESSMENT_SUPPLEMENT) {
    const current = merged.get(record.iso2);
    const isNewer = !current || current.methodology < record.methodology
      || (current.methodology === record.methodology && (current.assessmentDate ?? "") < (record.assessmentDate ?? ""));
    if (isNewer) merged.set(record.iso2, record);
  }
  return merged;
}
