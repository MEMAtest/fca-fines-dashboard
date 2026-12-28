/** Score-only research candidate; no publication, source approval or client imports. */
import { getFatfAssessment, type FatfAssessmentRecord } from "../../../src/data/fatfAssessmentData.js";
import { getConflictExposure } from "../../../src/data/conflictExposure.js";
import { bandFor } from "../../../src/data/countryRiskScore.js";
import { reviewRoute } from "../../../src/data/countrySanctionsReview.js";
import { computeCountryRiskV3, EFFECTIVENESS_RISK, TECHNICAL_RISK,
  type CountryRiskSanctionsOverlay } from "../../../src/data/countryRiskV3.js";
import type { Country } from "../../../src/data/countries.js";

const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
function halfUp(n: number, d: number) {
  if (!Number.isSafeInteger(n) || n < 0 || !Number.isSafeInteger(d) || d <= 0) throw Error("Invalid scaled inputs");
  return Math.floor((n + Math.floor(d / 2)) / d);
}

// Work in published hundredths, then round to pillar tenths exactly once.
export function assessmentTenths(record?: FatfAssessmentRecord) {
  if (!record) return null;
  const outcomes = Array.from({ length: 11 }, (_, i) => record.effectiveness[`IO${i + 1}`]);
  const na = new Set(record.technicalNotApplicable ?? []);
  const recommendations: number[] = [];
  for (let i = 1; i <= 40; ++i) {
    const key = `R${i}` as const;
    const rating = record.technicalCompliance[key];
    if (na.has(key)) {
      if (rating !== undefined) throw Error("Contradictory technical rating");
      continue;
    }
    if (!rating || !Number.isFinite(TECHNICAL_RISK[rating])) return null;
    recommendations.push(Math.round(TECHNICAL_RISK[rating] * 100));
  }
  if (!recommendations.length || outcomes.some(r => !r || !Number.isFinite(EFFECTIVENESS_RISK[r]))) return null;
  return {
    effectiveness: halfUp(sum(outcomes.map(r => Math.round(EFFECTIVENESS_RISK[r!] * 100))), 110),
    safeguards: halfUp(sum(recommendations), 10 * recommendations.length),
  };
}

// CC, RL, RQ, GE, PV, VA. Preserve the 35/6 percentage points of stability.
// With 5 values, redistribute ONLY the other four dimensions' share, never stand in for PV.
export function governanceTenths(row?: readonly (number | null)[]) {
  if (!row || row.length !== 6 || row[4] == null) return null;
  const others = row.filter((x, i): x is number => i !== 4 && x !== null);
  if (others.length < 4 || row.some(x => x !== null && (!Number.isFinite(x) || x < 0 || x > 100))) return null;
  const scale = 10_000_000;
  const risk = (x: number) => 100 * scale - Math.round(x * scale);
  return halfUp(35 * others.length * risk(row[4]) + 85 * sum(others.map(risk)), 120 * others.length * scale);
}

export function financialReview(overlay: CountryRiskSanctionsOverlay, asOf: Date) {
  const route = reviewRoute(overlay, asOf).route;
  const hold = route === "verify-coverage" || route === "verify-instrument-dates";
  const broad = overlay.programs.filter(p => p.relationship === "direct-country-exposure"
    && p.legalStatus === "active" && (p.tier === "sectoral" || p.tier === "comprehensive")
    && p.measures.includes("financial-restriction"));
  const authorities = [...new Set(broad.map(p => p.imposer))].sort();
  // Screening scenario, NOT a conclusion about a customer's transaction.
  const three = !hold && (["EU", "OFAC", "UK"] as const).every(a => authorities.includes(a));
  const missingStart = [...new Set(broad.filter(p => !p.legalEffectiveFrom).map(p => p.imposer))].sort();
  return { route, hold, three, authorities, missingStart };
}

export function weightedTenths(e: number, t: number, g: number) {
  if (![e,t,g].every(x => Number.isInteger(x) && x >= 0 && x <= 100)) throw Error("Invalid pillar");
  return halfUp(45 * e + 35 * t + 20 * g, 100);
}

// 16 December 2026 FATF 2013-methodology consolidated ratings, independently
// cross-checked against the reports listed in the review notes. Never write to the source.
const differences = [
  { iso: "BS", date: "2022-12", key: "R2", from: "LC", to: "C" },
  { iso: "JM", date: "2024-01", key: "R19", from: "C", to: "LC" },
  { iso: "MD", date: "2025-06", key: "R25", from: "PC", to: "LC" },
] as const;

export function reviewAssessment(record?: FatfAssessmentRecord): {
  record: FatfAssessmentRecord | undefined;
  change: typeof differences[number] | null;
} {
  const change = differences.find(d => d.iso === record?.iso2);
  if (!change || !record) return { record, change: null };
  const actual = record.technicalCompliance[change.key];
  if (record.methodology !== "2013" || record.ratingsDate !== change.date)
    throw Error("Reconcile changed assessment date or methodology: " + record.iso2);
  if (actual === change.to) return { record, change: null };
  if (actual !== change.from) throw Error("Unexpected source rating: " + record.iso2);
  return {
    record: { ...record, technicalCompliance: { ...record.technicalCompliance, [change.key]: change.to } },
    change,
  };
}

export function reviewProfile(country: Country, row: readonly (number | null)[] | undefined, asOf: Date) {
  const iso = country.iso2;
  const live = computeCountryRiskV3(iso, { asOf });
  const { record, change } = reviewAssessment(getFatfAssessment(iso));
  const assessment = assessmentTenths(record);
  const governance = governanceTenths(row);
  const financial = financialReview(live.overlays.sanctions, asOf);
  const conflict = getConflictExposure(iso);
  const holds: string[] = [];
  if (change) holds.push("reconcile-rating-source");
  if (!assessment) holds.push("incomplete-assessment");
  if (governance === null) holds.push("insufficient-governance");
  if (financial.hold) holds.push(financial.route);
  if (live.pillars.effectiveness.sourceState !== "current" || live.pillars.safeguards.sourceState !== "current")
    holds.push("assessment-source");
  const underlying = assessment && governance !== null
    ? weightedTenths(assessment.effectiveness, assessment.safeguards, governance) / 10 : null;
  const score = underlying === null ? null : Math.max(underlying, live.minimumScore?.value ?? 0);
  const band = score === null ? null : bandFor(score);
  // Keep conflict visible without counting the same exposure again through an arbitrary uplift.
  if (conflict.level === "high" && score !== null && live.score !== null && score < live.score && band !== live.band)
    holds.push("high-conflict-band-reduction");
  if (financial.three && financial.missingStart.length) holds.push("financial-instrument-start");
  return {
    iso, name: country.name, region: country.region, live: live.score, liveBand: live.band,
    liveBasis: live.resultKind, assessment, governance, governanceCount: row?.filter(x => x !== null).length ?? 0,
    underlying, minimum: live.minimumScore?.value ?? null, score, band,
    ifRestrictionsApply: financial.three && score !== null ? Math.max(8, score) : null,
    financial, change, conflict: conflict.level, holds,
  };
}
