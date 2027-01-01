import { getCurrentFatfAssessment } from "./fatfAssessmentV4.js";
import type { FatfAssessmentRecord } from "./fatfAssessmentData.js";
import { countryRiskMinimumScoreV4, countryRiskMinimumScore, type CountryRiskMinimumScore } from "./countryRiskMinimumScore.js";
import { beneficialOwnershipRegisterRisk, type BoRegisterEvidence } from "./beneficialOwnershipRegisters.js";
import { getFatfStatus, type FatfStatus } from "./fatfStatus.js";
import type { WgiDimensions } from "./governanceData.js";
import { getCurrentGovernanceDimensions, usesV4Governance, governanceInputs } from "./governanceV4.js";
import {
  getApprovedSanctions,
  getApprovedSanctionsCoverage,
  SANCTIONS_APPROVED_SNAPSHOT,
  type ApprovedSanctionsProgram,
  type ApprovedSanctionsCoverageCell,
} from "./sanctionsApprovedData.js";
import type { CountrySanctions, SanctionsTier } from "./sanctionsStatus.js";
import { countryRiskSourceStatus, fatfAssessmentStateFor, type CountryRiskSourceState } from "./countryRiskSources.js";
import type { RiskBand } from "./countryRiskScore.js";
import { estimateGovernance, estimatedExplanation, type GovernanceFamilyMember } from "./estimatedGovernance.js";
import { getCountryByIso2 } from "./countries.js";
import { nameInSentence } from "./nameInSentence.js";

/**
 * Country Risk v4 deliberately separates intrinsic country risk from legal
 * restrictions. Sanctions and FATF list status are overlays: they affect the
 * recommended treatment, but never add points to the country score. The two
 * explicit exceptions are a FATF public ICRG determination for a jurisdiction
 * without eligible assessment grades, where it substitutes for the two missing FATF
 * pillars, and the minimum scores in countryRiskMinimumScore.ts. A listing
 * can raise a rating but never lower it. A dependent territory with no World
 * Bank figures takes its governance from estimatedGovernance.ts. All of these
 * are labelled as such in the result.
 */
/** Preserve the v3 response shape. The calculation and its history are versioned separately. */
export const COUNTRY_RISK_V3_METHODOLOGY_VERSION = "4.3.0" as const;
export const COUNTRY_RISK_V3_PILLAR_WEIGHTS = {
  effectiveness: 0.35,
  safeguards: 0.30,
  governance: 0.25,
  stability: 0.10,
} as const;
// Incomplete input sets keep the last supported formula. Never invent grades.
const PROVISIONAL_WEIGHTS = {
  effectiveness: 0.45, safeguards: 0.20, governance: 0.35, stability: 0,
} as const;

/**
 * Pillar names, in the vocabulary the audience already reads.
 *
 * A FATF mutual evaluation has exactly two axes and they have settled names:
 * technical compliance (Recommendations 1-40) and effectiveness (the 11
 * Immediate Outcomes). The report used FATF's word for one and a coinage,
 * "Legal and supervisory safeguards", for the other, so half of a well-known
 * pair appeared under a name nobody outside this codebase uses.
 *
 * "ICRG" was worse than unfamiliar, it was ambiguous: on a country-risk page it
 * reads as the PRS Group's International Country Risk Guide, a commercial
 * country-risk rating, where we mean FATF's International Co-operation Review
 * Group. Readers recognise the lists that group publishes, not the group, so
 * the pillar is named for the listing.
 *
 * "Integrity" narrowed governance toward corruption, which is one of the six
 * World Bank dimensions behind it, not the whole of them.
 *
 * This is the single source of truth: countryRiskV3Presentation.ts re-exports
 * it rather than duplicating it, and the readable `arithmetic` string below
 * is built from these labels, not the internal pillar keys.
 */
export const COUNTRY_RISK_V3_PILLAR_LABELS = {
  effectiveness: "AML/CFT effectiveness",
  safeguards: "Technical compliance",
  governance: "Governance and institutions",
  stability: "Political stability",
  icrg: "FATF listing status",
} as const;

export type CountryRiskPublicationStatus = "complete" | "provisional" | "insufficient-data";
/** A plain-language publication class. `status` remains for API compatibility. */
export type CountryRiskResultKind = "complete" | "provisional" | "indicative-governance-proxy";
export type CountryRiskConfidence = "high" | "medium" | "low";
export type CountryRiskCoverageStatus = "available" | "unavailable" | "estimated";

export interface CountryRiskV3Pillar {
  score: number | null;
  weight: number;
  appliedWeight: number;
  contribution: number | null;
  evidenceCount: number;
  coverageStatus: CountryRiskCoverageStatus;
  sourceState: CountryRiskSourceState;
  explanation: string;
  /** Whose World Bank figure an estimated pillar borrows. */
  estimatedFrom?: { iso2: string; name: string };
}

export type BeneficialOwnershipAvailability =
  | "available"
  | "partial"
  | "unavailable";

export interface BeneficialOwnershipEvidence {
  /** FATF IO5 effectiveness risk, 0-10 (higher means higher risk). */
  effectiveness: number | null;
  /** FATF Recommendation 24 legal/technical risk, 0-10. */
  companies: number | null;
  /** FATF Recommendation 25 legal/technical risk, 0-10. */
  trustsAndArrangements: number | null;
  /** 60% IO5 + 20% R24 + 20% R25, when all three are present. */
  score: number | null;
  availability: BeneficialOwnershipAvailability;
  evidenceCount: number;
  /** Whether a live register exists and who may read it (Open Ownership, CC BY 4.0). */
  register: BoRegisterEvidence;
  formula: string;
  sourceUrl: string;
  assessmentDate: string | null;
  note: string;
}

export interface CountryRiskSanctionsOverlay {
  coverageComplete: boolean;
  sourceState: CountryRiskSourceState;
  highestTier?: SanctionsTier;
  programs: ApprovedSanctionsProgram[];
  reviewedAt: string | null;
  externalValidation: typeof SANCTIONS_APPROVED_SNAPSHOT.externalValidation;
  treatment: "screening-and-transaction-review" | "enhanced-review" | "no-direct-programme-identified" | "unavailable";
}

export interface CountryRiskFatfOverlay {
  listing: FatfStatus["listing"] | null;
  requiredAction: FatfStatus["requiredAction"] | null;
  lastReviewed: string | null;
  treatment: "countermeasures" | "enhanced-due-diligence" | "increased-monitoring" | "none";
}

export interface CountryRiskV3Result {
  methodologyVersion: typeof COUNTRY_RISK_V3_METHODOLOGY_VERSION;
  iso2: string;
  asOf: string;
  score: number | null;
  /** The weighted pillar score before any minimum. Equals `score` unless a minimum applied. */
  underlyingScore: number | null;
  /** The minimum this country is subject to, or null when none is. */
  minimumScore: CountryRiskMinimumScore | null;
  band: RiskBand | null;
  status: CountryRiskPublicationStatus;
  /** Explicitly distinguishes a one-pillar governance proxy from a composite provisional score. */
  resultKind: CountryRiskResultKind;
  confidence: CountryRiskConfidence;
  /** Boundary and weight sensitivity metadata for responsible interpretation. */
  sensitivity: {
    nearThreshold: boolean;
    nearestThreshold: number | null;
    scoreRange: { low: number; high: number } | null;
    maxWeightShift: number;
    assessmentAge?: { months: number; bandSensitive: boolean; fullAssessment: string };
  };
  pillars: {
    effectiveness: CountryRiskV3Pillar;
    safeguards: CountryRiskV3Pillar;
    governance: CountryRiskV3Pillar;
    stability: CountryRiskV3Pillar;
    /**
     * Present only where there are no eligible assessment grades and FATF has
     * nonetheless made a public determination about it. Substitutes for the two
     * MER pillars and carries their combined weight.
     */
    icrg: CountryRiskV3Pillar;
  };
  beneficialOwnership: BeneficialOwnershipEvidence;
  overlays: {
    sanctions: CountryRiskSanctionsOverlay;
    fatf: CountryRiskFatfOverlay;
  };
  sanctionsCoverageComplete: boolean;
  limitingReasons: string[];
  arithmetic: string;
}

export interface CountryRiskV3Inputs {
  assessment?: FatfAssessmentRecord;
  governance?: Partial<WgiDimensions>;
  sanctions?: CountrySanctions;
  sanctionsCoverageComplete?: boolean;
  sanctionsCoverage?: ApprovedSanctionsCoverageCell[];
  sourceStates?: Partial<Record<"fatfLists" | "aml" | "governance" | "sanctions", CountryRiskSourceState>>;
  /** Override the EU high-risk listing (tests and what-if checks). */
  euHighRiskListed?: boolean;
  /** Override the FATF listing; null means not listed (tests and what-if checks). */
  fatfStatus?: FatfStatus | null;
  /** Override the parent-and-territories figures an estimate draws on (tests). */
  governanceFamily?: readonly GovernanceFamilyMember[];
  asOf?: Date;
}

export const EFFECTIVENESS_RISK = { HE: 0, SE: 3.33, ME: 6.67, LE: 10 } as const;
export const TECHNICAL_RISK = { C: 0, LC: 3.33, PC: 6.67, NC: 10 } as const;
const IMPOSERS = ["OFAC", "UK", "EU", "UN"] as const;
const round1 = (value: number) => Math.round(value * 10) / 10;
const round4 = (value: number) => Math.round(value * 10_000) / 10_000;
const mean = (values: number[]) => values.length
  ? values.reduce((sum, value) => sum + value, 0) / values.length
  : null;

function assessmentValue(record: FatfAssessmentRecord | undefined, key: `IO${number}` | `R${number}`): number | null {
  if (!record) return null;
  const raw = key.startsWith("IO")
    ? record.effectiveness[key as keyof typeof record.effectiveness]
    : record.technicalCompliance[key as keyof typeof record.technicalCompliance];
  if (!raw || !Object.prototype.hasOwnProperty.call(key.startsWith("IO") ? EFFECTIVENESS_RISK : TECHNICAL_RISK, raw)) return null;
  return key.startsWith("IO")
    ? EFFECTIVENESS_RISK[raw as keyof typeof EFFECTIVENESS_RISK]
    : TECHNICAL_RISK[raw as keyof typeof TECHNICAL_RISK];
}

// Exact half-up at one decimal for the 0/3.33/6.67/10 evidence scale.
const gradeMean = (values: number[]) =>
  Math.floor((values.reduce((sum, value) => sum + Math.round(value * 100), 0) + 5 * values.length) / (10 * values.length)) / 10;

/** FATF effectiveness risk, requiring all eleven Immediate Outcomes. */
export function fatfEffectivenessRisk(record: FatfAssessmentRecord | undefined): {
  score: number | null;
  evidenceCount: number;
} {
  const values = Array.from({ length: 11 }, (_, index) => assessmentValue(record, `IO${index + 1}`));
  if (values.some((value) => value === null)) {
    return { score: null, evidenceCount: values.filter((value) => value !== null).length };
  }
  return { score: gradeMean(values as number[]), evidenceCount: values.length };
}

/** FATF technical safeguard risk, excluding recommendations explicitly marked NA. */
export function fatfSafeguardsRisk(record: FatfAssessmentRecord | undefined): {
  score: number | null;
  evidenceCount: number;
} {
  if (!record) return { score: null, evidenceCount: 0 };
  const notApplicable = new Set(record.technicalNotApplicable ?? []);
  const values: number[] = [];
  let evidenceCount = 0;
  for (let index = 1; index <= 40; index += 1) {
    const key = `R${index}` as `R${number}`;
    const value = assessmentValue(record, key);
    if (value !== null) {
      values.push(value);
      evidenceCount += 1;
    } else if (notApplicable.has(key)) {
      evidenceCount += 1;
    }
  }
  // Every Recommendation must be rated or explicitly marked not applicable.
  if (evidenceCount !== 40 || values.length === 0) return { score: null, evidenceCount };
  return { score: gradeMean(values), evidenceCount };
}

/**
 * Beneficial ownership is an interpretable breakout, not an additional headline
 * weight. It combines FATF IO5 effectiveness with Recommendations 24 and 25,
 * and now with whether a register actually exists and who may read it.
 *
 * The two halves answer different questions and neither substitutes for the
 * other. FATF rates the legal framework and how well it works in practice; Open
 * Ownership records the operational reality — a country can hold a Largely
 * Compliant rating on Recommendation 24 while its register is readable only by
 * the registrar, and a country can run an open register while enforcement of it
 * is weak. They overlap enough that the register is weighted modestly at 20%,
 * leaving FATF's assessment at 80% of the breakout.
 *
 * Where the register position is unknown, the FATF-only formula is used
 * unchanged rather than treating "unrecorded" as a bad result.
 */
export function beneficialOwnershipRisk(
  record: FatfAssessmentRecord | undefined,
  iso2?: string,
): BeneficialOwnershipEvidence {
  const effectiveness = assessmentValue(record, "IO5");
  const companies = assessmentValue(record, "R24");
  const trustsAndArrangements = assessmentValue(record, "R25");
  const values = [effectiveness, companies, trustsAndArrangements];
  const evidenceCount = values.filter((value): value is number => value !== null).length;
  const register = beneficialOwnershipRegisterRisk(iso2 ?? record?.iso2 ?? null);
  const fatfScore = evidenceCount === 3
    ? (effectiveness as number) * 0.6 + (companies as number) * 0.2 + (trustsAndArrangements as number) * 0.2
    : null;
  const score = fatfScore === null
    // No FATF ratings: the register is the only beneficial-ownership evidence
    // there is, so it stands alone rather than the breakout showing nothing.
    ? (register.risk === null ? null : round1(register.risk))
    : register.risk === null
      ? round1(fatfScore)
      : round1(fatfScore * 0.8 + register.risk * 0.2);
  return {
    effectiveness,
    companies,
    trustsAndArrangements,
    score,
    availability: evidenceCount === 3
      ? "available"
      : evidenceCount > 0 || register.risk !== null ? "partial" : "unavailable",
    evidenceCount,
    register,
    formula: fatfScore === null
      ? "Register access only; no FATF beneficial-ownership ratings are available"
      : register.risk === null
        ? "60% FATF IO5 effectiveness + 20% Recommendation 24 + 20% Recommendation 25"
        : "80% FATF (60% IO5 + 20% R24 + 20% R25) + 20% register access",
    sourceUrl: "https://www.fatf-gafi.org/en/publications/Mutualevaluations/Fatf-methodology.html",
    assessmentDate: record?.assessmentDate ?? null,
    note: "A register being public or restricted is shown separately; register availability alone does not establish beneficial-ownership effectiveness.",
  };
}

export function governanceSafeguardsRisk(dimensions: Partial<WgiDimensions> | undefined): {
  score: number | null;
  evidenceCount: number;
} {
  if (!dimensions) return { score: null, evidenceCount: 0 };
  const values = [dimensions.cc, dimensions.rl, dimensions.rq, dimensions.ge, dimensions.pv, dimensions.va]
    .filter((value): value is number => value !== undefined)
    .map((value) => (100 - Math.max(0, Math.min(100, value))) / 10);
  // Five of the six dimensions is still a governance picture. Requiring all six
  // dropped US Virgin Islands for want of one series (Voice and Accountability),
  // which is a data-coverage quirk rather than a reason to publish nothing about
  // a jurisdiction. Exactly three countries have five dimensions — Bermuda,
  // Anguilla and US Virgin Islands — and none has between one and four, so this
  // threshold admits those three and changes nothing else.
  return {
    score: values.length >= 5 ? round1(mean(values) as number) : null,
    evidenceCount: values.length,
  };
}

/**
 * FATF's public statements as AML/CFT framework evidence, used ONLY where the
 * country has no eligible assessment grades in this calculation.
 *
 * The v3 model treats FATF listing as an overlay — a legal treatment that never
 * moves the score — and for an assessed country that is right: the MER ratings
 * already measure the framework, and adding the listing on top would double
 * count the same finding.
 *
 * For an unassessed country the reasoning inverts. FATF speaks about a
 * jurisdiction's AML/CFT regime in two ways: mutual evaluation ratings, and
 * ICRG public statements. Iran and North Korea have no MER, but FATF has
 * publicly determined that their strategic AML/CFT deficiencies are serious
 * enough to require countermeasures. That is a finding about the AML framework,
 * made by the standard-setter, through its own process. Discarding it and
 * scoring those countries on World Bank governance alone put Iran at 6.7 and
 * North Korea at 6.8 — below the 75th percentile, ranked beneath fifty
 * countries with functioning AML regimes.
 *
 * So: where there is no MER, the ICRG determination stands in for the two
 * FATF-derived pillars and carries their combined weight. Where there IS an
 * MER, this returns null and nothing changes.
 *
 * Values are ordinal positions on FATF's own escalation ladder, not estimates
 * of a rating the assessors never gave.
 */
export function icrgFrameworkRisk(
  listing: FatfStatus | undefined,
  hasAssessment: boolean,
): { score: number | null; evidenceCount: number } {
  if (hasAssessment || !listing) return { score: null, evidenceCount: 0 };
  if (listing.listing === "call-for-action") {
    return {
      score: listing.requiredAction === "countermeasures" ? 9.5 : 8.5,
      evidenceCount: 1,
    };
  }
  if (listing.listing === "increased-monitoring") return { score: 6.5, evidenceCount: 1 };
  return { score: null, evidenceCount: 0 };
}

function assessmentMonths(assessment: FatfAssessmentRecord | undefined, asOf: Date) {
  // A technical follow-up does not restart the clock on the full evaluation.
  const full = /^(\d{4})-(0[1-9]|1[0-2])/.exec(assessment?.assessmentDate ?? "");
  if (!full || !Number.isFinite(asOf.getTime())) return null;
  const months = (asOf.getUTCFullYear() - Number(full[1])) * 12 + asOf.getUTCMonth() + 1 - Number(full[2]);
  return months >= 0 ? months : null;
}

function weightedTenths(values: ReadonlyArray<readonly [string, number | null, number]>, shift = 0) {
  const numerator = values.reduce((sum, [key, v, w]) => {
    if (v === null) return sum;
    const units = Math.round(v * 10) + (key === "effectiveness" ? shift * 10 : 0);
    return sum + Math.max(0, Math.min(100, units)) * Math.round(w * 100);
  }, 0);
  return Math.floor((numerator + 50) / 100) / 10;
}

function assessmentAgeYears(assessment: FatfAssessmentRecord | undefined, asOf: Date): number | null {
  if (!assessment?.assessmentDate) return null;
  const parsed = /^\d{4}$/.test(assessment.assessmentDate)
    ? new Date(`${assessment.assessmentDate}-01-01T00:00:00Z`)
    : new Date(assessment.assessmentDate);
  if (Number.isNaN(parsed.getTime())) return null;
  return (asOf.getTime() - parsed.getTime()) / (365.25 * 24 * 60 * 60 * 1000);
}

function confidenceFor(states: CountryRiskSourceState[], status: CountryRiskPublicationStatus, age: number | null): CountryRiskConfidence {
  if (status !== "complete" || states.some((state) => state === "unavailable" || state === "review-required")) return "low";
  if (age === null || age > 8) return "low";
  if (states.includes("stale") || age > 5) return "medium";
  return "high";
}

const BAND_THRESHOLDS = [3.8, 5, 7] as const;

/** Applies to the published one-decimal score only, not to previous releases or due diligence. */
export function currentBandFor(score: number, provisional = false): RiskBand {
  const [moderate, high, veryHigh] = BAND_THRESHOLDS;
  return score >= veryHigh ? "very-high" : score >= high ? "high" :
    provisional || score >= moderate ? "moderate" : "low";
}

function sensitivityFor(
  score: number | null,
  available: ReadonlyArray<readonly [string, number | null, number]>,
  provisional: boolean,
): CountryRiskV3Result["sensitivity"] {
  if (score === null || available.length === 0) {
    return { nearThreshold: false, nearestThreshold: null, scoreRange: null, maxWeightShift: 0 };
  }
  const baseline = available.filter(([, value]) => value !== null) as Array<[string, number, number]>;
  // Partial results cannot cross into Lower even under a change in weights.
  const thresholds: readonly number[] = baseline.length === 4 && !provisional ? BAND_THRESHOLDS : BAND_THRESHOLDS.slice(1);
  const nearestThreshold = thresholds.reduce<number | null>((nearest, threshold) =>
    nearest === null || Math.abs(score - threshold) < Math.abs(score - nearest) ? threshold : nearest, null);
  // A one-pillar result is intentionally published as an indicative proxy.
  // There is no meaningful weight perturbation to perform when only one input
  // exists, so do not present a degenerate `x–x` sensitivity range as if it
  // were a robustness interval.
  if (baseline.length < 2) {
    return {
      nearThreshold: thresholds.some((threshold) => Math.abs(Math.round(score * 10) - threshold * 10) <= 2),
      nearestThreshold,
      scoreRange: null,
      maxWeightShift: 0,
    };
  }
  const candidateScores = [score];
  // A bounded ±20% relative perturbation is a display sensitivity check, not a
  // new score. It tells the reader whether the headline is robust to reasonable
  // weighting choices without silently changing the approved formula.
  baseline.forEach(([, , weight], index) => {
    for (const direction of [-1, 1]) {
      const weights = baseline.map(([, , current], i) => current * (i === index ? 1 + direction * 0.2 : 1));
      const weightSum = weights.reduce((sum, current) => sum + current, 0);
      candidateScores.push(round1(baseline.reduce((sum, [, current], i) => sum + current * (weights[i] / weightSum), 0)));
    }
  });
  const low = Math.min(...candidateScores);
  const high = Math.max(...candidateScores);
  return {
    nearThreshold: thresholds.some((threshold) => Math.abs(Math.round(score * 10) - threshold * 10) <= 2),
    nearestThreshold,
    scoreRange: { low, high },
    maxWeightShift: round1(high - low),
  };
}

/** Reasonable changes to the weights cannot take a published score below its minimum. */
function sensitivityWithMinimum(
  sensitivity: CountryRiskV3Result["sensitivity"],
  minimum: CountryRiskMinimumScore | null,
): CountryRiskV3Result["sensitivity"] {
  if (!minimum) return sensitivity;
  if (!minimum.applied) {
    const range = sensitivity.scoreRange;
    if (!range || range.low >= minimum.value) return sensitivity;
    return { ...sensitivity, scoreRange: { low: minimum.value, high: range.high }, maxWeightShift: round1(range.high - minimum.value) };
  }
  const low = minimum.value;
  const high = Math.max(minimum.value, sensitivity.scoreRange?.high ?? minimum.value);
  return {
    nearThreshold: false,
    nearestThreshold: minimum.value,
    scoreRange: high > low ? { low, high } : null,
    maxWeightShift: round1(high - low),
  };
}

function highestTier(sanctions: CountrySanctions | undefined): SanctionsTier | undefined {
  const rank: Record<SanctionsTier, number> = { targeted: 1, sectoral: 2, comprehensive: 3 };
  return sanctions?.programs.reduce<SanctionsTier | undefined>((top, program) =>
    !top || rank[program.tier] > rank[top] ? program.tier : top, undefined);
}

function sanctionsTreatment(tier: SanctionsTier | undefined, coverageComplete: boolean): CountryRiskSanctionsOverlay["treatment"] {
  if (!coverageComplete) return "unavailable";
  if (!tier) return "no-direct-programme-identified";
  return tier === "comprehensive" ? "enhanced-review" : "screening-and-transaction-review";
}

export function hasCompleteCountrySanctionsCoverage(coverage: ApprovedSanctionsCoverageCell[]): boolean {
  if (coverage.length !== IMPOSERS.length) return false;
  const byImposer = new Set(coverage.map((cell) => cell.imposer));
  return IMPOSERS.every((imposer) => byImposer.has(imposer));
}

export function computeCountryRiskV3(iso2: string, supplied: CountryRiskV3Inputs = {}): CountryRiskV3Result {
  const code = iso2.toUpperCase();
  const asOf = supplied.asOf ?? new Date();
  const assessment = supplied.assessment ?? getCurrentFatfAssessment(code);
  const governance = supplied.governance ?? getCurrentGovernanceDimensions(code);
  const sanctions = supplied.sanctions ?? getApprovedSanctions(code);
  const assessmentState = supplied.sourceStates?.aml ?? fatfAssessmentStateFor(code, asOf);
  const fatfListState = supplied.sourceStates?.fatfLists ?? countryRiskSourceStatus("fatf-lists", asOf).state;
  const governanceState = supplied.sourceStates?.governance ?? countryRiskSourceStatus("world-bank-wgi", asOf, code).state;
  const sanctionsState = supplied.sourceStates?.sanctions ?? countryRiskSourceStatus("sanctions-regimes", asOf).state;
  const coverage = supplied.sanctionsCoverage ?? getApprovedSanctionsCoverage(code);
  const sanctionsCoverageComplete = supplied.sanctionsCoverageComplete !== undefined
    ? supplied.sanctionsCoverageComplete
    : SANCTIONS_APPROVED_SNAPSHOT.coverageComplete && hasCompleteCountrySanctionsCoverage(coverage);
  const effectiveness = fatfEffectivenessRisk(assessment);
  const safeguards = fatfSafeguardsRisk(assessment);
  const fullInputs = usesV4Governance(code) && effectiveness.score !== null && safeguards.score !== null;
  const split = fullInputs ? governanceInputs(governance) : null;
  const governanceValue = split ?? governanceSafeguardsRisk(governance);
  const full = fullInputs && governanceValue.score !== null;
  const estimate = effectiveness.score !== null && safeguards.score !== null
    ? estimateGovernance(code, governance, supplied.governanceFamily)
    : null;
  // An estimate is weighted like a full rating but is still published as provisional.
  const fourPart = full || estimate !== null;
  const governanceScore = estimate?.governance.score ?? governanceValue.score;
  const stabilityScore = estimate?.stability.score ?? split?.stability ?? null;
  const weights = fourPart ? COUNTRY_RISK_V3_PILLAR_WEIGHTS : PROVISIONAL_WEIGHTS;
  // Substitutes for the two MER pillars where eligible grades are missing, and
  // carries their combined 65%. Null whenever an MER is present.
  const fatf = supplied.fatfStatus !== undefined ? supplied.fatfStatus ?? undefined : getFatfStatus(code);
  const standIn = icrgFrameworkRisk(fatf, Boolean(assessment));
  // A listing can raise a rating but never reduce it.
  const standInLowers = standIn.score !== null && governanceScore !== null && standIn.score < governanceScore;
  const icrg = standInLowers ? { ...standIn, score: null } : standIn;
  const values = [
    ["effectiveness", effectiveness.score, weights.effectiveness],
    ["safeguards", safeguards.score, weights.safeguards],
    ["icrg", icrg.score, weights.effectiveness + weights.safeguards],
    ["governance", governanceScore, weights.governance],
    ["stability", stabilityScore, weights.stability],
  ] as const;
  const available = values.filter(([, score]) => score !== null);
  // "complete" still means a full mutual evaluation plus governance. One pillar
  // now publishes rather than withholding: a governance reading for Somalia or
  // Libya is thin evidence, but it is real evidence, and printing nothing at all
  // was read as having nothing to say about them.
  const status: CountryRiskPublicationStatus = full
    ? "complete"
    : available.length === 0 ? "insufficient-data" : "provisional";
  const resultKind: CountryRiskResultKind = available.length === 1 && governanceScore !== null
    ? "indicative-governance-proxy"
    : status === "complete" ? "complete" : "provisional";
  const availableWeight = available.reduce((sum, [, , weight]) => sum + weight, 0);
  const appliedWeight = (key: (typeof values)[number][0]) => {
    if (status === "insufficient-data") return 0;
    const entry = available.find(([candidate]) => candidate === key);
    return entry && availableWeight ? round4(entry[2] / availableWeight) : 0;
  };
  const underlyingScore = status === "insufficient-data"
    ? null
    : fourPart
      // Integer tenths and percentage points: 3.05 always becomes 3.1.
      ? weightedTenths(values)
      : round1(available.reduce((sum, [key, value]) => sum + (value as number) * appliedWeight(key), 0));
  // Presence of a programme is positive evidence, so an incomplete catalogue
  // elsewhere must not switch the minimum off.
  const listing = fatf?.listing ?? null;
  const minimumScore = fourPart
    ? countryRiskMinimumScoreV4(code, underlyingScore, sanctions?.programs ?? [], supplied.euHighRiskListed, asOf, listing)
    : countryRiskMinimumScore(code, underlyingScore, sanctions?.programs ?? [], supplied.euHighRiskListed, listing);
  const score = minimumScore?.applied ? minimumScore.value : underlyingScore;
  const band = score === null ? null : currentBandFor(score, !full);
  const sensitivity = sensitivityWithMinimum(sensitivityFor(underlyingScore, values, !full), minimumScore);
  const months = assessmentMonths(assessment, asOf);
  if (full && months !== null && months >= 60) {
    // Sensitivity only: uncertainty cannot silently increase or decrease the rating.
    const stressedBand = (shift: number) => currentBandFor(Math.max(minimumScore?.value ?? 0, weightedTenths(values, shift)));
    sensitivity.assessmentAge = {
      months, fullAssessment: assessment!.assessmentDate!.slice(0, 7),
      bandSensitive: stressedBand(-1) !== stressedBand(1),
    };
  }

  const sanctionsTier = highestTier(sanctions);
  const sanctionsOverlay: CountryRiskSanctionsOverlay = {
    coverageComplete: sanctionsCoverageComplete,
    sourceState: sanctionsState,
    highestTier: sanctionsTier,
    programs: sanctionsCoverageComplete ? (sanctions?.programs ?? []) as ApprovedSanctionsProgram[] : [],
    reviewedAt: SANCTIONS_APPROVED_SNAPSHOT.effectiveAt,
    externalValidation: SANCTIONS_APPROVED_SNAPSHOT.externalValidation,
    treatment: sanctionsTreatment(sanctionsTier, sanctionsCoverageComplete),
  };
  const fatfOverlay: CountryRiskFatfOverlay = {
    listing: fatf?.listing ?? null,
    requiredAction: fatf?.requiredAction ?? null,
    lastReviewed: fatf?.lastReviewed ?? null,
    treatment: fatf?.listing === "call-for-action"
      ? fatf.requiredAction === "countermeasures" ? "countermeasures" : "enhanced-due-diligence"
      : fatf?.listing === "increased-monitoring" ? "increased-monitoring" : "none",
  };
  const limitingReasons: string[] = [];
  if (sensitivity.assessmentAge?.bandSensitive) {
    limitingReasons.push("The full assessment is at least five years old. A one-point change in effectiveness risk could change the band");
  }
  if (estimate) {
    limitingReasons.push(`Provisional: governance and political stability are estimated because the World Bank publishes no figures for ${nameInSentence(getCountryByIso2(code)!.name)}.`);
  } else if (!full) limitingReasons.push("Provisional: we retain the previous calculation because a full assessment or governance evidence is missing.");
  if (effectiveness.score === null) limitingReasons.push("FATF effectiveness ratings are incomplete");
  if (safeguards.score === null) limitingReasons.push("FATF technical safeguard ratings are incomplete");
  if (governanceScore === null) limitingReasons.push("World Bank governance data is incomplete");
  if (standInLowers) {
    limitingReasons.push("The FATF listing would lower this figure, so it is not used. A listing can raise a rating but never reduce it.");
  }
  if (icrg.score !== null) {
    limitingReasons.push(
      "Eligible assessment grades are unavailable for this calculation. The FATF public listing is used instead.",
    );
  }
  if (available.length === 1) {
    limitingReasons.push("Only one line of evidence is available, so the score is indicative rather than a composite");
  }
  if (!sanctionsCoverageComplete) limitingReasons.push("Sanctions overlay coverage is not complete; no absence is assumed");
  if (assessment && assessmentAgeYears(assessment, asOf) === null) limitingReasons.push("FATF assessment date is unavailable");
  const buildPillar = (
    scoreValue: number | null,
    weight: number,
    evidenceCount: number,
    sourceState: CountryRiskSourceState,
    explanation: string,
    key: (typeof values)[number][0],
  ): CountryRiskV3Pillar => ({
    score: scoreValue,
    weight,
    appliedWeight: appliedWeight(key),
    contribution: scoreValue === null || status === "insufficient-data"
      ? null
      : fourPart ? round4(scoreValue * appliedWeight(key)) : round1(scoreValue * appliedWeight(key)),
    evidenceCount,
    coverageStatus: scoreValue === null ? "unavailable" : "available",
    sourceState,
    explanation,
  });
  const estimatedPillar = (pillar: "governance" | "stability"): CountryRiskV3Pillar => ({
    ...buildPillar(
      estimate![pillar].score,
      weights[pillar],
      0,
      supplied.sourceStates?.governance ?? countryRiskSourceStatus("world-bank-wgi", asOf, estimate![pillar].from.iso2).state,
      estimatedExplanation(code, estimate!, pillar),
      pillar,
    ),
    coverageStatus: "estimated",
    estimatedFrom: estimate![pillar].from,
  });
  return {
    methodologyVersion: COUNTRY_RISK_V3_METHODOLOGY_VERSION,
    iso2: code,
    asOf: asOf.toISOString(),
    score,
    underlyingScore,
    minimumScore,
    band,
    status,
    resultKind,
    confidence: confidenceFor([fatfListState, assessmentState, governanceState], status, assessmentAgeYears(assessment, asOf)),
    sensitivity,
    pillars: {
      effectiveness: buildPillar(effectiveness.score, weights.effectiveness, effectiveness.evidenceCount, assessmentState, "FATF effectiveness across the 11 Immediate Outcomes.", "effectiveness"),
      safeguards: buildPillar(safeguards.score, weights.safeguards, safeguards.evidenceCount, assessmentState, "FATF technical compliance across Recommendations 1-40, excluding explicit not-applicable ratings.", "safeguards"),
      governance: estimate ? estimatedPillar("governance") : buildPillar(governanceValue.score, weights.governance, governanceValue.evidenceCount, governanceState, full ? "World Bank governance indicators excluding political stability." : "Mean of available World Bank governance indicators, inverted to measure risk.", "governance"),
      stability: estimate ? estimatedPillar("stability") : buildPillar(split?.stability ?? null, weights.stability, full ? 1 : 0, governanceState, "World Bank political stability, scored separately from the other governance indicators.", "stability"),
      icrg: buildPillar(
        icrg.score,
        weights.effectiveness + weights.safeguards,
        icrg.evidenceCount,
        fatfListState,
        standInLowers
          ? "The FATF listing would lower this figure, so it is not used."
          : "FATF public listing used because eligible assessment grades are unavailable for this calculation.",
        "icrg",
      ),
    },
    beneficialOwnership: beneficialOwnershipRisk(assessment, code),
    overlays: { sanctions: sanctionsOverlay, fatf: fatfOverlay },
    sanctionsCoverageComplete,
    limitingReasons,
    // Readable equation only: pillar LABELS, not internal keys, and no
    // trailing caveat. The overlay/substitute caveat is carried by the
    // sentence already rendered beside the arithmetic (CountryRiskV3Panel's
    // closing note, CountryHub's "Why this changed" detail), not duplicated
    // here.
    arithmetic: score === null
      ? "Score withheld: no scored evidence is available for this jurisdiction."
      : `${available.map(([key, value]) => `${COUNTRY_RISK_V3_PILLAR_LABELS[key]} ${value} × ${round1(appliedWeight(key) * 100)}%`).join(" + ")} = ${underlyingScore}${minimumScore?.applied ? `; raised to the ${minimumScore.value.toFixed(1)} minimum (${minimumScore.reason})` : ""}${estimate ? ". Governance and political stability are estimated." : ""}`,
  };
}
