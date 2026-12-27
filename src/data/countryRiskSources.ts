import { FATF_RATINGS_MAXIMUM_AGE_DAYS, regionalCheckFor, regionalChecksRunning } from "./fatfRegionalChecks.js";
import { FATF_ASSESSMENT_SUPPLEMENT, FATF_RERATINGS } from "./fatfAssessmentSupplement.js";
import { CPI_SOURCE, CPI_YEAR } from "./cpiData.js";
import { FATF_LAST_PLENARY, FATF_LIST_SHA256, FATF_SOURCE_URL, FATF_VERIFIED_AT, FATF_VERIFIED_SOURCE_URL, FATF_NEXT_PLENARY_START } from "./fatfStatus.js";
import {
  FATF_ASSESSMENT_EFFECTIVE_AT,
  FATF_ASSESSMENT_RETRIEVED_AT,
  FATF_ASSESSMENT_SOURCE,
  FATF_ASSESSMENT_SHA256,
} from "./fatfAssessmentData.js";
import { GOVERNANCE_RETRIEVED_AT, GOVERNANCE_SHA256, GOVERNANCE_SOURCE, GOVERNANCE_VINTAGE } from "./governanceData.js";
import { SANCTIONS_APPROVED_SNAPSHOT } from "./sanctionsApprovedData.js";
import {
  SANCTIONS_CANDIDATE_COUNTRY_COUNT,
  SANCTIONS_CATALOGUE_REVIEWED_AS_OF,
  SANCTIONS_REGIME_CANDIDATES,
} from "./sanctionsRegimeCandidates.js";

export type CountryRiskSourceState = "current" | "stale" | "review-required" | "unavailable";

const listNames = (names: string[]) => new Intl.ListFormat("en-GB").format(names);

export interface CountryRiskSourceStatus {
  /** Out of date as a whole, but still checked weekly for some countries. */
  partlyCurrent?: boolean;
  id: "fatf-lists" | "fatf-assessments" | "world-bank-wgi" | "sanctions-regimes" | "transparency-cpi";
  name: string;
  sourceUrl: string;
  scored: boolean;
  cadence: "daily" | "weekly" | "monthly" | "annual";
  state: CountryRiskSourceState;
  effectiveAt: string | null;
  retrievedAt: string | null;
  sha256: string | null;
  note: string;
}

export type CountryRiskSourceMethodology = "v2" | "v3";

const COUNTRY_RISK_SOURCE_BASE: CountryRiskSourceStatus[] = [
  {
    id: "fatf-lists",
    name: "FATF monitored jurisdictions",
    sourceUrl: FATF_SOURCE_URL,
    scored: true,
    cadence: "weekly",
    state: "current",
    effectiveAt: FATF_LAST_PLENARY,
    retrievedAt: FATF_VERIFIED_AT,
    sha256: FATF_LIST_SHA256,
    note: `The FATF black and grey lists were checked on ${FATF_VERIFIED_AT} against FinCEN's public post-plenary release (${FATF_VERIFIED_SOURCE_URL}); detected status changes fail closed until the versioned evidence snapshot is regenerated.`,
  },
  {
    id: "fatf-assessments",
    name: "FATF consolidated assessment ratings",
    sourceUrl: FATF_ASSESSMENT_SOURCE,
    scored: true,
    cadence: "monthly",
    state: FATF_ASSESSMENT_RETRIEVED_AT ? "current" : "unavailable",
    effectiveAt: FATF_ASSESSMENT_EFFECTIVE_AT,
    retrievedAt: FATF_ASSESSMENT_RETRIEVED_AT,
    sha256: FATF_ASSESSMENT_SHA256,
    note: FATF_ASSESSMENT_RETRIEVED_AT
      ? `Official 2013 and 2022 methodology workbooks passed schema and coverage validation. Newer evaluations of ${listNames(FATF_ASSESSMENT_SUPPLEMENT.map(({ record }) => record.country))}, and upgraded ratings for ${listNames(FATF_RERATINGS.map(({ country }) => country))}, are taken from the published reports until the workbooks include them.`
      : "Official binary download is challenge-protected; an approved workbook must be supplied to the fail-closed importer.",
  },
  {
    id: "world-bank-wgi",
    name: "World Bank Worldwide Governance Indicators",
    sourceUrl: GOVERNANCE_SOURCE,
    scored: true,
    cadence: "annual",
    state: Number(GOVERNANCE_VINTAGE) >= 2024 ? "current" : "stale",
    effectiveAt: GOVERNANCE_VINTAGE,
    retrievedAt: GOVERNANCE_RETRIEVED_AT,
    sha256: GOVERNANCE_SHA256,
    note: Number(GOVERNANCE_VINTAGE) >= 2024
      ? "The checked-in WGI 2024 snapshot passed coverage validation."
      : "The checked-in snapshot is stale until the WGI 2024 revision is ingested and validated.",
  },
  {
    id: "sanctions-regimes",
    name: "UN, UK, EU and US geographic sanctions regimes",
    sourceUrl: "https://scsanctions.un.org/resources/xml/en/name/consolidated.xml",
    scored: true,
    cadence: "daily",
    state: SANCTIONS_APPROVED_SNAPSHOT.coverageComplete ? "current" : "review-required",
    effectiveAt: SANCTIONS_APPROVED_SNAPSHOT.effectiveAt ?? SANCTIONS_CATALOGUE_REVIEWED_AS_OF,
    retrievedAt: SANCTIONS_APPROVED_SNAPSHOT.generatedAt ?? SANCTIONS_CATALOGUE_REVIEWED_AS_OF,
    sha256: SANCTIONS_APPROVED_SNAPSHOT.sha256,
    note: SANCTIONS_APPROVED_SNAPSHOT.coverageComplete
      ? `Deterministically promoted snapshot ${SANCTIONS_APPROVED_SNAPSHOT.version} contains ${SANCTIONS_APPROVED_SNAPSHOT.approvedCount} direct classifications across ${SANCTIONS_APPROVED_SNAPSHOT.countryCount} countries; rejected candidates remain in the promotion hash. External validation status: ${SANCTIONS_APPROVED_SNAPSHOT.externalValidation}.`
      : `Official catalogues cover ${SANCTIONS_REGIME_CANDIDATES.length} candidate regime-country records across ${SANCTIONS_CANDIDATE_COUNTRY_COUNT} countries. Until deterministic country-nexus, tier and full-catalogue decisions are complete, absence remains unknown in v2.`,
  },
  {
    id: "transparency-cpi",
    name: "Transparency International Corruption Perceptions Index",
    sourceUrl: CPI_SOURCE,
    scored: false,
    cadence: "annual",
    state: Number(CPI_YEAR) >= 2025 ? "current" : "stale",
    effectiveAt: CPI_YEAR,
    retrievedAt: null,
    sha256: null,
    note: "Displayed unchanged and used for divergence validation only under CC BY-ND 4.0.",
  },
];

const MAX_AGE_DAYS: Partial<Record<CountryRiskSourceStatus["id"], number>> = {
  "fatf-lists": 14,
  "fatf-assessments": FATF_RATINGS_MAXIMUM_AGE_DAYS,
  "world-bank-wgi": 400,
  // Structural discovery runs daily, while a content-addressed score snapshot
  // is regenerated weekly when the four catalogues remain stable.
  "sanctions-regimes": 8,
};

/**
 * FATF only changes its lists at a plenary. Once we hold the latest plenary's lists and checked them after it happened,
 * they stay current until the next scheduled plenary plus this grace, which covers the weeks before FinCEN publishes.
 */
export const FATF_PLENARY_GRACE_WEEKS = 8;

export function fatfListsCurrentBetweenPlenaries(retrievedAt: string, asOf: Date): boolean {
  const checked = new Date(retrievedAt).getTime();
  const lastPlenary = new Date(FATF_LAST_PLENARY).getTime();
  const nextStart = new Date(FATF_NEXT_PLENARY_START).getTime();
  if ([checked, lastPlenary, nextStart].some(Number.isNaN)) return false;
  const staleFrom = nextStart + FATF_PLENARY_GRACE_WEEKS * 7 * 86_400_000;
  return checked >= lastPlenary && asOf.getTime() <= staleFrom;
}

export function countryRiskSourcesAsOf(asOf: Date): CountryRiskSourceStatus[] {
  return COUNTRY_RISK_SOURCE_BASE.map((source) => {
    const maximumAge = MAX_AGE_DAYS[source.id];
    if (source.id === "fatf-lists" && source.state === "current" && source.retrievedAt && fatfListsCurrentBetweenPlenaries(source.retrievedAt, asOf)) {
      return { ...source };
    }
    if (source.state !== "current" || maximumAge === undefined || !source.retrievedAt) return { ...source };
    const retrievedAt = new Date(source.retrievedAt);
    const ageDays = (asOf.getTime() - retrievedAt.getTime()) / 86_400_000;
    if (Number.isNaN(retrievedAt.getTime()) || ageDays < -1 || ageDays > maximumAge) {
      return {
        ...source,
        state: "stale" as const,
        ...(source.id === "fatf-assessments" && regionalChecksRunning(asOf) ? { partlyCurrent: true } : {}),
        note: `${source.note} Freshness warning: last retrieval is outside the ${maximumAge}-day operational threshold.`,
      };
    }
    return { ...source };
  });
}

/**
 * Return source metadata for a published methodology. The registry retains
 * the historical v2 classification, while v3 treats FATF listing status and
 * geographic sanctions as legal treatment overlays rather than numeric score
 * inputs. The v3 ICRG exception is explicit: a FATF public determination can
 * substitute for missing FATF pillars only where no mutual evaluation exists.
 * Keeping the transformation at the response boundary preserves the explicit
 * v2 API contract without mislabelling current v3 evidence.
 */
export function countryRiskSourcesForMethodology(
  methodology: CountryRiskSourceMethodology,
  asOf = new Date(),
): CountryRiskSourceStatus[] {
  const sources = countryRiskSourcesAsOf(asOf);
  if (methodology === "v2") return sources;
  return sources.map((source) => {
    if (source.id === "sanctions-regimes") {
      return {
        ...source,
        scored: false,
        note: `${source.note} In v3 sanctions are shown separately and are not a scored pillar. They matter to the number in one case: a country on the EU high-risk list that is also under broad US, UK and EU sanctions has a minimum score of 7.0.`,
      };
    }
    if (source.id !== "fatf-lists") return source;
    return {
      ...source,
      scored: false,
      note: `${source.note} In v3 this source is normally a legal/regulatory overlay and does not contribute to the numeric country-risk score; a public FATF listing is used as a labelled substitute only where no mutual evaluation exists.`,
    };
  });
}

export const COUNTRY_RISK_SOURCES: CountryRiskSourceStatus[] = countryRiskSourcesAsOf(new Date());

export function countryRiskSourceStatus(id: CountryRiskSourceStatus["id"], asOf = new Date()): CountryRiskSourceStatus {
  const source = countryRiskSourcesAsOf(asOf).find((item) => item.id === id);
  if (!source) throw new Error(`Unknown country-risk source: ${id}`);
  return source;
}

/**
 * FATF ratings state for one country. When the workbook is out of date, a
 * country stays current only if every body that publishes its reports was
 * checked recently and had nothing new.
 */
export function fatfAssessmentStateFor(iso2: string, asOf = new Date()): CountryRiskSourceState {
  const { state } = countryRiskSourceStatus("fatf-assessments", asOf);
  return state === "stale" && regionalCheckFor(iso2, asOf) ? "current" : state;
}
