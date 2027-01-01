/**
 * Governance for a dependent territory the World Bank publishes nothing about.
 *
 * Scoring such a territory on its FATF-style assessment alone let one grade
 * carry most of the number and rated it far better than its neighbours. We
 * borrow the weakest figures in its own family instead: the parent sovereign
 * and that sovereign's other territories with reviewed World Bank scores.
 */
import { COUNTRIES, getCountryByIso2 } from "./countries.js";
import { getCurrentFatfAssessment } from "./fatfAssessmentV4.js";
import type { WgiDimensions } from "./governanceData.js";
import { getCurrentGovernanceDimensions, governanceInputs, usesV4Governance } from "./governanceV4.js";
import { nameInSentence } from "./nameInSentence.js";

export interface GovernanceFamilyMember {
  iso2: string;
  name: string;
  governance: Partial<WgiDimensions>;
}

interface Figure { score: number; from: { iso2: string; name: string } }

export interface EstimatedGovernance {
  parent: { iso2: string; name: string };
  governance: Figure;
  stability: Figure;
}

function familyOf(parentIso2: string): GovernanceFamilyMember[] {
  return [
    ...COUNTRIES.filter((country) => country.iso2 === parentIso2),
    ...COUNTRIES.filter((country) => country.parent === parentIso2),
  ].filter((country) => usesV4Governance(country.iso2))
    .map(({ iso2, name }) => ({ iso2, name, governance: getCurrentGovernanceDimensions(iso2)! }));
}

/** Null unless the territory has a parent, no World Bank figures of its own and a usable family. */
export function estimateGovernance(
  iso2: string,
  own: Partial<WgiDimensions> | undefined = getCurrentGovernanceDimensions(iso2),
  family?: readonly GovernanceFamilyMember[],
): EstimatedGovernance | null {
  const parent = getCountryByIso2(getCountryByIso2(iso2)?.parent ?? "");
  if (!parent || (own && Object.values(own).some((value) => value !== undefined))) return null;
  let governance: Figure | null = null;
  let stability: Figure | null = null;
  for (const member of family ?? familyOf(parent.iso2)) {
    const values = governanceInputs(member.governance);
    if (values.score === null || values.stability === null) continue;
    const from = { iso2: member.iso2, name: member.name };
    // Higher means weaker, so the first of any tie is kept: the parent leads the family.
    if (!governance || values.score > governance.score) governance = { score: values.score, from };
    if (!stability || values.stability > stability.score) stability = { score: values.stability, from };
  }
  return governance && stability ? { parent: { iso2: parent.iso2, name: parent.name }, governance, stability } : null;
}

/** The estimate a published rating actually uses: only where there is an assessment to combine it with. */
export function ratingEstimate(iso2: string): EstimatedGovernance | null {
  return getCurrentFatfAssessment(iso2.toUpperCase()) ? estimateGovernance(iso2.toUpperCase()) : null;
}

export function estimatedExplanation(iso2: string, estimate: EstimatedGovernance, pillar: "governance" | "stability"): string {
  const country = getCountryByIso2(iso2);
  const figure = estimate[pillar];
  return `Estimated. The World Bank publishes no figures for ${nameInSentence(country?.name ?? iso2)}, so we use the weakest figure among ${nameInSentence(estimate.parent.name)} and its territories that have one (${figure.from.name}, ${figure.score.toFixed(1)}).`;
}
