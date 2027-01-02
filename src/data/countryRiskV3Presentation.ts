import type { CountryRiskV3Result } from "./countryRiskV3.js";
import { COUNTRY_RISK_V3_METHODOLOGY_VERSION, COUNTRY_RISK_V3_PILLAR_LABELS, COUNTRY_RISK_V3_PILLAR_WEIGHTS } from "./countryRiskV3.js";
import { bandLabel } from "./countryRiskScore.js";
import { minimumScoreSentence } from "./countryRiskMinimumScore.js";

export { COUNTRY_RISK_V3_PILLAR_LABELS };

// Shared by the live methodology, country profiles, crawlable pages and workbook.
export const COUNTRY_METHOD_DATE = "2027-01-01";
export const COUNTRY_METHOD_LABEL = `Methodology ${COUNTRY_RISK_V3_METHODOLOGY_VERSION} · 1 January 2027`;
export const COUNTRY_BAND_RULE = "For a full rating, we use the rounded score: Lower 0–3.7, Moderate 3.8–4.9, High 5.0–6.9 and Very high 7.0–10. A provisional score of 3.7 or less stays Moderate because some information is missing.";
export const COUNTRY_CHECKS_RULE = "We show one country rating. For customer checks, we keep the stricter of the previous and current minimum checks, then apply any extra checks for listings, sanctions and other restrictions. A lower score alone never reduces checks.";
export const COUNTRY_WEIGHT_PCT = (key: keyof typeof COUNTRY_RISK_V3_PILLAR_WEIGHTS) =>
  `${Math.round(COUNTRY_RISK_V3_PILLAR_WEIGHTS[key] * 100)}%`;
export const COUNTRY_WEIGHT_SUMMARY = `For a full rating, controls count for ${COUNTRY_WEIGHT_PCT("effectiveness")}, technical compliance for ${COUNTRY_WEIGHT_PCT("safeguards")}, governance for ${COUNTRY_WEIGHT_PCT("governance")} and political stability for ${COUNTRY_WEIGHT_PCT("stability")}.`;

/** Largest remainders make the whole-number labels sum to 100 without changing any score. */
export function contributionShares(points: number[]): number[] {
  const total = points.reduce((sum, point) => sum + point, 0);
  if (!total) return points.map(() => 0);
  const raw = points.map(point => 100 * point / total);
  const shares = raw.map(Math.floor);
  const remaining = 100 - shares.reduce((sum, share) => sum + share, 0);
  raw.map((value, index) => ({ index, remainder: value - shares[index] }))
    .sort((a, b) => b.remainder - a.remainder)
    .slice(0, remaining).forEach(({ index }) => { shares[index] += 1; });
  return shares;
}

export function countryRiskV3BandLabel(band: NonNullable<CountryRiskV3Result["band"]>): string {
  return bandLabel(band);
}

/**
 * `COUNTRY_RISK_V3_PILLAR_LABELS` — the reader-facing pillar names — lives in
 * countryRiskV3.ts (re-exported above) because the raw arithmetic string
 * built there needs the same labels; importing this module from there would
 * be circular since this module already imports types from countryRiskV3.ts.
 */

/**
 * What each pillar means, for a reader who does not know the methodology.
 *
 * The labels alone ("Technical compliance") name a category without
 * saying what was measured or by whom. These sit under the labels on the report
 * so the section can explain the score without printing the arithmetic.
 */
export const COUNTRY_RISK_V3_PILLAR_PLAIN: Record<keyof typeof COUNTRY_RISK_V3_PILLAR_LABELS, string> = {
  effectiveness: "How well AML/CFT controls work in practice, as assessed by FATF across its eleven Immediate Outcomes.",
  safeguards: "Whether the laws, powers and supervisory framework meet FATF Recommendations 1-40.",
  governance: "Public institutions, rule of law and transparency, using World Bank indicators.",
  stability: "The World Bank measure of political stability and absence of violence. A lower measure means higher risk.",
  icrg: "FATF public listing used because eligible assessment grades are unavailable for this calculation.",
};

export function countryRiskV3StatusLabel(status: CountryRiskV3Result["status"]): string {
  if (status === "complete") return "Full information available";
  if (status === "provisional") return "Some information unavailable";
  return "Not enough information to score";
}

export function countryRiskV3ResultKindLabel(kind: CountryRiskV3Result["resultKind"]): string {
  if (kind === "complete") return "Composite score"
  if (kind === "indicative-governance-proxy") return "Indicative governance proxy";
  return "Provisional composite score";
}

/** Governance and stability borrowed from the parent and its territories. */
export const isEstimatedRating = (result: Pick<CountryRiskV3Result, "pillars">) =>
  result.pillars.governance.coverageStatus === "estimated";

export function countryRiskV3PillarLabel(
  result: Pick<CountryRiskV3Result, "pillars">,
  key: keyof typeof COUNTRY_RISK_V3_PILLAR_LABELS,
): string {
  const label = COUNTRY_RISK_V3_PILLAR_LABELS[key];
  return result.pillars[key]?.coverageStatus === "estimated" ? `${label} (estimated)` : label;
}

export function countryRiskV3ResultKindExplanation(kind: CountryRiskV3Result["resultKind"], estimated = false): string {
  if (estimated) return "All four parts are weighted as usual, but governance and political stability are estimated. The result is less certain than a full rating.";
  if (kind === "complete") return "All four risk factors are available and weighted using the published formula.";
  if (kind === "indicative-governance-proxy") return "Only World Bank governance evidence is available. This remains visible for discovery but is excluded from exact global ranking.";
  return "Some underlying evidence is unavailable; the available pillars are reweighted transparently and the result should not be treated as equally certain as a composite score.";
}

/** What the score is, and what it is not. */
export const COUNTRY_SCORE_MEASURES =
  "Measures how strong a country's financial-crime controls and institutions are, not how much crime passes through it.";
/** The same point where crime and conflict are also named. */
export const COUNTRY_SCORE_AND_EXPOSURE =
  "The score measures controls and institutions. Crime exposure and conflict are shown separately on each country page and never change the score.";

/**
 * A limiting reason in the words a reader sees. The engine's own sentence stays
 * as it is, because the API and the published history store it.
 */
export function readerLimitingReason(reason: string): string {
  return reason === "Provisional: we retain the previous calculation because a full assessment or governance evidence is missing."
    ? "A full FATF assessment or governance figures are missing, so this rating uses only the parts we can score."
    : reason;
}

export function countryRiskV3StatusExplanation(status: CountryRiskV3Result["status"], estimated = false): string {
  if (estimated) return "This rating is provisional. Governance and political stability are estimated because the World Bank publishes no figures here.";
  if (status === "complete") return "All four risk factors are available.";
  if (status === "provisional") return "This rating is provisional. Some evidence is missing, so it uses only the parts we can score. A gap is never treated as low risk.";
  return "No scored evidence is available, so no headline score is published.";
}

export function countryRiskV3ConfidenceLabel(confidence: CountryRiskV3Result["confidence"], status?: CountryRiskV3Result["status"]): string {
  if (confidence === "high") return "Strong supporting evidence";
  if (confidence === "medium") return "Some evidence is older";
  // Every part is present, so what limits it is age or an open review, not a gap.
  if (status === "complete") return "All parts are scored, but some evidence is old or under review";
  return "Limited supporting evidence";
}

export function countryRiskV3OverlayLabel(treatment: CountryRiskV3Result["overlays"]["sanctions"]["treatment"]): string {
  switch (treatment) {
    case "enhanced-review": return "Enhanced legal review";
    case "screening-and-transaction-review": return "Screen transactions and counterparties";
    case "no-direct-programme-identified": return "No country sanctions";
    default: return "Evidence incomplete";
  }
}

export interface CountryRiskV3PublicExplanation {
  statusLabel: string;
  statusExplanation: string;
  resultKindLabel: string;
  resultKindExplanation: string;
  confidenceLabel: string;
  nearThreshold: boolean;
  sensitivityLabel: string | null;
  pillars: Array<{
    key: keyof typeof COUNTRY_RISK_V3_PILLAR_LABELS;
    label: string;
    score: number | null;
    appliedWeight: number;
    contribution: number | null;
    explanation: string;
  }>;
  overlayLabels: { sanctions: string; fatf: string };
  beneficialOwnershipNote: string;
  missingInformation: string[];
  calculation: CountryRiskV3Calculation | null;
  /** Why a minimum set the score, or null when it did not. */
  minimumNote: string | null;
}

/**
 * The calculation as rows, not as a sentence.
 *
 * `result.arithmetic` is the machine-facing string served over the API. It is
 * built from the pillar KEYS, so the page rendered "icrg 9.5 × 65% +
 * governance 6.7 × 35% = 8.5" — an internal identifier, truncated by the rail,
 * with the overlay caveat jammed on after a semicolon even though the panel
 * states that caveat directly above. Rows carry the same numbers under the
 * labels the reader has already seen on the bars.
 */
export interface CountryRiskV3Calculation {
  rows: Array<{ key: string; label: string; score: number; weightPct: number; contribution: number }>;
  /** What the rows add up to. */
  total: number;
  /** Present only when a minimum raised the published score above that total. */
  minimum: { value: number; reason: string } | null;
}

export function buildCountryRiskV3PublicExplanation(result: CountryRiskV3Result): CountryRiskV3PublicExplanation {
  // ICRG is deliberately conditional: assessed jurisdictions must not see a
  // phantom substitute, while no-MER jurisdictions must see the 65% input
  // that actually drives their headline result.
  const keys = countryRiskV3PublishedPillarKeys(result);
  return {
    statusLabel: countryRiskV3StatusLabel(result.status),
    statusExplanation: countryRiskV3StatusExplanation(result.status, isEstimatedRating(result)),
    resultKindLabel: countryRiskV3ResultKindLabel(result.resultKind),
    resultKindExplanation: countryRiskV3ResultKindExplanation(result.resultKind, isEstimatedRating(result)),
    confidenceLabel: countryRiskV3ConfidenceLabel(result.confidence, result.status),
    nearThreshold: result.sensitivity.nearThreshold,
    sensitivityLabel: result.sensitivity.scoreRange
      ? `Weight sensitivity ${result.sensitivity.scoreRange.low.toFixed(1)}–${result.sensitivity.scoreRange.high.toFixed(1)}/10`
      : null,
    pillars: keys.map((key) => ({
      key,
      label: countryRiskV3PillarLabel(result, key),
      score: result.pillars[key].score,
      appliedWeight: result.pillars[key].appliedWeight,
      contribution: result.pillars[key].contribution,
      explanation: result.pillars[key].explanation,
    })),
    overlayLabels: {
      sanctions: countryRiskV3OverlayLabel(result.overlays.sanctions.treatment),
      fatf: result.overlays.fatf.treatment.replaceAll("-", " "),
    },
    beneficialOwnershipNote: result.beneficialOwnership.note,
    // Pages add their own full stop when they join these.
    missingInformation: result.limitingReasons.map((reason) => readerLimitingReason(reason).replace(/\.$/, "")),
    calculation: buildCountryRiskV3Calculation(result, keys),
    minimumNote: minimumScoreSentence(result),
  };
}

function buildCountryRiskV3Calculation(
  result: CountryRiskV3Result,
  keys: Array<keyof typeof COUNTRY_RISK_V3_PILLAR_LABELS>,
): CountryRiskV3Calculation | null {
  if (result.score === null) return null;
  const rows = keys
    .map((key) => ({ key, pillar: result.pillars[key] }))
    .filter(({ pillar }) => pillar.score !== null && pillar.contribution !== null)
    .map(({ key, pillar }) => ({
      key,
      label: countryRiskV3PillarLabel(result, key),
      score: pillar.score as number,
      weightPct: Math.round(pillar.appliedWeight * 1000) / 10,
      contribution: pillar.contribution as number,
    }));
  if (rows.length === 0) return null;
  return {
    rows,
    total: result.underlyingScore ?? result.score,
    minimum: result.minimumScore?.applied ? { value: result.minimumScore.value, reason: result.minimumScore.reason } : null,
  };
}

/** Pillars that are part of the public v3 explanation contract. The ICRG
 * substitute is a conditional input: assessed countries must not expose a
 * null/zero-weight phantom pillar in exports or crawlable HTML. */
export function countryRiskV3PublishedPillarKeys(
  result: CountryRiskV3Result,
): Array<keyof typeof COUNTRY_RISK_V3_PILLAR_LABELS> {
  return (Object.keys(COUNTRY_RISK_V3_PILLAR_LABELS) as Array<keyof typeof COUNTRY_RISK_V3_PILLAR_LABELS>)
    .filter((key) => key === "stability" ? result.pillars.stability?.score != null : key !== "icrg" || result.pillars.icrg.score !== null);
}
