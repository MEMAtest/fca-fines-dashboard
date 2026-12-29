import type { Sql } from "postgres";
import {
  deriveAssessmentDecision,
  persistAssessment,
  type SourceCandidate,
  type SourceCheckResult,
} from "../../check-regulatory-source-evidence.js";
import { deriveSourceLinkStatus } from "../../../src/utils/sourceLinks.js";

/**
 * Some regulators refuse the link checker but not the scraper. A notice that the regulator's own page links beside
 * the party's name, read in this run, is confirmed by the regulator. Pass only addresses just read from its site.
 * The next check falls a month later, and each run moves it on, so the checker does not undo it.
 */
export async function confirmListedNotices(
  sql: Sql,
  regulator: string,
  noticeUrls: Array<string | null | undefined>,
  save: typeof persistAssessment = persistAssessment,
) {
  let confirmed = 0;
  for (const url of new Set(noticeUrls)) {
    if (!url) continue;
    const kind = deriveSourceLinkStatus(regulator, url, null);
    if (kind === "missing" || kind === "listing_only") continue;
    const [stored] = await sql<SourceCandidate[]>`
      SELECT address.evidence_url, ${url}::text AS raw_url, ${regulator}::text AS regulator,
        assessment.content_hash AS previous_content_hash, assessment.last_successful_content_hash,
        assessment.last_verified_at::text, assessment.consecutive_failures,
        assessment.first_failure_at::text, assessment.review_status
      FROM (SELECT public.normalise_regulatory_evidence_url(${url}::text) AS evidence_url) AS address
      LEFT JOIN public.regulatory_source_assessments AS assessment
        ON assessment.regulator = ${regulator} AND assessment.evidence_url = address.evidence_url`;
    const result: SourceCheckResult = {
      status: /\.(?:pdf|docx?)(?:$|[?#])/i.test(url) ? "verified_publication" : "verified_detail",
      resolvedUrl: url,
      httpStatus: null, // the notice itself was not opened by the checker
      officialDomainMatch: true,
      contentHash: null,
      errorMessage: null,
    };
    await save(sql, stored, result, deriveAssessmentDecision(stored, result));
    confirmed += 1;
  }
  return confirmed;
}
