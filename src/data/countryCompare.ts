/**
 * Country-vs-country comparison view model — the single shared builder behind
 * BOTH the React compare page (`CountryCompare.tsx`) and the prerendered HTML
 * (`renderCompareBody` in `scripts/prerender-seo.ts`). Same pattern as
 * `buildCountryView`: the data and copy (bands, verdict line, FATF/sanctions
 * posture, v3 pillars, WGI/CPI and framework signals) are computed here once so the
 * crawler-visible page and the user-facing page cannot drift.
 *
 * NO React/JSX imports here — consumed by the pure-TS prerender script too.
 *
 * Zero new data: everything is derived from the existing per-country modules via
 * `buildCountryView`, plus the licence-clean framework-signal modules already in
 * the tree (EU tax list, Egmont, FATF mutual-evaluation links, BO registers).
 */

import { titleYear } from "./scoreMovers.js";
import { firstToFit } from "../utils/searchListing.js";
import rankedComparePairs from "./rankedComparePairs.json" with { type: "json" };
import keptComparePairs from "./keptComparePairs.json" with { type: "json" };
import {
  COUNTRIES,
  countrySlug,
  getCountryBySlug,
  type Country,
} from "./countries.js";
import {
  buildCountryView,
  type CountryView,
} from "./countryView.js";
import { type RiskBand as ScoreBand } from "./countryRiskScore.js";
import { countryRiskV3BandLabel } from "./countryRiskV3Presentation.js";
import { CURRENT_COUNTRY_RISK_METHODOLOGY_VERSION } from "./countryRiskMethodology.js";
import { endDatePassedNote } from "./countryRiskMinimumScore.js";
import { isEuTaxListed } from "./euTaxList.js";
import { getEgmontCover, getEgmontMember } from "./egmontMembership.js";
import { governanceHeadlineFigures } from "./countryRiskGovernancePresentation.js";
import { isArmsEmbargoOnly, isOldClaimsOnly } from "./countrySanctionsStatement.js";
import { getFatfAssessmentLink } from "./fatfAssessmentLinks.js";
import { getBoRegister, boRegisterSignal } from "./boRegisters.js";
import { pageCountries, regionalPeers } from "./countryView.js";

// ---------------------------------------------------------------------------
// Slug + canonicalisation
// ---------------------------------------------------------------------------

/**
 * Canonical compare slug for a pair: the two country slugs joined "a-vs-b",
 * ordered ALPHABETICALLY by slug so "uk-vs-us" and "us-vs-uk" both canonicalise
 * to the same page (avoids duplicate content across 22k ordered pairs).
 */
export function comparePairSlug(a: Country, b: Country): string {
  const sa = countrySlug(a);
  const sb = countrySlug(b);
  return sa <= sb ? `${sa}-vs-${sb}` : `${sb}-vs-${sa}`;
}

/** The full canonical path for a compare pair. */
export function comparePath(a: Country, b: Country): string {
  return `/countries/compare/${comparePairSlug(a, b)}`;
}

export interface ParsedComparePair {
  a: Country;
  b: Country;
  /** The canonical (alphabetical) slug for this pair. */
  canonicalSlug: string;
  /** True if the requested slug was already in canonical order. */
  isCanonical: boolean;
}

/**
 * Parse a "a-vs-b" compare slug into its two countries. Returns undefined if the
 * slug is malformed, references an unknown country, or is a country-vs-itself.
 * The result always carries the canonical (alphabetical) slug so callers can
 * redirect b-vs-a → a-vs-b.
 */
export function parseComparePair(slug: string): ParsedComparePair | undefined {
  if (!slug) return undefined;
  const lower = slug.toLowerCase();
  const idx = lower.indexOf("-vs-");
  if (idx <= 0) return undefined;
  const firstSlug = lower.slice(0, idx);
  const secondSlug = lower.slice(idx + 4);
  if (!firstSlug || !secondSlug || firstSlug === secondSlug) return undefined;
  const first = getCountryBySlug(firstSlug);
  const second = getCountryBySlug(secondSlug);
  if (!first || !second) return undefined;
  if (first.iso2 === second.iso2) return undefined;
  const canonicalSlug = comparePairSlug(first, second);
  return {
    a: first,
    b: second,
    canonicalSlug,
    isCanonical: `${firstSlug}-vs-${secondSlug}` === canonicalSlug,
  };
}

// ---------------------------------------------------------------------------
// Comparison view model
// ---------------------------------------------------------------------------

/** A comparable metric shown as a row (one value per country). */
export interface CompareRow {
  label: string;
  a: string;
  b: string;
  /**
   * Which side reads as higher-risk on this row: "a", "b", "equal" (tie or
   * both benign) or "na" (not comparable). Drives the row emphasis, never the
   * headline verdict on its own.
   */
  higherRisk: "a" | "b" | "equal" | "na";
}

export interface CompareSide {
  country: Country;
  flag: string;
  slug: string;
  /** Current v3 composite score 0–10, or null when withheld (insufficient evidence). */
  score: number | null;
  band: ScoreBand | null;
  bandLabel: string;
  scoreWithheld: boolean;
  /** Active methodology metadata used to make comparisons auditable. */
  methodologyVersion: string;
  scoreStatus: string;
  confidence: string;
  fatfStatus: string;
  sanctionsSignal: string;
  cpi: string;
  view: CountryView;
}

export interface CompareView {
  a: CompareSide;
  b: CompareSide;
  /** Side-by-side comparison rows (score, FATF, sanctions, WGI, CPI, framework). */
  rows: CompareRow[];
  /** One deterministic verdict sentence ("X currently carries the higher..."). */
  verdict: string;
  /** Canonical path for this pair (alphabetical order). */
  canonicalPath: string;
  /** Title + meta description for the page/SEO. */
  title: string;
  metaDescription: string;
}

/** Risk order for bands (higher index = higher risk). Null (withheld) sorts lowest-known-last via a separate flag. */
const BAND_ORDER: Record<ScoreBand, number> = {
  low: 0,
  moderate: 1,
  high: 2,
  "very-high": 3,
};

// Prerendering emits several hundred compare documents. CountryView derives
// multiple sourced surfaces, so reuse the immutable per-process result while
// building a sitemap instead of recomputing it for every pair/candidate.
const comparisonViewCache = new Map<string, CountryView>();
function comparisonViewFor(country: Country): CountryView {
  const cached = comparisonViewCache.get(country.iso2);
  if (cached) return cached;
  const view = buildCountryView(country);
  comparisonViewCache.set(country.iso2, view);
  return view;
}

function buildSide(country: Country): CompareSide {
  const view = comparisonViewFor(country);
  const risk = activeRiskFor(view);
  const score = risk.score;
  const band = risk.band;
  return {
    country,
    flag: view.flag,
    slug: countrySlug(country),
    score,
    band,
    bandLabel: band ? countryRiskV3BandLabel(band) : "Insufficient data",
    scoreWithheld: score === null,
    methodologyVersion: risk.methodologyVersion,
    scoreStatus: risk.status,
    confidence: risk.confidence,
    fatfStatus: view.statusHeading,
    sanctionsSignal: sanctionsSignalFor(view),
    cpi: view.cpi
      ? `${view.cpi.score}/100 (rank #${view.cpi.rank})`
      : "No score",
    view,
  };
}

/**
 * Return the active country-risk result for comparison consumers.
 *
 * The comparison model always resolves the current methodology result. The
 * historical v2 result remains on CountryView for explicit audit/API routes,
 * but must not drive current comparison scores or copy.
 */
export interface ActiveComparableRisk {
  methodologyVersion: string;
  score: number | null;
  band: ScoreBand | null;
  status: string;
  confidence: string;
}

export function activeRiskFor(view: CountryView): ActiveComparableRisk {
  const transitional = view as CountryView & {
    riskActive?: Partial<ActiveComparableRisk>;
    riskV3?: Partial<ActiveComparableRisk>;
    riskCurrent?: Partial<ActiveComparableRisk>;
  };
  const candidate = transitional.riskActive ?? transitional.riskCurrent ?? transitional.riskV3 ?? view.riskV3;
  return {
    methodologyVersion: candidate.methodologyVersion ?? CURRENT_COUNTRY_RISK_METHODOLOGY_VERSION,
    score: candidate.score ?? null,
    band: candidate.band ?? null,
    status: candidate.status ?? "insufficient-data",
    confidence: candidate.confidence ?? "low",
  };
}

/** Sanctions signal string, honouring the site-wide pending-review caveat. */
export function sanctionsSignalFor(view: CountryView): string {
  if (!view.sanctionsCoverageComplete) {
    return "Classification review pending";
  }
  if (view.hasComprehensiveSanctions) return "Comprehensive country programme";
  if (isOldClaimsOnly(view.sanctions)) return "Old claims rule only";
  if (isArmsEmbargoOnly(view.sanctions)) return "Arms embargo";
  if (view.sanctionsTier) {
    const t = view.sanctionsTier;
    return `${t.charAt(0).toUpperCase()}${t.slice(1)} exposure`;
  }
  return "No listed programme identified";
}

/** WGI rule-of-law risk (0–10) for a side, or null. The same figure as the country's page and the map tooltip. */
function ruleOfLawRisk(view: CountryView): number | null {
  return governanceHeadlineFigures(view.country.iso2)?.ruleOfLaw ?? null;
}

/**
 * Compare two 0–10 risk values (higher = worse). Returns which side is higher.
 * `null` values are treated as not-comparable ("na") to stay honest about
 * withheld evidence rather than implying a low value.
 */
function compareRisk(a: number | null, b: number | null): CompareRow["higherRisk"] {
  if (a === null || b === null) return "na";
  if (Math.abs(a - b) < 0.05) return "equal";
  return a > b ? "a" : "b";
}

/** FATF listing → an ordinal severity for the row emphasis (not scored). */
function fatfSeverity(view: CountryView): number {
  if (!view.fatf) return 0;
  return view.fatf.listing === "call-for-action" ? 2 : 1;
}

/** Sanctions tier → an ordinal severity for the row emphasis (0 if none/pending). */
function sanctionsSeverity(view: CountryView): number {
  if (!view.sanctionsCoverageComplete) return 0;
  if (!view.sanctionsTier) return 0;
  return { comprehensive: 3, sectoral: 2, targeted: 1 }[view.sanctionsTier];
}

export function buildCompareView(a: Country, b: Country): CompareView {
  const sideA = buildSide(a);
  const sideB = buildSide(b);
  const va = sideA.view;
  const vb = sideB.view;

  const rows: CompareRow[] = [];

  // 1. Composite score / band.
  rows.push({
    label: "RegActions risk score",
    a: sideA.score === null ? "Withheld" : `${sideA.score.toFixed(1)}/10 (${sideA.bandLabel})`,
    b: sideB.score === null ? "Withheld" : `${sideB.score.toFixed(1)}/10 (${sideB.bandLabel})`,
    higherRisk: compareRisk(sideA.score, sideB.score),
  });

  // 2. FATF status.
  rows.push({
    label: "FATF status",
    a: sideA.fatfStatus,
    b: sideB.fatfStatus,
    higherRisk:
      fatfSeverity(va) === fatfSeverity(vb)
        ? "equal"
        : fatfSeverity(va) > fatfSeverity(vb)
          ? "a"
          : "b",
  });

  // 3. Sanctions posture (carries the pending-review caveat wording).
  rows.push({
    label: "Sanctions posture",
    a: sideA.sanctionsSignal,
    b: sideB.sanctionsSignal,
    higherRisk:
      !va.sanctionsCoverageComplete || !vb.sanctionsCoverageComplete
        ? "na"
        : sanctionsSeverity(va) === sanctionsSeverity(vb)
          ? "equal"
          : sanctionsSeverity(va) > sanctionsSeverity(vb)
            ? "a"
            : "b",
  });

  // 4. WGI institutional domains (rule of law) — a scored governance input;
  // higher risk value = worse.
  const rlA = ruleOfLawRisk(va);
  const rlB = ruleOfLawRisk(vb);
  rows.push({
    label: "Governance: rule of law (WGI risk)",
    a: rlA === null ? "No data" : `${rlA.toFixed(1)}/10`,
    b: rlB === null ? "No data" : `${rlB.toFixed(1)}/10`,
    higherRisk: compareRisk(rlA, rlB),
  });

  // 5. Corruption Perceptions Index (higher SCORE = cleaner = lower risk).
  const cpiA = va.cpi?.score ?? null;
  const cpiB = vb.cpi?.score ?? null;
  rows.push({
    label: "Corruption (CPI)",
    a: sideA.cpi,
    b: sideB.cpi,
    // Invert: a HIGHER CPI score means LOWER risk, so the higher-risk side is
    // the one with the LOWER score.
    higherRisk:
      cpiA === null || cpiB === null
        ? "na"
        : Math.abs(cpiA - cpiB) < 0.5
          ? "equal"
          : cpiA < cpiB
            ? "a"
            : "b",
  });

  // 6. EU tax blacklist (Annex I) — a listed jurisdiction reads higher-risk.
  const euA = isEuTaxListed(a.iso2);
  const euB = isEuTaxListed(b.iso2);
  rows.push({
    label: "EU tax list (Annex I)",
    a: euA ? "Listed" : "Not listed",
    b: euB ? "Listed" : "Not listed",
    higherRisk: euA === euB ? "equal" : euA ? "a" : "b",
  });

  // 7. Egmont FIU membership — a member reads lower-risk (stronger AML plumbing).
  // A territory covered by its state's member unit is not a gap.
  const egmontCell = (iso2: string) => {
    const cover = getEgmontMember(iso2) ? undefined : getEgmontCover(iso2);
    return { member: Boolean(getEgmontMember(iso2) ?? cover), text: getEgmontMember(iso2) ? "Yes" : cover ? `Covered by ${cover.fiu}` : "No" };
  };
  const [egA, egB] = [egmontCell(a.iso2), egmontCell(b.iso2)];
  rows.push({
    label: "Egmont FIU member",
    a: egA.text,
    b: egB.text,
    higherRisk: egA.member === egB.member ? "equal" : egA.member ? "b" : "a",
  });

  // 8. FATF mutual-evaluation year (facts only, no scoring — never sets higherRisk).
  const meA = getFatfAssessmentLink(a.iso2);
  const meB = getFatfAssessmentLink(b.iso2);
  rows.push({
    label: "Last FATF mutual evaluation",
    a: meA ? String(meA.year) : "Not assessed",
    b: meB ? String(meB.year) : "Not assessed",
    higherRisk: "na",
  });

  // 9. Beneficial-ownership register (public reads lower-risk; facts only for emphasis).
  const boA = getBoRegister(a.iso2);
  const boB = getBoRegister(b.iso2);
  rows.push({
    label: "BO register",
    a: boA ? boRegisterSignal(a.iso2) : "None identified",
    b: boB ? boRegisterSignal(b.iso2) : "None identified",
    higherRisk: boEmphasis(boA?.status, boB?.status),
  });

  const verdict = buildVerdict(sideA, sideB);
  const canonicalPath = comparePath(a, b);
  const title = firstToFit(`${a.name} vs ${b.name}: Which Is Higher Risk? (${titleYear()})`, `${a.name} vs ${b.name}: Which Is Higher Risk?`, `${a.name} vs ${b.name}: Risk Compared`, `${a.name} vs ${b.name}`);
  const metaDescription = compareMetaDescription(sideA, sideB);

  return { a: sideA, b: sideB, rows, verdict, canonicalPath, title, metaDescription };
}

/** BO-register emphasis: public < restricted < none, higher tier reads higher-risk. */
function boEmphasis(
  a: "live-public" | "live-restricted" | undefined,
  b: "live-public" | "live-restricted" | undefined,
): CompareRow["higherRisk"] {
  const rank = (s: typeof a): number =>
    s === "live-public" ? 0 : s === "live-restricted" ? 1 : 2;
  const ra = rank(a);
  const rb = rank(b);
  if (ra === rb) return "equal";
  return ra > rb ? "a" : "b";
}

/**
 * Deterministic one-sentence verdict. The primary signal is the composite score
 * (the site's headline metric). When one or both scores are withheld, we fall
 * back to an honest comparison based on the sharpest available discriminator
 * (FATF listing severity, then sanctions severity), never inventing a number.
 */
export function buildVerdict(a: CompareSide, b: CompareSide): string {
  const va = a.view;
  const vb = b.view;

  // Both scored → compare the headline composite.
  if (a.score !== null && b.score !== null) {
    const [hi, lo] = a.score > b.score ? [a, b] : [b, a];
    if (similarScores(a.score, b.score)) {
      return `${a.country.name} and ${b.country.name} have similar scores (${a.score.toFixed(1)} vs ${b.score.toFixed(1)} out of 10). Check each country's restrictions and recommended checks separately.${legalStatusCaveat(hi, lo)}`;
    }
    const driver = topDriver(hi.view, lo.view);
    const minimum = hi.view.riskV3.minimumScore;
    return `${hi.country.name} currently carries the higher assessed risk (${hi.score!.toFixed(1)} vs ${lo.score!.toFixed(1)} on the RegActions 0-10 scale)${driver ? `, driven by ${driver}` : ""}.${minimum?.applied ? endDatePassedNote(minimum) : ""}${legalStatusCaveat(hi, lo)}`;
  }

  // One scored, one withheld.
  if (a.score !== null && b.score === null) {
    return `${a.country.name} carries a published RegActions risk score of ${a.score.toFixed(1)}/10, while ${b.country.name}'s headline score is withheld for insufficient underlying evidence, so the two are not directly rank-comparable on the composite.`;
  }
  if (b.score !== null && a.score === null) {
    return `${b.country.name} carries a published RegActions risk score of ${b.score.toFixed(1)}/10, while ${a.country.name}'s headline score is withheld for insufficient underlying evidence, so the two are not directly rank-comparable on the composite.`;
  }

  // Neither scored → fall back to the sharpest categorical discriminator.
  const fa = fatfSeverity(va);
  const fb = fatfSeverity(vb);
  if (fa !== fb) {
    const hi = fa > fb ? a : b;
    return `Both countries have their composite score withheld for insufficient underlying evidence; on FATF listing status, ${hi.country.name} currently reads as the higher-risk jurisdiction.`;
  }
  return `Both countries have their composite score withheld for insufficient underlying evidence, so compare them on the specific FATF, sanctions and governance signals below rather than a single number.`;
}

/**
 * The single strongest scored reason the higher-risk side outranks the other.
 * Only v3 pillar contributions may explain a numeric difference. FATF and
 * sanctions remain separate treatment overlays in the comparison rows/copy.
 */
function topDriver(hi: CountryView, lo: CountryView): string | undefined {
  const minimum = hi.riskV3.minimumScore;
  if (minimum?.applied) return `a ${minimum.value.toFixed(1)} minimum score, because ${hi.country.name} is ${minimum.reason}`;
  const labels = {
    effectiveness: "AML/CFT effectiveness",
    safeguards: "technical compliance",
    governance: "governance and institutions",
    stability: "political stability",
  } as const;
  const keys = Object.keys(labels) as Array<keyof typeof labels>;
  const candidates = keys
    .map((key) => {
      const hiPillar = hi.riskV3.pillars[key];
      const loPillar = lo.riskV3.pillars[key];
      if (hiPillar.score === null || loPillar.score === null) return null;
      const hiContribution = hiPillar.contribution ?? hiPillar.score * hiPillar.appliedWeight;
      const loContribution = loPillar.contribution ?? loPillar.score * loPillar.appliedWeight;
      return {
        key,
        gap: hiContribution - loContribution,
        hiScore: hiPillar.score,
        loScore: loPillar.score,
      };
    })
    .filter((candidate): candidate is { key: keyof typeof labels; gap: number; hiScore: number; loScore: number } => candidate !== null)
    .sort((left, right) => Math.abs(right.gap) - Math.abs(left.gap));
  const strongest = candidates[0];
  if (!strongest || strongest.gap <= 0) return undefined;
  const estimated = [hi, lo].some((view) => view.riskV3.pillars[strongest.key].coverageStatus === "estimated");
  return `higher ${labels[strongest.key]} risk${estimated ? " (partly estimated)" : ""} (${strongest.hiScore.toFixed(1)} vs ${strongest.loScore.toFixed(1)})`;
}

/**
 * Beyond any minimum, the score leaves out FATF listing and sanctions. When the lower-scoring country
 * carries the heavier legal status, a bare "higher risk" would mislead (Eritrea
 * scores above Iran; Algeria above Cuba), so that status is always named.
 */
function legalStatusCaveat(hi: CompareSide, lo: CompareSide): string {
  const facts: string[] = [];
  if (fatfSeverity(lo.view) > fatfSeverity(hi.view)) facts.push(`on the FATF ${fatfSeverity(lo.view) === 2 ? "black" : "grey"} list`);
  if (sanctionsSeverity(lo.view) > sanctionsSeverity(hi.view)) facts.push(isArmsEmbargoOnly(lo.view.sanctions) ? "under an arms embargo" : `under ${lo.view.sanctionsTier} sanctions`);
  const minimum = lo.view.riskV3.minimumScore;
  if (facts.length && minimum?.applied) return ` But ${lo.country.name} is ${facts.join(" and ")}, which the score counts only as a ${minimum.value.toFixed(1)} minimum.`;
  return facts.length ? ` But ${lo.country.name} is ${facts.join(" and ")}, which the score does not count.` : "";
}

// Compare integer tenths: 3.4 minus 3.3 and 8.6 minus 8.5 must behave alike.
function similarScores(a: number, b: number): boolean {
  return Math.abs(Math.round(a * 10) - Math.round(b * 10)) <= 1;
}

function compareMetaDescription(a: CompareSide, b: CompareSide): string {
  const table = "Compare FATF status, sanctions, corruption and governance side by side, with sources.";
  if (a.score === null || b.score === null) return `${a.country.name} vs ${b.country.name}. ${table}`;
  const [hi, lo] = a.score >= b.score ? [a, b] : [b, a];
  const caveat = legalStatusCaveat(hi, lo);
  if (similarScores(a.score, b.score)) return `${a.country.name} and ${b.country.name} score about the same for country risk (${a.score.toFixed(1)} and ${b.score.toFixed(1)} out of 10).${caveat || " " + table}`;
  const scores = `${hi.score!.toFixed(1)} out of 10, against ${lo.score!.toFixed(1)} for ${lo.country.name}.`;
  return caveat ? `${hi.country.name} scores higher: ${scores}${caveat}` : `${hi.country.name} is higher risk: ${scores} ${table}`;
}

// ---------------------------------------------------------------------------
// Curated comparator selection + the prerendered set
// ---------------------------------------------------------------------------

/**
 * The ~20 highest-intent "anchor" countries for compare pages. These are the
 * jurisdictions with the most compliance/KYC search intent (major economies,
 * financial centres and frequently-screened higher-risk states). Deterministic,
 * documented list — the React route still handles ANY valid pair client-side;
 * only pairs anchored here are prerendered/sitemapped.
 */
export const COMPARE_ANCHOR_ISO2: string[] = [
  "US", // United States
  "GB", // United Kingdom
  "DE", // Germany
  "FR", // France
  "CH", // Switzerland
  "AE", // United Arab Emirates
  "SG", // Singapore
  "HK", // Hong Kong
  "CN", // China
  "IN", // India
  "RU", // Russia
  "TR", // Turkey
  "ZA", // South Africa
  "NG", // Nigeria
  "BR", // Brazil
  "MX", // Mexico
  "MT", // Malta
  "KY", // Cayman Islands
  "PA", // Panama
  "LU", // Luxembourg
];

/** Comparators per anchor in the prerendered set (drives the curated page count). */
export const COMPARATORS_PER_ANCHOR = 10;

/**
 * Pick the top-N deterministic comparators for an anchor country: realistic,
 * high-intent opposite sides of a "vs" query. The comparator POOL is the other
 * anchor countries PLUS same-region profiled page countries (so regional peers
 * people actually compare — e.g. "Kenya vs Nigeria" — are included, not just the
 * 20 anchors). The selection rule (documented, deterministic):
 *
 *   1. Prefer OTHER anchor countries in the SAME region (headline regional peers,
 *      e.g. Singapore vs Hong Kong).
 *   2. Then same-region profiled peers (Africa/Americas/etc. neighbours).
 *   3. Then anchor countries in the SAME risk band (similar-band comparators
 *      globally, e.g. Cayman vs Panama).
 *   4. Then the nearest anchors by ascending composite-score DISTANCE.
 *
 * Ties break by ISO2 for stability. The anchor itself is always excluded.
 */
export function compareComparators(anchorIso2: string, limit = COMPARATORS_PER_ANCHOR): Country[] {
  return compareComparatorDetails(anchorIso2, limit).map((item) => item.country);
}

export type ComparatorReason = "same-subregion" | "linked-state" | "same-region";

/** The order comparators are offered in. */
const TIER: Record<ComparatorReason, number> = { "same-subregion": 0, "linked-state": 1, "same-region": 2 };

export interface ComparatorSelection {
  country: Country;
  reason: ComparatorReason;
  reasonLabel: string;
  score: number | null;
  status: string;
  confidence: string;
  methodologyVersion: string;
}

/**
 * The state that links two places: two territories of one state, a territory
 * and its state, or a state and its territory. Null when nothing links them.
 */
function linkingState(anchor: Country, other: Country): Country | null {
  const code = anchor.parent && (other.parent === anchor.parent || other.iso2 === anchor.parent)
    ? anchor.parent
    : other.parent === anchor.iso2
      ? anchor.iso2
      : null;
  return code ? COUNTRIES.find((country) => country.iso2 === code) ?? null : null;
}

/**
 * Select comparable countries using the active score only. Complete scores in
 * the same UN/M49-style subregion are preferred, nearest score first. Next come
 * places linked through one state (Jersey with Bermuda and the United Kingdom),
 * because a territory is most often weighed against its siblings wherever they
 * sit on the map. Complete scores in the same macro-region fill what is left.
 * Countries with provisional/withheld scores are never silently ranked.
 */
export function compareComparatorDetails(
  anchorIso2: string,
  limit = COMPARATORS_PER_ANCHOR,
): ComparatorSelection[] {
  const anchor = COUNTRIES.find((c) => c.iso2 === anchorIso2);
  if (!anchor || limit <= 0) return [];
  const anchorRisk = activeRiskFor(comparisonViewFor(anchor));
  const anchorScore = anchorRisk.score;
  const pool = new Map<string, Country>();
  for (const c of pageCountries()) {
    if (c.iso2 !== anchorIso2) pool.set(c.iso2, c);
  }
  // Anchor jurisdictions are high-intent and may not have a page signal in a
  // future data snapshot; include them when they resolve to an existing country.
  for (const iso2 of COMPARE_ANCHOR_ISO2) {
    const c = COUNTRIES.find((candidate) => candidate.iso2 === iso2);
    if (c && c.iso2 !== anchorIso2) pool.set(c.iso2, c);
  }
  const candidates = [...pool.values()]
    .map((country) => {
      const risk = activeRiskFor(comparisonViewFor(country));
      const complete = risk.score !== null && risk.status === "complete";
      const sameSubregion = country.subregion === anchor.subregion && country.region === anchor.region;
      const sameRegion = country.region === anchor.region;
      const state = linkingState(anchor, country);
      const reason: ComparatorReason | null = sameSubregion
        ? "same-subregion"
        : state
          ? "linked-state"
          : sameRegion
            ? "same-region"
            : null;
      const distance =
        complete && anchorScore !== null ? Math.abs(risk.score! - anchorScore) : Number.POSITIVE_INFINITY;
      return { country, risk, complete, reason, distance, state };
    })
    .filter((candidate) => candidate.complete && candidate.reason !== null)
    .sort((left, right) => {
      const leftTier = TIER[left.reason!];
      const rightTier = TIER[right.reason!];
      if (leftTier !== rightTier) return leftTier - rightTier;
      if (left.distance !== right.distance) return left.distance - right.distance;
      return left.country.iso2.localeCompare(right.country.iso2);
    });
  return candidates.slice(0, limit).map((candidate) => ({
    country: candidate.country,
    reason: candidate.reason!,
    reasonLabel:
      candidate.reason === "same-subregion"
        ? `Same subregion: ${anchor.subregion}`
        : candidate.reason === "linked-state"
          ? `${candidate.state!.name} and its territories`
          : `Same macro-region: ${anchor.region}`,
    score: candidate.risk.score,
    status: candidate.risk.status,
    confidence: candidate.risk.confidence,
    methodologyVersion: candidate.risk.methodologyVersion,
  }));
}

/**
 * The full curated set of compare pairs to prerender + sitemap. Each anchor
 * country paired with its top comparators; de-duplicated by canonical
 * (alphabetical) slug so a-vs-b and b-vs-a collapse to one page. Deterministic.
 */
export function curatedComparePairs(comparatorsPerAnchor = COMPARATORS_PER_ANCHOR): { a: Country; b: Country; slug: string }[] {
  const seen = new Set<string>();
  const out: { a: Country; b: Country; slug: string }[] = [];
  for (const anchorIso2 of COMPARE_ANCHOR_ISO2) {
    const anchor = COUNTRIES.find((c) => c.iso2 === anchorIso2);
    if (!anchor) continue;
    for (const other of compareComparators(anchorIso2, comparatorsPerAnchor)) {
      const slug = comparePairSlug(anchor, other);
      if (seen.has(slug)) continue;
      seen.add(slug);
      // Emit in canonical (alphabetical) order so the page matches its URL.
      const [a, b] = countrySlug(anchor) <= countrySlug(other) ? [anchor, other] : [other, anchor];
      out.push({ a, b, slug });
    }
  }
  return out;
}

/**
 * Every comparison URL linked from a country page must have a static document
 * behind it. Curated pairs remain the smaller high-intent sitemap set; this
 * additional set covers the six same-region bars currently emitted by
 * CountryHub as well as the active comparator slate used by newer surfaces.
 */
export function emittedComparePairs(): { a: Country; b: Country; slug: string }[] {
  const seen = new Set<string>();
  const out: { a: Country; b: Country; slug: string }[] = [];
  const add = (a: Country, b: Country) => {
    if (a.iso2 === b.iso2) return;
    const slug = comparePairSlug(a, b);
    if (seen.has(slug)) return;
    seen.add(slug);
    const ordered = countrySlug(a) <= countrySlug(b) ? [a, b] : [b, a];
    out.push({ a: ordered[0], b: ordered[1], slug });
  };
  for (const pair of curatedComparePairs()) add(pair.a, pair.b);
  for (const country of pageCountries()) {
    for (const peer of regionalPeers(country.iso2, country.region, 6)) {
      add(country, peer.country);
    }
    for (const comparator of compareComparatorDetails(country.iso2, 5)) {
      add(country, comparator.country);
    }
  }
  // Pages Google already shows (most seen first) stay built, even when a score moves and nothing links to them.
  for (const slug of rankedComparePairs) {
    const pair = parseComparePair(slug);
    if (pair) add(pair.a, pair.b);
  }
  // Pages built before territories moved to their geographic regions on 1 January 2027
  // stay built, so an address that worked then still has a document behind it.
  for (const slug of keptComparePairs) {
    const pair = parseComparePair(slug);
    if (pair) add(pair.a, pair.b);
  }
  return out;
}

/**
 * Cross-link suggestions FROM a compare page: a few other curated pages that
 * share a country with this pair, for internal linking. Deterministic, capped.
 */
export function relatedComparePairs(
  a: Country,
  b: Country,
  limit = 6,
): { a: Country; b: Country; slug: string; label: string }[] {
  const thisSlug = comparePairSlug(a, b);
  const wantIso2 = new Set([a.iso2, b.iso2]);
  const out: { a: Country; b: Country; slug: string; label: string }[] = [];
  const seen = new Set<string>([thisSlug]);
  for (const pair of curatedComparePairs()) {
    if (seen.has(pair.slug)) continue;
    if (pair.a.iso2 === a.iso2 || pair.b.iso2 === a.iso2 || pair.a.iso2 === b.iso2 || pair.b.iso2 === b.iso2) {
      // shares at least one country with this pair
      if (wantIso2.has(pair.a.iso2) || wantIso2.has(pair.b.iso2)) {
        seen.add(pair.slug);
        out.push({ ...pair, label: `${pair.a.name} vs ${pair.b.name}` });
        if (out.length >= limit) break;
      }
    }
  }
  return out;
}

/** The comparators shown as "Compare →" links on a single country's page. */
export function compareLinksForCountry(
  country: Country,
  limit = 5,
): { other: Country; slug: string }[] {
  return compareComparatorDetails(country.iso2, limit).map((item) => ({
    other: item.country,
    slug: comparePairSlug(country, item.country),
  }));
}
