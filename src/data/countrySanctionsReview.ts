import type { CountryRiskSanctionsOverlay } from "./countryRiskV3.js";
import type { ApprovedSanctionsProgram } from "./sanctionsApprovedData.js";
import { decisionFor, type EuRenewal } from "./euSanctionsRenewal.js";

type ReviewRoute = "verify-coverage" | "verify-instrument-dates" | "verify-measures" | "comprehensive-review" |
  "multi-authority-sector-review" | "sector-review" | "targeted-programme-review" | "no-direct-programme-identified";

export interface CountrySanctionsReview {
  route: ReviewRoute;
  broadAuthorities: Array<"EU" | "OFAC" | "UK"> | null;
  targetedProgramme: boolean | null;
  renewal?: EuRenewal;
}

type Programme = Pick<ApprovedSanctionsProgram, "imposer" | "tier" | "relationship" | "legalStatus" | "legalEffectiveFrom" | "legalEffectiveTo">;
type Coverage = Pick<CountryRiskSanctionsOverlay, "coverageComplete" | "sourceState"> & {
  programs: readonly Programme[];
};

// A prompt for a human reviewer, never a score adjustment or a customer finding.
export function reviewRoute({ coverageComplete, sourceState, programs }: Coverage, asOf: Date, iso2?: string): CountrySanctionsReview {
  if (!coverageComplete || sourceState !== "current" || programs.some(p => p.legalStatus === "unknown")) {
    return { route: "verify-coverage", broadAuthorities: null, targetedProgramme: null };
  }
  const direct = programs.filter(p => p.legalStatus === "active" && p.relationship === "direct-country-exposure");
  // A date conflict is a reconciliation task, not evidence that a programme has ended.
  const day = asOf.toISOString().slice(0, 10);
  const conflicts = direct.filter(p => (p.legalEffectiveFrom && p.legalEffectiveFrom > day) || (p.legalEffectiveTo && p.legalEffectiveTo < day));
  if (conflicts.length) {
    const programme = conflicts[0];
    const renewal = iso2 && conflicts.length === 1 && decisionFor(iso2, programme);
    if (renewal && day >= renewal.checkedOn && day >= renewal.effectiveFrom && day <= renewal.appliesUntil &&
        (!programme.legalEffectiveFrom || programme.legalEffectiveFrom <= day)) {
      return { route: "verify-measures", renewal, broadAuthorities: null, targetedProgramme: null };
    }
    return { route: "verify-instrument-dates", broadAuthorities: null, targetedProgramme: null };
  }
  const broad = direct.filter(p => p.tier === "sectoral" || p.tier === "comprehensive");
  const broadAuthorities = [...new Set(broad.map(p => p.imposer).filter(a => a !== "UN"))].sort();
  const targetedProgramme = direct.some(p => p.tier === "targeted");
  const route = broad.some(p => p.tier === "comprehensive") ? "comprehensive-review"
    : broadAuthorities.length >= 2 ? "multi-authority-sector-review"
    : broad.length ? "sector-review"
    : targetedProgramme ? "targeted-programme-review"
    : "no-direct-programme-identified";
  return { route, broadAuthorities, targetedProgramme };
}
