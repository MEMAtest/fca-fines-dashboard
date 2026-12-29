import { getRegulatorCoverage } from "../data/regulatorCoverage.js";
import type { FineRecord } from "../types.js";

export type SourceLinkStatus =
  | "verified_detail"
  | "verified_publication"
  | "official_unverified"
  | "listing_only"
  | "missing";

export interface SourceLinkRecord {
  regulator: string;
  final_notice_url?: string | null;
  source_url?: string | null;
  listing_url?: string | null;
  detail_url?: string | null;
  official_publication_url?: string | null;
  source_link_status?: SourceLinkStatus | null;
  source_link_label?: string | null;
  source_http_status?: number | null;
}

const FINRA_PORTAL = "https://data-portal.finra.org/fda_documents/";

export function currentNoticeUrl<T>(url: T): T | string {
  // FINRA's data portal now refuses most letters; its main site serves all of them.
  if (typeof url === "string" && url.startsWith(FINRA_PORTAL))
    return "https://www.finra.org/sites/default/files/fda_documents/" + url.slice(FINRA_PORTAL.length);
  return url === "https://www.jerseyfsc.org/news-and-events/jfsc-enforces-first-financial-penalty-on-local-firm/"
    ? "https://www.jerseyfsc.org/news-and-events/sanne-fiduciary-services-limited-sfsl/"
    : url;
}

function normalizeUrl(url: string | null | undefined) {
  const trimmed = url?.trim();
  if (!trimmed || !/^https?:\/\//i.test(trimmed) || !URL.canParse(trimmed)) {
    return null;
  }
  // Replace the legacy Sanne news link with the JFSC's case-specific statement.
  // This does not change the persisted assessment or verification status.
  return currentNoticeUrl(trimmed);
}

/** Folder names regulators use for a list. The list is the folder's own page; a page inside it is a case. */
const LISTING_PAGE_NAMES = new Set([
  "register",
  "sanctions-and-enforcement",
  "enforcement-actions",
  "enforcement-actions-taken",
  "enforcementdecisions",
  "enforcement-committee-news-releases",
]);

function isLikelyListingPage(url: string) {
  const path = new URL(url).pathname.toLowerCase().replace(/\/+$/, "");
  const page = path.slice(path.lastIndexOf("/") + 1).replace(/\.(?:html?|aspx?|php)$/, "");
  return LISTING_PAGE_NAMES.has(page) || [
    "/registers/",
    "/registrosanciones/",
    "/sector-information/enforcement/",
    "/massnahmen_sanktionen_node",
  ].some((segment) => `${path}/`.includes(segment));
}

function isSyntheticCnmvDetail(url: string) {
  return /cnmv\.es\/portal\/consultas\/registrosanciones\/s\/\d{4}\//i.test(
    url,
  );
}

function normalizeRegulator(regulator: string | null | undefined) {
  return regulator?.toUpperCase().trim() || "";
}

function getPreferredOfficialLink(
  record: Pick<
    SourceLinkRecord,
    "detail_url" | "official_publication_url" | "final_notice_url"
  >,
) {
  return (
    normalizeUrl(record.detail_url) ||
    normalizeUrl(record.official_publication_url) ||
    normalizeUrl(record.final_notice_url)
  );
}

export function deriveSourceLinkStatus(
  regulator: string,
  noticeUrl: string | null | undefined,
  sourceUrl: string | null | undefined,
): SourceLinkStatus {
  const normalizedRegulator = normalizeRegulator(regulator);
  const detail = normalizeUrl(noticeUrl);
  const listing = normalizeUrl(sourceUrl);

  if (!detail && !listing) {
    return "missing";
  }

  if (!detail) {
    return listing ? "listing_only" : "missing";
  }

  if (listing && detail === listing) {
    return "listing_only";
  }

  if (normalizedRegulator === "CNMV" && isSyntheticCnmvDetail(detail)) {
    return listing ? "listing_only" : "missing";
  }

  if (isLikelyListingPage(detail)) {
    return listing ? "listing_only" : "missing";
  }

  // URL shape alone cannot prove that a case source is reachable or current.
  // Verified states are reserved for persisted source assessments.
  return "official_unverified";
}

export function getRecordSourceStatus(
  record: SourceLinkRecord,
): SourceLinkStatus {
  return (
    record.source_link_status ||
    deriveSourceLinkStatus(
      record.regulator,
      getPreferredOfficialLink(record),
      record.listing_url || record.source_url,
    )
  );
}

/** The regulator's site said this page does not exist the last time we looked. */
export function isDeadSource(record: Pick<SourceLinkRecord, "source_link_status" | "source_http_status">) {
  return record.source_link_status === "official_unverified" && [404, 410].includes(Number(record.source_http_status));
}

/**
 * These regulators take a notice down about five years after publishing it, so an old one that is gone has been
 * deleted, not moved. Each was checked on 29 Dec 2026: the dead notices are the ones past five years, the newer ones open.
 * BaFin says German law requires it. Do not add one without looking at its own dates.
 */
const REMOVES_OLD_NOTICES = new Set(["BAFIN", "BDI", "CSSF", "FMAAT", "IOMFSA"]);

export function isRetiredNotice(
  record: Pick<SourceLinkRecord, "regulator" | "source_link_status" | "source_http_status">,
  dateIssued: string | null | undefined,
  now = new Date(),
) {
  if (!dateIssued || !isDeadSource(record) || !REMOVES_OLD_NOTICES.has(record.regulator.toUpperCase())) return false;
  const limit = new Date(now);
  limit.setUTCFullYear(limit.getUTCFullYear() - 5);
  return new Date(dateIssued) <= limit;
}

export function getBestRecordSourceUrl(record: SourceLinkRecord) {
  const status = getRecordSourceStatus(record);
  if (isDeadSource(record)) return null;
  if (status === "listing_only" || status === "missing") {
    return null;
  }

  if (status === "verified_publication") {
    return (
      normalizeUrl(record.official_publication_url) ||
      normalizeUrl(record.detail_url) ||
      normalizeUrl(record.final_notice_url)
    );
  }

  return getPreferredOfficialLink(record);
}

export function hasVerifiedRecordSource(record: SourceLinkRecord) {
  const status = getRecordSourceStatus(record);
  return (
    (status === "verified_detail" || status === "verified_publication") &&
    Boolean(getBestRecordSourceUrl(record))
  );
}

export function getRecordListingUrl(
  record: Omit<SourceLinkRecord, "source_link_label">,
) {
  const sources = getRegulatorCoverage(record.regulator)?.officialSources ?? [];
  // When a site is rebuilt, the list stored with the case has usually gone too, so use the page we keep up to date.
  if (isDeadSource(record)) {
    return sources.find((source) => !/\.pdf|format=json/i.test(source.url))?.url ?? null;
  }
  const directListing =
    normalizeUrl(record.listing_url) || normalizeUrl(record.source_url);
  if (directListing) {
    return directListing;
  }
  return sources[0]?.url ?? null;
}

export function getRecordSourceLabel(record: SourceLinkRecord) {
  if (record.source_link_label) {
    return record.source_link_label;
  }

  return getRecordSourceStatus(record) === "verified_publication"
    ? "View publication"
    : getRecordSourceStatus(record) === "official_unverified"
      ? "Open official source"
      : "View notice";
}
