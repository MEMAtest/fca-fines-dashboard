import { getFatfAssessment, type FatfAssessmentRecord } from "./fatfAssessmentData.js";

// Checked against the 16 December 2026 consolidated ratings and the cited
// follow-ups. Never rewrite the historic workbook or override a new rating.
export const corrections = {
  BS: { month: "2022-12", key: "R2", from: "LC", to: "C", source: "https://www.fatf-gafi.org/content/dam/fatf-gafi/fsrb-fur/cfatf-4mer-1fur-the-bahamas%20.pdf.coredownload.inline.pdf#page=5" },
  JM: { month: "2024-01", key: "R19", from: "C", to: "LC", source: "https://www.fatf-gafi.org/content/dam/fatf-gafi/fsrb-fur/Jamaica-FUR-2024.pdf.coredownload.inline.pdf#page=8" },
  MD: { month: "2025-06", key: "R25", from: "PC", to: "LC", source: "https://rm.coe.int/moneyval-2025-3-md-5th-round-3rd-enhanced-fur/1680b66aef#page=25" },
} as const;

export function getCurrentFatfAssessment(iso: string): FatfAssessmentRecord | undefined {
  const record = getFatfAssessment(iso);
  if (!record) return undefined;
  const fix = corrections[record.iso2 as keyof typeof corrections];
  if (!fix || record.methodology !== "2013" || record.ratingsDate !== fix.month ||
      record.technicalCompliance[fix.key] !== fix.from) return record;
  return { ...record, technicalCompliance: { ...record.technicalCompliance, [fix.key]: fix.to } };
}
