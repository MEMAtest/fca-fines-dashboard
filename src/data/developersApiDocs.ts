/**
 * Developer API documentation — single source of truth for the /developers page.
 *
 * NO React/JSX imports: consumed by both the React page (`src/pages/Developers.tsx`)
 * and the pure-TS prerender script (`scripts/prerender-seo.ts`), so the crawlable
 * static HTML and the hydrated SPA can't drift.
 *
 * Field lists document the registered external API contract on regactions.com.
 * Except for the public SVG badge, examples send the RegActions key server-side.
 */
import { REGULATOR_COUNT } from "../constants/site.js";
import { CUSTOMER_CHECK_CURL } from "./customerCheckPage.js";

export interface ApiField {
  name: string;
  type: string;
  description: string;
}

export interface ApiEndpoint {
  method: "GET" | "POST";
  path: string;
  title: string;
  summary: string;
  example: string;
  fields: ApiField[];
}

export const API_BASE = "https://regactions.com";
export const REGISTERED_API_HEADER = '-H "X-RegActions-Key: $REGACTIONS_API_KEY"';

/** Error contract of every key-authenticated endpoint (verified in developerApiAccess.test.ts). */
export const DEVELOPER_ERROR_CODES: Array<{ status: number; error: string; meaning: string }> = [
  { status: 401, error: "registration_required", meaning: "No key was sent. Send X-RegActions-Key, X-API-Key or Authorization: Bearer." },
  { status: 401, error: "invalid_api_key", meaning: "The key is not recognised. Check for truncation; keys are shown once at issue." },
  { status: 403, error: "api_key_expired", meaning: "The key has passed its approved term or has been revoked. Contact RegActions to renew." },
  { status: 403, error: "client_suspended", meaning: "The organisation registration is suspended or closed." },
  { status: 429, error: "rate_limit_exceeded", meaning: "Per-minute or per-day allowance used. Wait for the Retry-After header (seconds) before retrying." },
  { status: 400, error: "(sentence, not a code)", meaning: "A parameter is invalid. The body is {\"error\": \"<sentence>\"}, for example \"Unsupported methodology: v9\". Match on the status, not the text." },
  { status: 404, error: "Country not found", meaning: "Unknown ISO 3166-1 alpha-2 code (country-risk endpoints). Regulatory-signal endpoints return \"Jurisdiction not found\". The error field is a sentence, not a code." },
];

export const DEVELOPER_PROVENANCE_NOTE =
  "Every authenticated JSON response includes an attribution block (text, url, licence, route, generatedAt, provenance) and the headers X-RegActions-Attribution and Link rel=license. Records and scores also carry their own sources and source_url fields: keep them with any assessment.";

export const DEVELOPERS_ATTRIBUTION_TEXT = "Data: RegActions — regactions.com";
export const DEVELOPERS_ATTRIBUTION_HTML =
  '<a href="https://regactions.com">Data: RegActions — regactions.com</a>';

// Embeddable country risk badge. The badge endpoint returns an SVG that can be
// dropped into any page with a plain <img> tag; the attribution link next to it
// is the credit the terms of use ask for.
export const BADGE_EMBED_HTML = `<a href="https://regactions.com/countries" title="AML country risk rating by RegActions">
  <img src="https://regactions.com/api/badge/GB.svg" alt="United Kingdom AML risk rating by RegActions" height="20" />
</a>`;

export const DEVELOPER_ENDPOINTS: ApiEndpoint[] = [
  {
    method: "POST",
    path: "/api/customer-check",
    title: "Customer check",
    summary:
      "Send the countries linked to one customer and get one explained result: the level, the link behind it, what to check and the official sources. The riskiest link sets the level, and nationality alone never does. Send countries only: names and other personal details are refused. Add \"rules\": \"UK\", \"EU\" or \"US\" to see what that law requires. Add ?format=pdf for a dated PDF record to keep on file. A request we refuse with a 400 does not count towards your allowance. Try it at https://regactions.com/customer-check.",
    example: CUSTOMER_CHECK_CURL,
    fields: [
      { name: "level", type: "string | null", description: "low | moderate | high | very-high. Null when only a nationality was sent, or when a country that sets the level has no score and no other link is already very high." },
      { name: "drivenBy[]", type: "object[]", description: "The link or links that set the level, each with type and country." },
      { name: "legalRestrictions[]", type: "object[]", description: "Sanctions linked to a country, with restriction (broad-sanctions | partial-sanctions | not-confirmed | occupied-regions | arms-embargo | named-targets | old-claims) and a one-sentence summary. These are separate from the level." },
      { name: "rules", type: "object | null", description: "Only when you send \"rules\": \"UK\", \"EU\" or \"US\" beside links. Says what that law requires because of the countries alone: place, dutyApplies (true only when a link is of the kind the law turns on), summary[] and duties[] with country, applies (yes | depends), status (enhanced-checks | bank-accounts) and summary." },
      { name: "humanReview", type: "string", description: "required | recommended | not-indicated | more-information-needed. nextStep says the same in one sentence." },
      { name: "reasons[]", type: "string[]", description: "Why the result came out this way, ready to show to your staff." },
      { name: "checks[]", type: "string[]", description: "What to do next, most important first." },
      { name: "links[]", type: "object[]", description: "Every link you sent, with repeats removed: its country, score, level, FATF status, EU high-risk list status and sanctions." },
      { name: "sources[]", type: "object[]", description: "Official sources used, with the date we last checked each one." },
      { name: "checkedAt, methodologyVersion, checkVersion", type: "string", description: "When the check ran, and the versions of the scores and rules it used. Keep them with your record." },
      { name: "limits", type: "string", description: "What the check does not cover. Show it wherever you show the result." },
    ],
  },
  {
    method: "GET",
    path: "/api/country-risk/list",
    title: "Country risk list",
    summary:
      "Every profiled jurisdiction with its current rating and sources. V3 and V4 selectors, including 4.1.0, 4.2.0 and 4.3.0, are compatibility aliases for the current calculation, not archived runs. Read methodologyVersion to identify the method. Use ?methodology=v2 for the historical sanctions-weighted compatibility result.",
    example: `curl https://regactions.com/api/country-risk/list \\\n  ${REGISTERED_API_HEADER}`,
    fields: [
      { name: "methodologyVersion", type: "string", description: "Scoring methodology version (current default: \"4.3.0\")." },
      { name: "calculatedAt", type: "string (ISO 8601)", description: "When the response was computed (deterministic at request time)." },
      { name: "count", type: "number", description: "Number of jurisdictions in results." },
      { name: "sources[]", type: "object[]", description: "Per-source provenance: id, name, sourceUrl, scored, cadence, state, effectiveAt, retrievedAt, sha256, note. In the current v4 response FATF listing and geographic sanctions sources have scored=false because they are legal treatment overlays; explicit v2 responses retain historical metadata." },
      { name: "results[].country", type: "object", description: "Country identity: iso2, iso3, name, region, subregion, unMember, aliases[]." },
      { name: "results[].recommendedChecks", type: "object", description: "Guidance, enhanced-check scope with and without the EU list, checklist and policyVersion. A lower score does not relax existing checks." },
      { name: "results[].result", type: "object", description: "Current result: score, band, status, resultKind (complete/provisional/indicative-governance-proxy), confidence, sensitivity, pillars, beneficial ownership, sanctions and FATF overlays, limitingReasons and arithmetic." },
    ],
  },
  {
    method: "GET",
    path: "/api/country-risk/{iso2}",
    title: "Country risk detail",
    summary:
      "The current v4.3 result for a single jurisdiction by ISO 3166-1 alpha-2 code, including recommendedChecks separately from the rating, the four factors for fully scored countries, ownership, legal overlays and evidence. The same compatibility aliases apply as for the list. Add ?methodology=v2 for the historical result.",
    example: `curl https://regactions.com/api/country-risk/GB \\\n  ${REGISTERED_API_HEADER}`,
    fields: [
      { name: "country", type: "object", description: "Country identity (iso2, iso3, name, region, subregion, unMember, aliases[])." },
      { name: "result.score", type: "number | null", description: "Composite 0-10 risk score (higher = higher risk); null when withheld." },
      { name: "result.underlyingScore", type: "number | null", description: "The weighted pillar score before any minimum. Equals result.score unless a minimum applied." },
      { name: "result.minimumScore", type: "object | null", description: "EU high-risk listing: 5.0, or 7.0 with broad US, UK and EU sanctions. For full assessments: 5.0 for specified transfer restrictions; 7.0 when at least two authorities restrict the same financial channel (reserves or specified banks); 8.0 if both channels qualify. FATF increased monitoring: 5.0. FATF call for action: 8.0. Only the highest applies. Has value, applied, reason, sourceUrl and checkedAt. endDatePassed is present when the end date in our record for a counted measure has passed: it names the authorities, and the measure still counts until the official source shows it has ended." },
      { name: "result.band", type: "string", description: "Risk band: low | moderate | high | very-high." },
      { name: "result.status", type: "string", description: "complete | provisional | insufficient-data." },
      { name: "result.confidence", type: "string", description: "Confidence level for the score." },
      { name: "result.pillars", type: "object", description: "effectiveness, safeguards, governance and political stability pillars with score, weight, contribution, coverageStatus and explanation. coverageStatus is available, unavailable or estimated. Estimated means a dependent territory the World Bank does not cover: governance and political stability borrow the weakest figure among the parent country and its territories, estimatedFrom names which one (iso2, name), evidenceCount is 0 and status is provisional." },
      { name: "result.beneficialOwnership", type: "object", description: "FATF IO5, Recommendations 24 and 25 breakout with availability, score and source." },
      { name: "result.overlays", type: "object", description: "FATF listing and sanctions treatment overlays; these do not change the underlying score." },
      { name: "contextualEvidence", type: "object", description: "Unscored context, including the crime exposure rating (High, Medium or not enough information) under fraud-cybercrime." },
      { name: "result.limitingReasons", type: "string[]", description: "Human-readable reasons the score is provisional or capped." },
      { name: "previous", type: "object", description: "Prior methodology (v1) score and band for comparison." },
      { name: "change", type: "object", description: "Points delta and the drivers behind it." },
      { name: "evidence", type: "object", description: "Per-pillar evidence (FATF assessment, WGI dimensions, sanctions coverage)." },
    ],
  },
  {
    method: "GET",
    path: "/api/badge/{iso2}",
    title: "Country risk badge (SVG)",
    summary:
      "An embeddable SVG badge showing the current v4 jurisdiction risk band and 0-10 score, coloured by band. Withheld jurisdictions render a \"Not rated\" variant and unknown codes return a 404 badge. Add ?methodology=v2 for the historical badge.",
    example: "curl https://regactions.com/api/badge/GB.svg",
    fields: [
      { name: "(response body)", type: "image/svg+xml", description: "A self-contained SVG badge, e.g. \"United Kingdom AML risk: Lower (1.9/10)\", sized to its text." },
      { name: "iso2 (path)", type: "string", description: "ISO 3166-1 alpha-2 code, case-insensitive; an optional \".svg\" suffix is stripped." },
      { name: "Content-Type", type: "header", description: "image/svg+xml; charset=utf-8." },
      { name: "Cache-Control", type: "header", description: "public, s-maxage=86400 for rated/withheld badges; shorter for 404 badges." },
    ],
  },
  {
    method: "GET",
    path: "/api/regulatory-signal/list",
    title: "Regulatory ecosystem list",
    summary:
      "Evidence-first ecosystem summaries by jurisdiction. The transparency index is null in this research-only release; authority publication states and RegActions coverage remain separate from Country Risk v3.",
    example: `curl https://regactions.com/api/regulatory-signal/list \\\n  ${REGISTERED_API_HEADER}`,
    fields: [
      { name: "region (query)", type: "string", description: "Optional, any case: Africa, Americas, Asia Pacific, Europe or Middle East. Deprecated: the old value Offshore / IFC still returns the places that used to be in it." },
      { name: "count", type: "number", description: "Number of jurisdictions returned." },
      { name: "rows[].country", type: "object", description: "Jurisdiction identity and region." },
      { name: "rows[].ecosystem", type: "object", description: "Mapped authority count, mandate-family counts and research depth." },
      { name: "rows[].evidenceDisposition", type: "object", description: "Explicit local, parent-context, structural or unobservable evidence state." },
      { name: "rows[].regActionsCoverage", type: "object", description: "Live/pipeline coverage and neutral observed activity fields." },
      { name: "rows[].transparencyIndex", type: "null", description: "Intentionally null pending source qualification and shadow calibration." },
    ],
  },
  {
    method: "GET",
    path: "/api/regulatory-signal/{iso2}",
    title: "Regulatory ecosystem detail",
    summary:
      "Official authority mandates, source-access states, publication candidates and RegActions coverage for one jurisdiction. Reachability is evidence state, not a regulator-quality judgement.",
    example: `curl https://regactions.com/api/regulatory-signal/VE \\\n  ${REGISTERED_API_HEADER}`,
    fields: [
      { name: "country", type: "object", description: "Jurisdiction identity, region and parent context." },
      { name: "ecosystem.authorities[]", type: "object[]", description: "Authority name, official site, mandate roles, access state and publication candidate." },
      { name: "regActionsCoverage", type: "object", description: "Live/pipeline feed state, observed records and latest observed action." },
      { name: "activitySignal", type: "object", description: "Neutral observed/no-recent/not-assessed label; never a country-risk input." },
      { name: "transparencyIndex", type: "null", description: "No index is published in Phase 1." },
    ],
  },
  {
    method: "GET",
    path: "/api/regulatory-signal/evidence/{iso2}",
    title: "Regulatory ecosystem evidence export",
    summary:
      "Download the same source-backed ecosystem evidence as JSON, CSV or PDF using ?format=json|csv|pdf. The export preserves explicit unavailable and challenge-protected states.",
    example: `curl -OJ 'https://regactions.com/api/regulatory-signal/evidence/VE?format=pdf' \\\n  ${REGISTERED_API_HEADER}`,
    fields: [
      { name: "format=json", type: "application/json", description: "Full evidence object with authorities, sources, limitations and null transparency index." },
      { name: "format=csv", type: "text/csv", description: "One row per mapped authority with role and access-state provenance." },
      { name: "format=pdf", type: "application/pdf", description: "Human-readable evidence pack for board or audit working papers." },
    ],
  },
  {
    method: "GET",
    path: "/api/unified/search",
    title: "Enforcement search",
    summary:
      `Search the global enforcement dataset across ${REGULATOR_COUNT} configured live regulators. Supports query and filter params: q, regulator, country, year, month, minAmount, maxAmount, breachCategory, sector, currency, firmName, limit, offset.`,
    example: `curl 'https://regactions.com/api/unified/search?q=aml&limit=5' \\\n  ${REGISTERED_API_HEADER}`,
    fields: [
      { name: "results[].id", type: "string (uuid)", description: "Stable record id." },
      { name: "results[].regulator", type: "string", description: "Regulator code (e.g. FCA, CMVM)." },
      { name: "results[].regulator_full_name", type: "string", description: "Full regulator name." },
      { name: "results[].country_code", type: "string", description: "ISO 3166-1 alpha-2 country of the regulator." },
      { name: "results[].firm_individual", type: "string", description: "Sanctioned firm or individual." },
      { name: "results[].amount_gbp", type: "number | null", description: "Penalty in GBP (null when not disclosed / not applicable)." },
      { name: "results[].currency", type: "string", description: "Original penalty currency." },
      { name: "results[].date_issued", type: "string (ISO 8601)", description: "Date the action was issued." },
      { name: "results[].breach_categories", type: "string[]", description: "Normalised breach category tags (e.g. AML, DISCLOSURE)." },
      { name: "results[].source_url", type: "string", description: "Link to the official regulator notice." },
      { name: "pagination", type: "object", description: "total, limit, offset, hasMore, pages, currentPage." },
      { name: "filters", type: "object", description: "Echo of the filters applied to this response." },
    ],
  },
];
