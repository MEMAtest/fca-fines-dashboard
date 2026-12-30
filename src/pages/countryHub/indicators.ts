import { usesV4Governance } from "../../data/governanceV4.js";
/**
 * What stands behind each part of the score, in groups a reader can compare.
 * FATF's own ratings are turned into the same 0 to 10 risk direction as the
 * score, so the groups average back to the published figure.
 */
import { getCurrentFatfAssessment as getFatfAssessment } from "../../data/fatfAssessmentV4.js";
import type { FatfAssessmentRecord } from "../../data/fatfAssessmentData.js";
import { EFFECTIVENESS_RISK, TECHNICAL_RISK } from "../../data/countryRiskV3.js";
import { buildCountryRiskGovernanceEvidenceRows } from "../../data/countryRiskGovernancePresentation.js";

export interface Rating { code: string; label: string; rating: string; risk: number | null }
export interface Indicator { label: string; note: string; risk: number | null; ratings: Rating[] }

const EFFECTIVENESS_WORDS = { HE: "High", SE: "Substantial", ME: "Moderate", LE: "Low" } as const;
const TECHNICAL_WORDS = { C: "Compliant", LC: "Largely compliant", PC: "Partially compliant", NC: "Not compliant" } as const;

const OUTCOMES = [
  "Risk, policy and coordination", "International cooperation", "Supervision", "Preventive measures",
  "Company and trust ownership", "Use of financial intelligence", "Money laundering investigations",
  "Confiscation of criminal assets", "Terrorist financing investigations", "Terrorist financing sanctions",
  "Proliferation financing sanctions",
];
/** FATF rearranged two outcomes in its 2022 method. */
const OUTCOMES_2022: Record<number, string> = {
  3: "Financial firms: supervision and controls",
  4: "Other businesses: supervision and controls",
  8: "Asset recovery",
};
const RECOMMENDATIONS = [
  "Assessing risk", "National coordination", "Money laundering offence", "Confiscation", "Terrorist financing offence",
  "Terrorism sanctions", "Proliferation sanctions", "Non-profit organisations", "Secrecy laws", "Customer due diligence",
  "Record keeping", "Politically exposed persons", "Correspondent banking", "Money transfer services", "New technologies",
  "Wire transfers", "Reliance on third parties", "Internal controls", "Higher-risk countries", "Suspicious transaction reports",
  "Tipping-off", "Other businesses: customer checks", "Other businesses: other measures", "Company ownership", "Trust ownership",
  "Supervision of financial firms", "Powers of supervisors", "Supervision of other businesses", "Financial intelligence unit",
  "Law enforcement responsibilities", "Law enforcement powers", "Cash couriers", "Statistics", "Guidance and feedback",
  "Penalties", "International instruments", "Mutual legal assistance", "Freezing and confiscation requests", "Extradition",
  "Other international cooperation",
];

const span = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, index) => from + index);
const OUTCOME_GROUPS: Array<[string, number[]]> = [
  ["Policy and cooperation", span(1, 2)],
  ["Supervision, prevention and ownership", span(3, 5)],
  ["Detecting and pursuing laundering", span(6, 8)],
  ["Terrorist and proliferation financing", span(9, 11)],
];
const RECOMMENDATION_GROUPS: Array<[string, number[]]> = [
  ["Policies and coordination", span(1, 2)],
  ["Money laundering and confiscation", span(3, 4)],
  ["Terrorist financing and sanctions", span(5, 8)],
  ["Preventive measures", span(9, 23)],
  ["Company and trust ownership", span(24, 25)],
  ["Supervision and enforcement powers", span(26, 35)],
  ["International cooperation", span(36, 40)],
];

function average(ratings: Rating[]): number | null {
  const values = ratings.flatMap((item) => (item.risk === null ? [] : [item.risk]));
  return values.length ? Math.round((values.reduce((sum, value) => sum + value, 0) / values.length) * 10) / 10 : null;
}

function outcome(record: FatfAssessmentRecord, index: number): Rating {
  const value = record.effectiveness[`IO${index}`];
  return {
    code: `IO${index}`,
    label: (record.methodology === "2022" ? OUTCOMES_2022[index] : undefined) ?? OUTCOMES[index - 1],
    rating: value ? EFFECTIVENESS_WORDS[value] : "Not rated",
    risk: value ? EFFECTIVENESS_RISK[value] : null,
  };
}

function recommendation(record: FatfAssessmentRecord, index: number): Rating {
  const value = record.technicalCompliance[`R${index}`];
  const excluded = record.technicalNotApplicable?.includes(`R${index}`);
  return {
    code: `R${index}`,
    label: RECOMMENDATIONS[index - 1],
    rating: value ? TECHNICAL_WORDS[value] : excluded ? "Not applicable" : "Not rated",
    risk: value ? TECHNICAL_RISK[value] : null,
  };
}

/** The evidence groups for one part of the score. Empty when we hold none. */
export function indicatorsFor(iso2: string, pillar: string): Indicator[] {
  if (pillar === "governance" || pillar === "stability") {
    return buildCountryRiskGovernanceEvidenceRows(iso2)
      .filter(row => pillar === "stability" ? row.key === "pv" : row.key !== "pv" || !usesV4Governance(iso2))
      .map((row) => ({
      label: row.label, note: `World Bank score: ${row.percentile.toFixed(1)} out of 100`, risk: row.risk, ratings: [],
    }));
  }
  const record = getFatfAssessment(iso2);
  if (!record || (pillar !== "effectiveness" && pillar !== "safeguards")) return [];
  const effectiveness = pillar === "effectiveness";
  return (effectiveness ? OUTCOME_GROUPS : RECOMMENDATION_GROUPS).flatMap(([label, numbers]) => {
    const ratings = numbers.map((index) => (effectiveness ? outcome(record, index) : recommendation(record, index)));
    const risk = average(ratings);
    if (risk === null && ratings.every((item) => item.rating === "Not rated")) return [];
    return [{ label, note: `${ratings.length} FATF ${effectiveness ? "outcomes" : "recommendations"}`, risk, ratings }];
  });
}
