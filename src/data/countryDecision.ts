/**
 * Deterministic compliance decision-support for a country report.
 *
 * Turns the country's sourced risk profile (composite band, WGI domains, FATF
 * listing, sanctions tier, enforcement coverage, CPI) into an operational verdict,
 * a recommended treatment, risk drivers, mitigating factors, a business-impact
 * table, EDD triggers and recommended controls — the SAME structure for every
 * country. Templated from data, so it is prerender-safe and never hallucinated.
 * Generic guidance, NOT legal advice.
 */
import { bandLabel, type RiskBand, type ScoreBreakdown } from "./countryRiskScore.js";
import type { CountryRiskPublicationStatus } from "./countryRiskV2.js";
import {
  type CountrySanctions,
  type SanctionsTier,
} from "./sanctionsStatus.js";
import { buildSanctionsStatement, sanctionsCheckedDate, sanctionsCheckedLabel } from "./countrySanctionsStatement.js";
import { getCurrentGovernanceDimensions, getGovernanceVintage, usesV4Governance } from "./governanceV4.js";
import { boRegisterLabel, boRegisterSignal, getBoRegister } from "./boRegisters.js";
import { getBoRegisterReview } from "./boRegisterReview.js";
import { CPI_YEAR, type CpiEntry } from "./cpiData.js";
import type { FatfStatus } from "./fatfStatus.js";
import { isEuHighRiskListed } from "./euHighRiskList.js";
import { isEuTaxListed } from "./euTaxList.js";
import { COUNTRY_TREATMENT_POLICY_VERSION, countryTreatmentPolicy, type CountryTreatmentPolicy } from "./countryTreatmentPolicy.js";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
function fmt(iso: string): string {
  const [y, m, d] = iso.split("-");
  const mon = m ? MONTHS[Number(m) - 1] : undefined;
  if (d && mon) return `${Number(d)} ${mon} ${y}`;
  if (mon) return `${mon} ${y}`;
  return y;
}

/**
 * How far a firm has to go on a given activity.
 *
 * "Restricted" is not a severity step above "Enhanced" — it is a different
 * statement. It means a legal instrument reaches the activity directly, so the
 * question is permission rather than diligence, and it is only ever set from a
 * sanctions programme we hold, never from a modelled score.
 */
export type ImpactLevel = "Restricted" | "Enhanced" | "Elevated" | "Standard" | "Review";

export interface BusinessImpactRow {
  activity: string;
  level: ImpactLevel;
  implication: string;
  /** The specific evidence that put this activity at this level. */
  driver: string;
}

export type EnhancedScope = "every" | "triggers" | "standard";

/** One row of "what firms should consider": the factor, why it matters, what to do. */
export interface ConsiderationRow {
  key: string;
  factor: string;
  why: string;
  mitigants: string[];
}
export interface WhatChangedItem {
  label: string;
  value: string;
  asOf: string;
}
export interface CountryDecision {
  verdictHeadline: string;
  verdictParagraph: string;
  treatment: string;
  treatmentPolicyVersion: typeof COUNTRY_TREATMENT_POLICY_VERSION;
  /** Why the existing checks remain in place despite a change in the rating. */
  treatmentNote: string | null;
  /** Short label for the treatment card. Same rules as `treatment`. */
  treatmentHeadline: string;
  /** Whether enhanced checks apply to every relationship, only where a trigger is present, or not by default. */
  enhancedScope: EnhancedScope;
  /** A pending programme can widen checks without taking away the trigger review. */
  retainTriggerReview: boolean;
  /** The same, for a firm that the EU high-risk list does not bind. */
  enhancedScopeOutsideEu: EnhancedScope;
  /**
   * 4-5 deterministic, profile-derived checklist items for the recommended
   * treatment card. Same country always yields the same list; different risk
   * profiles yield visibly different lists.
   */
  treatmentChecklist: string[];
  /** Numeric v3 pillars, ordered by their actual contribution to the score. */
  scoreDrivers: string[];
  /** FATF and sanctions treatment signals; explicitly excluded from the score. */
  treatmentOverlays: string[];
  /** @deprecated Historical alias. Contains score drivers only, never overlays. */
  riskDrivers: string[];
  mitigatingFactors: string[];
  /** The report's "what firms should consider" table. */
  considerations: ConsiderationRow[];
  businessImpact: BusinessImpactRow[];
  eddTriggers: string[];
  recommendedControls: string[];
  whatChanged: WhatChangedItem[];
  disclaimer: string;
}

export interface DecisionInput {
  name: string;
  iso2: string;
  riskResult: {
    score: number | null;
    band: RiskBand | null;
    status: CountryRiskPublicationStatus;
    /** Month of the older full assessment if the sensitivity test crosses a band. */
    sensitiveAssessment?: string;
    /** Pillar total before any minimum; contributions add up to this, not to a raised score. */
    underlyingScore?: number | null;
    /** "Raised from 4.6 to our 7.0 minimum because …", or null. */
    minimumNote?: string | null;
  };
  /** False when no current v3 evidence is available at all. */
  scoreAvailable: boolean;
  /**
   * True when the country has no eligible assessment grades and FATF's public
   * determination is standing in for the assessment ratings. In that case the
   * listing IS a score input, so it must not also be described as an overlay
   * that never affects the score.
   */
  fatfDeterminationScored?: boolean;
  breakdown: ScoreBreakdown;
  /** Current methodology pillars used for narrative drivers; v2 breakdown is historical compatibility only. */
  currentPillars?: Array<{
    key: "effectiveness" | "safeguards" | "governance" | "stability";
    label: string;
    risk: number | null;
    appliedWeight: number;
    contribution: number | null;
  }>;
  /** Current WGI governance dimensions, used only to explain the governance pillar. */
  currentGovernanceDomains?: Array<{ key: string; label: string; risk: number | null }>;
  sanctions?: CountrySanctions;
  sanctionsTier?: SanctionsTier;
  sanctionsCoverageComplete: boolean;
  /** Checks only. A programme awaiting verification is not a current legal finding. */
  pendingProgrammeChecks?: "screen" | "enhanced" | "permission";
  enforcementAssessed: boolean;
  /** Codes of the regulators RegActions tracks here (names the enforcement checklist item). */
  regulatorCodes?: string[];
  cpi?: CpiEntry;
  fatf?: FatfStatus;
  lastPlenary: string;
}

type DecisionContext = DecisionInput & { policy: CountryTreatmentPolicy };

function withTreatmentPolicy(input: DecisionInput): DecisionContext {
  const { score, band } = input.riskResult;
  const scoreAvailable = input.scoreAvailable && score !== null && band !== null;
  const policy = countryTreatmentPolicy(input.iso2, scoreAvailable ? band : null);
  return { ...input, scoreAvailable, policy };
}

function treatmentNote({ policy, riskResult }: DecisionContext): string | null {
  if (!policy.note || !riskResult.sensitiveAssessment) return policy.note;
  return `${policy.note} The full assessment dates from ${fmt(riskResult.sensitiveAssessment)}. A one-point change in effectiveness risk could change the rating band.`;
}

/** key → a short qualifier phrase for the verdict headline/paragraph. */
const DOMAIN_QUALIFIER: Record<string, string> = {
  corruption: "elevated corruption risk",
  ruleOfLaw: "rule-of-law and institutional weakness",
  politicalStability: "political-instability risk",
  accountability: "governance and transparency concerns",
  effectiveness: "AML/CFT effectiveness gaps",
  safeguards: "technical compliance gaps",
  stability: "political instability",
  governance: "governance and institutional weakness",
};
const DOMAIN_NOUN: Record<string, string> = {
  corruption: "corruption",
  ruleOfLaw: "rule of law and institutions",
  politicalStability: "political stability",
  accountability: "voice and accountability",
  effectiveness: "AML/CFT effectiveness",
  safeguards: "technical compliance",
  stability: "political stability",
  governance: "governance and institutions",
};

function topDomains(
  breakdown: ScoreBreakdown,
  currentPillars?: DecisionInput["currentPillars"],
  currentGovernanceDomains?: DecisionInput["currentGovernanceDomains"],
) {
  return (currentGovernanceDomains?.length
    ? currentGovernanceDomains
    : currentPillars?.map(domain => ({
      key: domain.key,
      label: domain.label,
      risk: domain.risk,
    })) ?? breakdown.domains)
    .filter((d) => d.risk !== null)
    .sort((a, b) => (b.risk as number) - (a.risk as number));
}

function scoredPillars(input: DecisionInput) {
  return (input.currentPillars ?? [])
    .filter((pillar) => pillar.risk !== null && pillar.contribution !== null)
    .sort((a, b) => (b.contribution as number) - (a.contribution as number));
}

export function hasComprehensiveSanctions(sanctions?: CountrySanctions): boolean {
  return !!sanctions?.programs.some((p) => p.tier === "comprehensive");
}

/** An arms embargo, or a bar on settling certain old claims, restricts little ordinary business. */
const NARROW_MEASURE = /arms embargo on|satisfying of certain claims/i;

/**
 * Sectoral sanctions that reach ordinary business, as for Russia. The catalogue
 * also files arms embargoes (Hong Kong) and claims clauses (Serbia, Montenegro)
 * under the sectoral tier; those alone do not set the level of due diligence.
 */
function hasBroadSectoralSanctions(sanctions?: CountrySanctions): boolean {
  return !!sanctions?.programs.some(
    (programme) => programme.tier === "sectoral" && !NARROW_MEASURE.test(programme.program),
  );
}

/** Carry forward only the checks, not the statement that a measure is in force. */
export function pendingProgrammeChecks(sanctions?: CountrySanctions): DecisionInput["pendingProgrammeChecks"] {
  if (hasComprehensiveSanctions(sanctions)) return "permission";
  if (hasBroadSectoralSanctions(sanctions)) return "enhanced";
  return sanctions?.programs.length ? "screen" : undefined;
}

function requiresEnhancedProgrammeChecks(input: DecisionInput): boolean {
  return (input.sanctionsCoverageComplete && hasBroadSectoralSanctions(input.sanctions))
    || input.pendingProgrammeChecks === "enhanced" || input.pendingProgrammeChecks === "permission";
}

/**
 * The short label above the treatment sentence.
 *
 * A legal instrument outranks the policy minimum here exactly as it does
 * in `treatmentFor`, including when an embargo restricts every activity.
 */
export function treatmentHeadline(input: DecisionInput): string {
  return headlineFor(withTreatmentPolicy(input));
}

function headlineFor(input: DecisionContext): string {
  const comprehensive = input.sanctionsCoverageComplete && hasComprehensiveSanctions(input.sanctions);
  if (input.fatf?.requiredAction === "countermeasures" || comprehensive) return "Enhanced DD + Restrictions";
  if (input.fatf?.requiredAction === "enhanced-due-diligence") return "Enhanced Due Diligence";
  if (!input.scoreAvailable) return input.fatf ? "Enhanced Due Diligence" : "More Information Needed";
  const band = input.policy.controlBand;
  if (requiresEnhancedProgrammeChecks(input) || isEuHighRiskListed(input.iso2) || band === "very-high" || band === "high") return "Enhanced Due Diligence";
  if (band === "moderate" || input.fatf) return "Standard + Enhanced Checks";
  return "Standard Due Diligence";
}

/**
 * How far enhanced checks reach. The treatment sentence and the working checklists both follow this.
 *
 * A FATF grey listing alone does not mean "every". FATF does not call for enhanced checks on those
 * countries, and since 30 June 2026 UK law requires them by country only for the FATF call for action
 * list (Money Laundering Regulations 2017, reg 33(1)(b) and (3), as amended by SI 2026/621, reg 19).
 * The EU high-risk list does require them, but of EU firms.
 */
function enhancedScope(input: DecisionContext, euListed = isEuHighRiskListed(input.iso2)): EnhancedScope {
  const band = input.policy.controlBand;
  const needsScreening = (input.sanctionsCoverageComplete && Boolean(input.sanctionsTier)) || Boolean(input.pendingProgrammeChecks);
  if (
    input.fatf?.listing === "call-for-action" || !input.scoreAvailable || euListed || requiresEnhancedProgrammeChecks(input)
    || (input.sanctionsCoverageComplete && hasComprehensiveSanctions(input.sanctions))
    || band === "very-high" || (band === "high" && needsScreening)
  ) return "every";
  return band === "low" && !input.fatf ? "standard" : "triggers";
}

function treatmentFor(input: DecisionContext): string {
  const notes = [
    input.pendingProgrammeChecks && "Check the current sanctions position before proceeding. Keep screening all parties while the programme is under review.",
    input.pendingProgrammeChecks && input.policy.controlBand === "high" && "Document the reason for accepting the relationship.",
    isEuHighRiskListed(input.iso2) && "EU firms must apply enhanced checks to business relationships and transactions that involve it, because it is on the EU high-risk list.",
    input.fatf?.listing === "increased-monitoring" && "FATF does not call for enhanced checks because of a grey listing alone, but it should count in your risk assessment.",
  ].filter(Boolean);
  return [baseTreatment(input), ...notes].join(" ");
}

function baseTreatment(input: DecisionContext): string {
  const countermeasures = input.fatf?.requiredAction === "countermeasures";
  const enhancedDueDiligence = input.fatf?.requiredAction === "enhanced-due-diligence";
  const comprehensive = input.sanctionsCoverageComplete && hasComprehensiveSanctions(input.sanctions);
  const band = input.policy.controlBand;
  if (countermeasures || comprehensive)
    return "Enhanced due diligence, with restriction or prohibition of higher-risk activity.";
  if (enhancedDueDiligence)
    return "Enhanced due diligence proportionate to the risks; FATF does not call for countermeasures.";
  if (!input.scoreAvailable)
    return input.fatf
      ? "Enhanced due diligence while the missing country-risk evidence is resolved."
      : "Do not assign a low-risk treatment until an approved alternative country-risk assessment closes the evidence gap.";
  // These used to be bare restatements of the heading above them ("Standard
  // due diligence." under "Standard Due Diligence"), which spent a line saying
  // nothing. Each now says what the treatment covers and where it stops.
  const sanctionsTier = input.sanctionsCoverageComplete ? input.sanctionsTier : undefined;
  if (enhancedScope(input) === "every")
    return "Enhanced due diligence on every relationship, with senior approval and enhanced ongoing monitoring.";
  // Below the high band, a narrow measure (the arms embargo that covers Hong
  // Kong, for example) adds a sanctions check and leaves the level of due
  // diligence to the band. It used to force "every relationship" under a
  // "Standard" heading.
  const screening = sanctionsTier === "sectoral"
    ? " Check every transaction against the sanctions restrictions in force, and screen all parties."
    : sanctionsTier === "targeted"
      ? " Screen every customer, owner and counterparty, because targeted sanctions apply to named parties."
      : "";
  if (band === "high")
    return "Enhanced due diligence where defined risk triggers are present, and documented justification for accepting the relationship.";
  if (band === "moderate" || input.fatf)
    return `Standard due diligence for most relationships, with enhanced checks where defined risk triggers are present.${screening}`;
  return `Standard due diligence is appropriate for most relationships, with enhanced review where ownership, sector exposure or transaction patterns raise the risk.${screening}`;
}

function verdict(input: DecisionContext): { headline: string; paragraph: string } {
  if (!input.scoreAvailable || input.riskResult.score === null || input.riskResult.band === null) {
    const fatfPhrase = input.fatf
      ? `It remains subject to the FATF ${input.fatf.listing === "call-for-action" ? "call-for-action" : "increased-monitoring"} flag, which must be handled independently.`
      : "It is not currently FATF grey- or black-listed, but that absence does not establish low risk.";
    // The one-line verdict is the headline of the whole report. "Not enough
    // information for a country risk score" is true, but for Iran and North
    // Korea it buried the fact that both are subject to a FATF call for action
    // requiring countermeasures -- which the very next paragraph then stated.
    // Lead with the legal status where there is one; it is a fact, not a
    // modelled estimate, so it is safe to state exactly where a score is not.
    const legalHeadline =
      input.fatf?.listing === "call-for-action"
        ? input.fatf.requiredAction === "countermeasures"
          ? "FATF call for action requiring countermeasures; no score published"
          : "FATF call for action requiring enhanced due diligence; no score published"
        : input.sanctionsCoverageComplete && hasComprehensiveSanctions(input.sanctions)
          ? "Comprehensive sanctions programme; no score published"
          : input.fatf?.listing === "increased-monitoring"
            ? "FATF increased monitoring; no score published"
            : null;
    return {
      headline: legalHeadline ?? "Not enough information for a country risk score",
      paragraph: `${input.name} has information for fewer than two parts of the score, so RegActions does not publish a number or risk band. ${fatfPhrase} Missing information is not treated as zero or Lower risk.`,
    };
  }
  const drivers = scoredPillars(input);
  const top = drivers[0];
  const qualifier = top && (top.risk as number) >= 4
    ? DOMAIN_QUALIFIER[top.key] ?? `elevated ${top.label.toLowerCase()} risk`
    : "";
  const headline = `${bandLabel(input.riskResult.band)} country risk${qualifier ? `, with ${qualifier}` : ""}`;

  const bandLower = bandLabel(input.riskResult.band).toLowerCase();
  const driverPhrase = top
    // Not `label.toLowerCase()`: that renders "AML/CFT effectiveness" as
    // "aml/cft effectiveness". DOMAIN_NOUN carries the running-prose form with
    // its acronyms intact.
    ? `${DOMAIN_NOUN[top.key] ?? top.label.toLowerCase()}, contributing ${(top.contribution as number).toFixed(1)} of ${(input.riskResult.underlyingScore ?? input.riskResult.score).toFixed(1)} points`
    : "the available scored pillars";
  const fatfPhrase = input.fatf
    ? input.fatf.listing === "call-for-action"
      ? input.fatf.requiredAction === "countermeasures"
        ? "subject to a FATF call for action requiring countermeasures"
        : "subject to a FATF call for action requiring enhanced due diligence, not countermeasures"
      : "subject to FATF increased monitoring"
    : "not currently FATF grey- or black-listed";
  const sancClause = `${input.name} is ${statementFor(input).predicate}`;
  const scrutiny =
    input.policy.controlBand === "low"
      ? ""
      : " Firms should apply additional scrutiny where exposure involves state-linked entities, restricted sectors, sensitive technology, dual-use goods or politically exposed counterparties.";
  const statusClause = input.riskResult.status === "provisional"
    ? " Some information is unavailable, so the available parts are rebalanced and the country will not be labelled Lower risk while information is missing."
    : "";
  const paragraph = `${input.name}'s country risk score is ${input.riskResult.score.toFixed(1)}/10, placing it in the ${bandLower}-risk band.${input.riskResult.minimumNote ? ` ${input.riskResult.minimumNote}` : ""}${statusClause} The principal score driver is ${driverPhrase}. Separately, the treatment overlays show that ${input.name} is ${fatfPhrase}, and that ${sancClause}.${scrutiny}`;
  return { headline, paragraph };
}

function scoreDrivers(input: DecisionInput): string[] {
  if (!input.scoreAvailable) {
    return ["Headline score withheld; available evidence is not weighted until at least two pillars are available"];
  }
  const out = scoredPillars(input).map((pillar) =>
    `${pillar.label}: ${(pillar.risk as number).toFixed(1)}/10 × ${Math.round(pillar.appliedWeight * 100)}% = ${(pillar.contribution as number).toFixed(1)} points`,
  );
  return out.length ? out : ["No scored pillar contribution is available"];
}

function treatmentOverlays(input: DecisionInput): string[] {
  const out: string[] = [];
  if (input.fatf) {
    const action = input.fatf.listing === "increased-monitoring"
      ? "increased-monitoring status"
      : input.fatf.requiredAction === "countermeasures"
        ? "call for action requiring countermeasures"
        : "call for action requiring enhanced due diligence";
    out.push(
      input.fatfDeterminationScored
        ? `FATF ${action} — scored in place of mutual-evaluation ratings, which do not exist for this jurisdiction`
        : `FATF treatment overlay: ${action} (not a score input)`,
    );
  }
  if (isEuHighRiskListed(input.iso2)) out.push("On the EU high-risk country list, which sets a minimum score and requires EU firms to apply enhanced checks");
  if (isEuTaxListed(input.iso2)) out.push("On the EU tax blacklist (Annex I), which is context and not a score input");
  out.push(`Sanctions: ${statementFor(input).headline}`);
  return out;
}

function mitigatingFactors(input: DecisionContext): string[] {
  const out: string[] = [];
  if (!input.fatf) out.push("Not currently on the FATF grey or black list.");
  if (input.sanctionsCoverageComplete && !hasComprehensiveSanctions(input.sanctions))
    out.push("No comprehensive country-wide sanctions programme.");
  const strongest = [...topDomains(input.breakdown, input.currentPillars, input.currentGovernanceDomains)].reverse()[0];
  if (strongest && (strongest.risk as number) < 5)
    out.push(`Comparatively stronger ${DOMAIN_NOUN[strongest.key] ?? strongest.label.toLowerCase()} (${(strongest.risk as number).toFixed(1)}/10).`);
  out.push(
    !input.scoreAvailable
      ? "No low-risk conclusion is drawn until the evidence gap is resolved."
      : input.policy.controlBand === "low"
      ? "Overall governance and institutional quality are relatively strong."
      : "Risk is concentrated in specific counterparties, sectors and transactions rather than applying uniformly.",
  );
  return out;
}

/** The treatment minimum, used where nothing more specific bears on an activity. */
function baselineLevel(input: DecisionContext): ImpactLevel {
  if (!input.scoreAvailable) return "Review";
  const band = input.policy.controlBand;
  if (band === "very-high" || band === "high") return "Enhanced";
  if (band === "moderate") return "Elevated";
  return "Standard";
}

/**
 * Why an activity sits where it does when no instrument reaches it directly.
 *
 * Without this the row read "Enhanced — no sectoral or comprehensive trade
 * measures identified", which states a level and then gives a reason that
 * argues against it. Where the level comes from the band, the band is the
 * reason and the row has to say so.
 */
function bandClause(input: DecisionContext): string {
  if (!input.scoreAvailable || input.riskResult.band === null) {
    return "no country-risk score is published, so the activity stays under review";
  }
  if (input.policy.retained) return "the existing checks still apply despite the revised rating";
  return `the ${bandLabel(input.riskResult.band).toLowerCase()} country-risk band applies`;
}

/**
 * One step down, from Elevated only. A mitigant such as an open register can relax
 * an activity, but not below the enhanced checks the country as a whole calls for.
 */
function softer(level: ImpactLevel): ImpactLevel {
  return level === "Elevated" ? "Standard" : level;
}

/** Who prohibits most dealings, e.g. "US". Regimes in the same programme list can be much narrower. */
function prohibitedBy(input: DecisionInput): string {
  return [...new Set((input.sanctions?.programs ?? []).filter((item) => item.tier === "comprehensive").map((item) => (item.imposer === "OFAC" ? "US" : item.imposer)))].join(" and ");
}

function governanceRiskFor(input: DecisionInput, key: string): number | null {
  const domain = input.currentGovernanceDomains?.find((item) => item.key === key);
  return domain?.risk ?? null;
}

function statementFor(input: DecisionInput) {
  return buildSanctionsStatement({
    name: input.name,
    iso2: input.iso2,
    sanctions: input.sanctions,
    coverageComplete: input.sanctionsCoverageComplete,
  });
}

/**
 * What the country's profile means for each line of business.
 *
 * Every row used to carry the same level, because the level was derived from
 * the band and nothing else — five identical "ENHANCED" badges down a column,
 * which is a column that cannot tell you anything. Each activity is now read
 * against the evidence that actually bears on it, and the row states which
 * evidence that was, so a level can be checked rather than taken on trust.
 *
 * A sanctions programme is the only thing that can produce "Restricted": that
 * is a legal fact about the activity, not an inference from a score. Where the
 * sanctions evidence is incomplete we say so rather than reading silence as
 * permission.
 */
function businessImpact(input: DecisionContext): BusinessImpactRow[] {
  const base = baselineLevel(input);
  const comprehensive = input.sanctionsCoverageComplete && hasComprehensiveSanctions(input.sanctions);
  const tier = input.sanctionsCoverageComplete ? input.sanctionsTier : undefined;
  // The statement says who imposes what. Listing every regime beside the strictest tier once told UK firms that Iran was under a comprehensive UK programme.
  const sanctionsLine = statementFor(input).headline;
  const broadSectoral = input.sanctionsCoverageComplete && hasBroadSectoralSanctions(input.sanctions);
  // Only an arms embargo or a claims clause, with or without named-party lists.
  const narrowSectoral = tier === "sectoral" && !broadSectoral;
  const namedParties = !!input.sanctions?.programs.some((programme) => programme.tier === "targeted");
  const narrowDriver = input.sanctions?.programs.some((programme) => /arms embargo/i.test(programme.program))
    ? "An arms embargo applies; other goods are not restricted by sector."
    : "The only country measure bars settling certain old claims; it does not restrict ordinary business.";
  const countermeasures = input.fatf?.requiredAction === "countermeasures";
  const fatfListed = Boolean(input.fatf);
  const corruption = governanceRiskFor(input, "corruption");
  const stability = governanceRiskFor(input, "politicalStability");
  const boRegister = getBoRegister(input.iso2);

  const sanctionsGap = !input.sanctionsCoverageComplete;
  const sanctionsGapDriver = statementFor(input).headline;

  // A public register is a genuine mitigant, so it can pull onboarding back a
  // step; no register at all pushes it up. Neither ever crosses "Restricted",
  // which only a legal instrument can set.
  const publicRegister = boRegister?.status === "live-public";
  const onboarding: BusinessImpactRow = comprehensive
    ? {
        activity: "Customer onboarding",
        level: "Restricted",
        implication: `${prohibitedBy(input)} sanctions prohibit most new relationships without a licence or exemption.`,
        driver: sanctionsLine,
      }
    : {
        activity: "Customer onboarding",
        level: !boRegister
          ? "Enhanced"
          : corruption !== null && corruption >= 6
            ? "Enhanced"
            : publicRegister
              ? softer(base)
              : base,
        implication: "Verify ultimate beneficial ownership and control from more than one source.",
        driver: !boRegister
          ? "No beneficial-ownership register is recorded, so ownership cannot be corroborated against an official register."
          : corruption !== null && corruption >= 6
            ? `Corruption and integrity risk ${corruption.toFixed(1)}/10, so the ${boRegisterLabel(boRegister.status).toLowerCase()} register needs independent corroboration.`
            : publicRegister
              ? `A public beneficial-ownership register${boRegister.since ? `, live since ${boRegister.since},` : ""} allows ownership to be checked directly${base === "Enhanced" ? `, but ${bandClause(input)}` : ""}.`
              : `Beneficial-ownership register: ${boRegisterSignal(input.iso2).toLowerCase()}.`,
      };

  const payments: BusinessImpactRow = comprehensive
    ? {
        activity: "Payments and transactions",
        level: "Restricted",
        implication: `${prohibitedBy(input)} sanctions prohibit payments unless a licence or exemption covers them.`,
        driver: sanctionsLine,
      }
    : {
        activity: "Payments and transactions",
        level: sanctionsGap ? "Review" : (tier && !(narrowSectoral && !namedParties)) || input.fatf?.listing === "call-for-action" ? "Enhanced" : fatfListed && base === "Standard" ? "Elevated" : base,
        implication: "Review transaction purpose, counterparties and the full payment routing.",
        driver: sanctionsGap
          ? sanctionsGapDriver
          : narrowSectoral
            ? namedParties
              ? `${sanctionsLine} Check every party in the payment chain.`
              : narrowDriver
          : tier
            ? `${sanctionsLine} Check every party in the payment chain.`
            : fatfListed
              ? `FATF ${input.fatf!.listing === "call-for-action" ? "call for action" : "increased monitoring"} applies to this jurisdiction.`
              : `No country sanctions apply, so ${bandClause(input)}.`,
      };

  const trade: BusinessImpactRow = comprehensive
    ? {
        activity: "Trade and export activity",
        level: "Restricted",
        implication: "Goods, services and end users need licence checks before any commitment.",
        driver: sanctionsLine,
      }
    : {
        activity: "Trade and export activity",
        level: sanctionsGap
          ? "Review"
          : broadSectoral || countermeasures
            ? "Enhanced"
            : tier
              ? "Elevated"
              : base,
        implication: "Screen goods, end users and potential dual-use exposure.",
        driver: sanctionsGap
          ? sanctionsGapDriver
          : narrowSectoral
            ? narrowDriver
          : tier === "sectoral"
            ? `${sanctionsLine} ${statementFor(input).armsEmbargoOnly ? "The embargo covers arms and related goods and services." : "Sectoral measures restrict defined goods and services."}`
            : countermeasures
              ? "FATF countermeasures apply, which reach trade finance and correspondent routing."
              : tier
                ? `${sanctionsLine} These name people and companies, not sectors.`
                : `No sectoral or comprehensive trade measures are identified, so ${bandClause(input)}.`,
      };

  const corporate: BusinessImpactRow = {
    activity: "Corporate clients",
    level: comprehensive
      ? "Restricted"
      : corruption === null
        ? "Review"
        : corruption >= 6.5
          ? "Enhanced"
          : corruption <= 3
            ? softer(base)
            : base,
    implication: "Assess state ownership, government links and political exposure.",
    driver: comprehensive
      ? `State-linked companies are within the scope of the ${prohibitedBy(input)} programme.`
      : corruption === null
        ? "Governance evidence is unavailable for this jurisdiction, so state linkage cannot be discounted."
        : corruption >= 6.5
          ? `Corruption and integrity risk ${corruption.toFixed(1)}/10 raises the chance of undisclosed state or political interest.`
          : corruption <= 3
            ? `Corruption and integrity risk ${corruption.toFixed(1)}/10; declared ownership and control are more likely to be complete${base === "Enhanced" ? `, but ${bandClause(input)}` : ""}.`
            : `Corruption and integrity risk ${corruption.toFixed(1)}/10, and ${bandClause(input)}.`,
  };

  const monitoring: BusinessImpactRow = {
    activity: "Ongoing monitoring",
    level: countermeasures || comprehensive || broadSectoral || fatfListed ? "Enhanced" : base,
    implication: "Alert on ownership changes, new designations and status changes.",
    driver: countermeasures
      ? "FATF countermeasures are in force and are reviewed at each plenary."
      : fatfListed
        ? `FATF status was last reviewed ${fmt(input.lastPlenary)} and can change at any plenary.`
        : broadSectoral
          ? `${sanctionsLine} The measures are amended often.`
        : stability !== null && stability >= 6
          ? `Political stability risk ${stability.toFixed(1)}/10 makes the picture liable to change.`
          : `No listing or instability signal applies, so ${bandClause(input)}; status changes still follow designations and FATF plenary outcomes.`,
  };

  return [onboarding, payments, trade, corporate, monitoring];
}

/**
 * The four factors a firm has to form a view on, with the evidence for each.
 *
 * The report previously split this across a "score drivers" list, a
 * "mitigating factors" list and a treatment-overlay list, none of which
 * referred to one another — so the reader had to assemble the connection
 * between a weakness and what to do about it themselves. The same four factors
 * appear for every country; only the evidence and the response change, which is
 * what makes two countries comparable.
 */
function considerations(input: DecisionInput): ConsiderationRow[] {
  const comprehensive = input.sanctionsCoverageComplete && hasComprehensiveSanctions(input.sanctions);
  const tier = input.sanctionsCoverageComplete ? input.sanctionsTier : undefined;
  const boRegister = getBoRegister(input.iso2);
  const effectiveness = input.currentPillars?.find((pillar) => pillar.key === "effectiveness");
  const safeguards = input.currentPillars?.find((pillar) => pillar.key === "safeguards");
  const worstGovernance = topDomains(input.breakdown, input.currentPillars, input.currentGovernanceDomains)[0];

  const sanctionsWhy = !input.sanctionsCoverageComplete
    ? statementFor(input).headline
    : comprehensive
      ? `${statementFor(input).headline} The ${prohibitedBy(input)} programme reaches most dealings, not only named parties.`
      : tier && !statementFor(input).oldClaimsOnly
        ? `${statementFor(input).headline} Exposure depends on the parties and sectors involved.`
        : statementFor(input).headline;

  const fatfWhy = input.fatf
    ? input.fatf.listing === "call-for-action"
      ? `FATF applies a call for action requiring ${input.fatf.requiredAction === "countermeasures" ? "countermeasures" : "enhanced due diligence"}, last reviewed ${fmt(input.lastPlenary)}.`
      : `FATF applies increased monitoring, last reviewed ${fmt(input.lastPlenary)}.`
    : effectiveness?.risk != null
      ? `Not FATF grey- or black-listed. Mutual-evaluation effectiveness sits at ${effectiveness.risk.toFixed(1)}/10 risk${safeguards?.risk != null ? ` and technical compliance at ${safeguards.risk.toFixed(1)}/10` : ""}.`
      : "Not FATF grey- or black-listed, and no current mutual-evaluation ratings are available for this jurisdiction.";

  const governanceWhy = worstGovernance && worstGovernance.risk !== null
    ? (worstGovernance.risk as number) >= 5
      ? `${worstGovernance.label} is the weakest measure at ${(worstGovernance.risk as number).toFixed(1)}/10 risk, which raises the chance of undisclosed control and unreliable public records.`
      : `${worstGovernance.label} is the weakest measure at ${(worstGovernance.risk as number).toFixed(1)}/10 risk, which is comparatively strong; public records are more likely to be reliable.`
    : "World Bank governance evidence is unavailable for this jurisdiction, so institutional quality cannot be assessed.";

  const boReview = getBoRegisterReview(input.iso2);
  const boReviewNote = boReview?.note;
  const boWhy = boRegister
    ? `A beneficial-ownership register exists and is ${boRegisterLabel(boRegister.status).toLowerCase()}${boRegister.since ? `, live since ${boRegister.since}` : ""}.${boReviewNote ? ` ${boReviewNote}` : ""}`
    : "No beneficial-ownership register is recorded for this jurisdiction, so ownership cannot be checked against an official source.";

  return [
    {
      key: "sanctions",
      factor: "Sanctions and regulatory exposure",
      why: sanctionsWhy,
      mitigants: !input.sanctionsCoverageComplete
        ? ["Treat the gap as unresolved and screen against all applicable lists.", "Obtain legal advice before committing to exposure."]
        : comprehensive
          ? ["Screen every party and check for an applicable licence or exemption.", "Take legal advice before any commitment."]
          : ["Screen customers, counterparties and transactions against current lists.", "Re-screen when designations change."],
    },
    {
      key: "fatf",
      factor: "AML/CFT effectiveness",
      why: isEuHighRiskListed(input.iso2) ? `${fatfWhy} It is also on the EU high-risk country list.` : fatfWhy,
      mitigants: input.fatf
        ? [input.fatf.listing === "call-for-action" ? "Apply enhanced due diligence proportionate to the listing." : "Weigh the listing in your risk assessment.", "Monitor plenary outcomes for status changes."]
        : ["Maintain risk-based AML/CFT controls and independent testing.", "Apply enhanced review where transaction patterns warrant it."],
    },
    {
      key: "governance",
      factor: "Governance and institutions",
      why: governanceWhy,
      mitigants: worstGovernance && (worstGovernance.risk as number) >= 5
        ? ["Corroborate ownership and source of wealth independently of local records.", "Verify politically exposed connections before onboarding."]
        : ["Use official registries as the primary corroboration.", "Apply standard politically-exposed-person screening."],
    },
    {
      key: "beneficial-ownership",
      factor: "Beneficial ownership transparency",
      why: boWhy,
      mitigants: boRegister && boReview?.coversDomesticCompanies === false
        ? ["Verify ownership from at least two independent sources.", "Use the register only for a foreign company registered to do business here."]
        : boRegister
        ? ["Check the register and reconcile it against what the customer declares.", "Escalate any unexplained difference."]
        : ["Verify ownership from at least two independent sources.", "Escalate unresolved opacity to Compliance."],
    },
  ];
}

const EDD_TRIGGERS = [
  "FATF call for action country",
  "Unusually large or complex transactions",
  "Unusual pattern of transactions",
  "No clear economic or legal purpose",
  "False or stolen identity documents",
  "State ownership / control",
  "PEP involvement",
  "Sensitive / restricted sectors",
  "Opaque ownership",
  "Adverse media",
  "Dual-use goods & technology",
  "High-risk intermediary routing",
];

const RECOMMENDED_CONTROLS = [
  "Verify ultimate beneficial ownership using more than one reliable source.",
  "Identify state ownership, government influence and politically exposed persons.",
  "Screen entities, directors and beneficial owners against applicable sanctions lists.",
  "Apply enhanced review to technology, defence, telecommunications, financial services and dual-use activity.",
  "Document transaction purpose and source of funds where cross-border structures are complex.",
  "Escalate unresolved ownership opacity or adverse information to Compliance.",
];

/** Weakest governance domain → the diligence emphasis it calls for. */
const DOMAIN_DILIGENCE: Record<string, string> = {
  corruption:
    "Deepen UBO and PEP verification given elevated corruption risk",
  ruleOfLaw:
    "Corroborate ownership and contractual claims where rule-of-law is weak",
  politicalStability:
    "Monitor political-instability exposure for state-linked counterparties",
  accountability:
    "Apply adverse-media and governance-transparency checks",
};

/**
 * Derive a 4-5 item treatment checklist from the country's actual profile.
 * Deterministic (same country, same list) and profile-sensitive (comprehensive
 * sanctions, FATF listing, weakest WGI domain and enforcement coverage each add a
 * distinct item). Low-risk countries get proportionate standard-DD items instead.
 */
export function treatmentChecklist(input: DecisionInput): string[] {
  return checklistFor(withTreatmentPolicy(input));
}

function checklistFor(input: DecisionContext): string[] {
  const out: string[] = [];
  const comprehensive = input.sanctionsCoverageComplete && hasComprehensiveSanctions(input.sanctions);
  const countermeasures = input.fatf?.requiredAction === "countermeasures";
  const enhancedDueDiligence = input.fatf?.requiredAction === "enhanced-due-diligence";

  if (!input.scoreAvailable) {
    out.push("Obtain or document an approved alternative country-risk assessment");
    out.push("Do not classify the jurisdiction as low risk from missing evidence");
  }

  // 1. Sanctions posture.
  if (comprehensive) {
    out.push(
      "Confirm prohibition or licensing position before any dealing (comprehensive programme)",
    );
  } else if (input.pendingProgrammeChecks === "permission") {
    out.push("Check prohibitions, licences and exemptions before any dealing and screen every party");
  } else if (input.pendingProgrammeChecks || (input.sanctionsCoverageComplete && input.sanctionsTier)) {
    out.push(
      "Screen parties, owners and cargo against applicable OFAC, UK, EU and UN lists",
    );
  }

  // 2. FATF listing → remediation-progress monitoring.
  if (input.fatf) {
    out.push(
      countermeasures
        ? "Track FATF countermeasures and action-plan status each plenary"
        : enhancedDueDiligence
          ? "Apply proportionate FATF enhanced due diligence; do not treat it as a call for countermeasures"
          : "Monitor FATF increased-monitoring remediation progress each plenary",
    );
    if (enhancedDueDiligence) {
      out.push("Protect legitimate humanitarian, NPO and remittance flows from indiscriminate de-risking");
    }
  }

  // 3. Weakest governance domain → matching diligence emphasis.
  const weakest = topDomains(input.breakdown, input.currentPillars, input.currentGovernanceDomains)[0];
  if (weakest && (weakest.risk as number) >= 4) {
    const item = DOMAIN_DILIGENCE[weakest.key];
    if (item) out.push(item);
  }

  // 4. Enforcement coverage → monitor named-regulator actions.
  if (input.enforcementAssessed) {
    const codes = (input.regulatorCodes ?? []).slice(0, 3);
    out.push(
      codes.length > 0
        ? `Monitor ${codes.join(" / ")} enforcement actions for this jurisdiction`
        : "Monitor tracked regulator enforcement actions for this jurisdiction",
    );
  }

  // 5. Proportionate standard-DD items for lower-risk / thin profiles.
  const isLow = input.scoreAvailable && input.policy.controlBand === "low";
  const standardItems = isLow
    ? [
        "Apply proportionate standard due diligence to new counterparties",
        "Verify beneficial ownership from a reliable independent source",
        "Refresh screening at onboarding and on periodic review",
      ]
    : [
        "Verify beneficial ownership and control structure",
        "Document transaction purpose and source of funds",
        "Refresh screening on ownership or profile changes",
      ];
  for (const item of standardItems) {
    if (out.length >= 5) break;
    out.push(item);
  }

  // A sparse profile can otherwise produce only three generic controls. Keep
  // the card operationally useful without inventing a risk signal.
  if (out.length < 4) out.push("Document the rationale for the selected country-risk treatment");

  return out.slice(0, 5);
}

function whatChanged(input: DecisionInput): WhatChangedItem[] {
  const stmt = statementFor(input);
  const sancValue = stmt.short;
  const hasGovernance = Boolean(getCurrentGovernanceDimensions(input.iso2));
  return [
    {
      label: "FATF status",
      value: input.fatf
        ? input.fatf.listing === "increased-monitoring"
          ? "Increased monitoring"
          : input.fatf.requiredAction === "countermeasures"
            ? "Call for action: countermeasures"
            : "Call for action: enhanced due diligence"
        : "Not listed",
      asOf: fmt(input.lastPlenary),
    },
    { label: "Sanctions exposure", value: sancValue, asOf: sanctionsCheckedLabel(sanctionsCheckedDate()) },
    {
      label: "Governance (WGI)",
      value: !hasGovernance
        ? "No comparable governance data; this pillar is excluded"
        : usesV4Governance(input.iso2) ? "Governance scores included" : "Earlier data retained for this provisional rating",
      asOf: hasGovernance ? getGovernanceVintage(input.iso2) : "Unavailable",
    },
    { label: "Corruption (CPI)", value: input.cpi ? `${input.cpi.score}/100` : "Not available", asOf: CPI_YEAR },
    { label: "RegActions assessment", value: "Reviewed", asOf: fmt(input.lastPlenary) },
  ];
}

export function buildDecision(data: DecisionInput): CountryDecision {
  const input = withTreatmentPolicy(data);
  const v = verdict(input);
  const drivers = scoreDrivers(input);
  const scope = enhancedScope(input);
  const retainTriggerReview = Boolean(input.pendingProgrammeChecks) && scope === "every"
    && enhancedScope({ ...input, pendingProgrammeChecks: undefined }) === "triggers";
  return {
    verdictHeadline: v.headline,
    verdictParagraph: v.paragraph,
    treatment: treatmentFor(input),
    treatmentPolicyVersion: COUNTRY_TREATMENT_POLICY_VERSION,
    treatmentNote: treatmentNote(input),
    treatmentHeadline: headlineFor(input),
    enhancedScope: scope,
    retainTriggerReview,
    enhancedScopeOutsideEu: enhancedScope(input, false),
    treatmentChecklist: checklistFor(input),
    scoreDrivers: drivers,
    treatmentOverlays: treatmentOverlays(input),
    riskDrivers: drivers,
    mitigatingFactors: mitigatingFactors(input),
    considerations: considerations(input),
    businessImpact: businessImpact(input),
    eddTriggers: EDD_TRIGGERS,
    recommendedControls: RECOMMENDED_CONTROLS,
    whatChanged: whatChanged(input),
    disclaimer:
      "Generic guidance derived from the country risk profile, not legal advice. Apply your firm's own customer risk assessment and the sanctions regimes applicable to your jurisdiction.",
  };
}
