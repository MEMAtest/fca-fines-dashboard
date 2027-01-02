/**
 * RegActions policy minimums. The V3.2 rule remains the safety net, including
 * for provisional ratings. Only comparable V4 assessments use the second rule.
 *
 * The four weighted pillars measure a country's own controls and institutions.
 * They cannot see that the EU has formally listed a country as high risk, or that
 * the US, UK and EU have all restricted whole sectors of its economy. Without a
 * minimum, Russia scored "moderate". The same holds for the two FATF lists,
 * which are the standard-setter's own finding. The rule only ever raises a score.
 */
import { FATF_SOURCE_URL, FATF_VERIFIED_AT, getFatfStatus, type FatfStatus } from "./fatfStatus.js";
import { EU_HIGH_RISK_CHECKED_AT, EU_HIGH_RISK_SOURCE_URL, isEuHighRiskListed } from "./euHighRiskList.js";
import { renewalCovers } from "./euSanctionsRenewal.js";
import type { ApprovedSanctionsProgram } from "./sanctionsApprovedData.js";
import type { SanctionsTier } from "./sanctionsStatus.js";

export const EU_HIGH_RISK_MINIMUM = 5;
export const EU_HIGH_RISK_AND_BROAD_SANCTIONS_MINIMUM = 7;
export const FATF_CALL_FOR_ACTION_MINIMUM = 8;
export const FATF_INCREASED_MONITORING_MINIMUM = 5;

/** Sanctions on whole sectors or the whole economy, not only on named people. */
const BROAD_SANCTIONS_IMPOSERS = ["OFAC", "UK", "EU"] as const;

export interface CountryRiskMinimumScore {
  value: number;
  /** False when the weighted score was already at or above the minimum. */
  applied: boolean;
  /** Reads after "because it is": "on the EU high-risk list". */
  reason: string;
  sourceUrl: string;
  checkedAt: string;
  /** Scope evidence for our policy, not a finding about a particular payment. */
  evidence?: ReadonlyArray<{ authority: string; reference: string; url: string }>;
  /** Authorities whose measure still counts although the end date in our record has passed. */
  endDatePassed?: ReadonlyArray<"EU" | "UK" | "OFAC">;
}

export function hasBroadSanctionsFromUsUkEu(programs: ReadonlyArray<{ imposer: string; tier: SanctionsTier }>): boolean {
  const broad = new Set(programs.filter((program) => program.tier !== "targeted").map((program) => program.imposer));
  return BROAD_SANCTIONS_IMPOSERS.every((imposer) => broad.has(imposer));
}

type Listing = FatfStatus["listing"] | null;

/** The highest minimum wins. At a tie both reasons are named, the other one first. */
function withFatfMinimum(
  other: CountryRiskMinimumScore | null,
  underlyingScore: number,
  listing: Listing,
): CountryRiskMinimumScore | null {
  if (listing !== "call-for-action" && listing !== "increased-monitoring") return other;
  const black = listing === "call-for-action";
  const value = black ? FATF_CALL_FOR_ACTION_MINIMUM : FATF_INCREASED_MONITORING_MINIMUM;
  const reason = black ? "subject to a FATF call for action" : "under increased monitoring by the FATF";
  if (other && other.value > value) return other;
  if (other && other.value === value) {
    // A reason made of two sentences has to come last to read properly.
    const pair = other.reason.includes(". ") ? [reason, other.reason] : [other.reason, reason];
    return { ...other, reason: pair.join(" and ") };
  }
  return { value, applied: underlyingScore < value, reason, sourceUrl: FATF_SOURCE_URL, checkedAt: FATF_VERIFIED_AT.slice(0, 10) };
}

function euMinimum(
  iso2: string,
  underlyingScore: number | null,
  programs: ReadonlyArray<{ imposer: string; tier: SanctionsTier }>,
  euListed: boolean,
): CountryRiskMinimumScore | null {
  if (underlyingScore === null || !euListed) return null;
  const broad = hasBroadSanctionsFromUsUkEu(programs);
  const value = broad ? EU_HIGH_RISK_AND_BROAD_SANCTIONS_MINIMUM : EU_HIGH_RISK_MINIMUM;
  return {
    value,
    applied: underlyingScore < value,
    reason: broad
      ? "on the EU high-risk list and under broad US, UK and EU sanctions"
      : "on the EU high-risk list",
    sourceUrl: EU_HIGH_RISK_SOURCE_URL,
    checkedAt: EU_HIGH_RISK_CHECKED_AT,
  };
}

export function countryRiskMinimumScore(
  iso2: string,
  underlyingScore: number | null,
  programs: ReadonlyArray<{ imposer: string; tier: SanctionsTier }>,
  euListed = isEuHighRiskListed(iso2),
  fatfListing: Listing = getFatfStatus(iso2.toUpperCase())?.listing ?? null,
): CountryRiskMinimumScore | null {
  if (underlyingScore === null) return null;
  return withFatfMinimum(euMinimum(iso2, underlyingScore, programs, euListed), underlyingScore, fatfListing);
}

// The date of the scope review, not the start of a legal restriction or an
// extension of a programme's approval date. New measures require fresh review.
const SCOPE_REVIEW = "2026-12-29";
type Programme = Pick<ApprovedSanctionsProgram, "imposer" | "tier"> & Partial<ApprovedSanctionsProgram>;
type Measure = {
  authority: "EU" | "UK" | "OFAC";
  programme: string;
  channel: "reserves" | "specified-banks" | "territorial-transfers";
  reference: string;
  url: string;
};

// Scope is established by the cited provisions, not by programme counts, name
// matches, the presence of a listed party or a generic financial activity tag.
// Only measures in force on SCOPE_REVIEW belong here. One that is adopted but does not apply yet
// is added on the day it applies: nothing below waits for a start date.
const reviewed: ReadonlyMap<string, readonly Measure[]> = new Map<string, readonly Measure[]>([
  ["BY", [
    { authority: "EU", programme: "Restrictive measures in view of the situation in Belarus and the involvement of Belarus in the Russian aggression against Ukraine",
      channel: "reserves", reference: "Regulation 765/2006, Article 1ja",
      url: "https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX%3A32022R0398" },
    { authority: "UK", programme: "Republic of Belarus sanctions", channel: "reserves",
      reference: "SI 2019/600, regulation 15CA (inserted by SI 2022/748)",
      url: "https://www.legislation.gov.uk/uksi/2022/748/made/data.xht" },
  ]],
  ["CU", [
    { authority: "OFAC", programme: "Cuba Sanctions", channel: "territorial-transfers",
      reference: "31 CFR 515.201; OFAC FAQ 736 on US banking restrictions and exceptions",
      url: "https://ofac.treasury.gov/faqs/736" },
  ]],
  ["RU", [
    { authority: "EU", programme: "Restrictive measures in view of Russia's actions destabilising the situation in Ukraine (sectoral restrictive measures)",
      channel: "reserves", reference: "Regulation 833/2014, Article 5a(4)–(5)",
      url: "https://eur-lex.europa.eu/legal-content/EN/TXT/PDF/?uri=CELEX%3A32022R0334#page=2" },
    { authority: "UK", programme: "Russia sanctions", channel: "reserves",
      reference: "SI 2019/855, regulation 18A", url: "https://www.legislation.gov.uk/uksi/2019/855/regulation/18A" },
    { authority: "OFAC", programme: "Russian Harmful Foreign Activities Sanctions", channel: "reserves",
      reference: "Executive Order 14024, Directive 4, as amended", url: "https://ofac.treasury.gov/media/918806/download" },
    { authority: "EU", programme: "Restrictive measures in view of Russia's actions destabilising the situation in Ukraine (sectoral restrictive measures)",
      channel: "specified-banks", reference: "Regulation 2026/2846, Article 1(26) and Annex III",
      url: "https://publications.europa.eu/resource/cellar/7d279d0d-fa03-11f1-b38b-01aa75ed71a1.0006.01/DOC_1" },
    { authority: "UK", programme: "Russia sanctions", channel: "specified-banks",
      reference: "SI 2019/855, regulation 17A", url: "https://www.legislation.gov.uk/uksi/2019/855/regulation/17A" },
    { authority: "OFAC", programme: "Russian Harmful Foreign Activities Sanctions", channel: "specified-banks",
      reference: "Executive Order 14024, Directive 2; OFAC FAQ 967", url: "https://ofac.treasury.gov/faqs/967" },
  ]],
]);

/** Use the strongest applicable minimum once; never turn missing inputs into a rating. */
export function countryRiskMinimumScoreV4(
  iso2: string,
  underlyingScore: number | null,
  programs: readonly Programme[],
  euListed = isEuHighRiskListed(iso2),
  asOf = new Date(),
  fatfListing: Listing = getFatfStatus(iso2.toUpperCase())?.listing ?? null,
): CountryRiskMinimumScore | null {
  if (underlyingScore === null) return null;
  return withFatfMinimum(scopeMinimum(iso2, underlyingScore, programs, euListed, asOf), underlyingScore, fatfListing);
}

/** The EU list and the reviewed restrictions, before the FATF lists. */
function scopeMinimum(
  iso2: string,
  underlyingScore: number,
  programs: readonly Programme[],
  euListed: boolean,
  asOf: Date,
): CountryRiskMinimumScore | null {
  const incumbent = euMinimum(iso2, underlyingScore, programs, euListed);
  const measures = reviewed.get(iso2.toUpperCase());
  if (!measures || !Number.isFinite(asOf.getTime())) return incumbent;
  const day = asOf.toISOString().slice(0, 10);
  if (day < SCOPE_REVIEW) return incumbent;
  // The dates in the record describe the text we last read, not the measure. The start is the date of the latest
  // consolidated act, which moves on with every amendment, and the EU's map can show a renewal months late. So a
  // date never switches a reviewed measure off, and a rating never falls because our record is behind: the
  // measure counts until the record stops listing its programme as in force.
  const listed = (m: Measure) => programs.filter(p =>
    p.imposer === m.authority && p.program === m.programme &&
    p.relationship === "direct-country-exposure" && p.legalStatus === "active" &&
    (p.tier === "comprehensive" || p.tier === "sectoral") && p.measures?.includes("financial-restriction") &&
    (p.legalEffectiveFrom === null || Boolean(p.legalEffectiveFrom)) &&
    (p.legalEffectiveTo === null || Boolean(p.legalEffectiveTo)));
  const active = measures.filter(m => listed(m).length > 0);
  // A renewal we have read and filed is not a passed date: the page shows that renewal, so the note must not contradict it.
  const inDate = (m: Measure) => listed(m).some(p => p.legalEffectiveTo === null || (p.legalEffectiveTo as string) >= day ||
    renewalCovers(iso2.toUpperCase(), {
      imposer: p.imposer, relationship: "direct-country-exposure", legalStatus: "active",
      legalEffectiveTo: p.legalEffectiveTo as string, officialGuidanceUrl: p.officialGuidanceUrl,
    }, day));
  const endDatePassed = [...new Set(active.filter(m => !inDate(m)).map(m => m.authority))].sort();
  const systems = (channel: Measure["channel"]) =>
    new Set(active.filter(m => m.channel === channel).map(m => m.authority)).size;
  const reserves = systems("reserves") >= 2;
  const banks = systems("specified-banks") >= 2;
  const transfers = systems("territorial-transfers") > 0;
  if (!reserves && !banks && !transfers) return incumbent;
  const value = reserves && banks ? 8 : reserves || banks ? 7 : 5;
  if (incumbent && incumbent.value > value) return incumbent;
  const reason = !reserves && !banks && transfers
    ? "subject to US restrictions on certain transfers. This reflects US exposure, not a blanket UK or EU ban"
    : reserves && banks
      ? "subject to restrictions on central bank reserves and specific banks in multiple jurisdictions"
      : banks ? "subject to restrictions on specific banks in multiple jurisdictions"
      : "subject to EU and UK restrictions on services for managing central bank reserves";
  return {
    value, applied: underlyingScore < value, reason,
    sourceUrl: active[0].url, checkedAt: SCOPE_REVIEW,
    evidence: active.map(({authority, reference, url}) => ({authority, reference, url})),
    ...(endDatePassed.length ? { endDatePassed } : {}),
  };
}

/** One sentence for readers, or null when the rule did not move the score. */
export function minimumScoreSentence(
  result: { score: number | null; underlyingScore: number | null; minimumScore: CountryRiskMinimumScore | null },
): string | null {
  if (!result.minimumScore?.applied || result.underlyingScore === null) return null;
  return `Raised from ${result.underlyingScore.toFixed(1)} to our ${result.minimumScore.value.toFixed(1)} minimum because it is ${result.minimumScore.reason}.${endDatePassedNote(result.minimumScore)}`;
}

/** What a reader is told when a counted measure's end date in our record has passed. Starts with a space; empty otherwise. */
export function endDatePassedNote(minimum: CountryRiskMinimumScore | null | undefined): string {
  const passed = (minimum?.endDatePassed ?? []).map(authority => authority === "OFAC" ? "US" : authority);
  if (!passed.length) return "";
  const many = passed.length > 1;
  return ` The end ${many ? "dates" : "date"} in our record for the ${passed.join(" and ")} ${many ? "measures have" : "measure has"} passed. We keep the minimum until the official source, which we read every week, shows ${many ? "the measures have" : "the measure has"} ended.`;
}
