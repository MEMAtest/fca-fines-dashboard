import type { VercelRequest, VercelResponse } from "@vercel/node";
import { getCountryByIso2 } from "../../src/data/countries.js";
import { countryRecommendedChecks } from "../../src/data/countryRecommendedChecks.js";
import { fatfReratingFor, fatfSupplementFor } from "../../src/data/fatfAssessmentSupplement.js";
import { getFatfAssessment, FATF_ASSESSMENT_EFFECTIVE_AT, FATF_ASSESSMENT_RETRIEVED_AT, FATF_ASSESSMENT_SHA256, FATF_ASSESSMENT_SOURCE } from "../../src/data/fatfAssessmentData.js";
import { getCurrentFatfAssessment } from "../../src/data/fatfAssessmentV4.js";
import { getFatfStatus, FATF_LIST_SHA256, FATF_SOURCE_URL, FATF_VERIFIED_AT } from "../../src/data/fatfStatus.js";
import { getGovernanceDimensions, GOVERNANCE_LICENCE, GOVERNANCE_RETRIEVED_AT, GOVERNANCE_SHA256, GOVERNANCE_SOURCE, GOVERNANCE_VINTAGE } from "../../src/data/governanceData.js";
import { getCurrentGovernanceDimensions } from "../../src/data/governanceV4.js";
import { computeCountryRiskV2, COUNTRY_RISK_METHODOLOGY_VERSION, fatfAssessmentRisk } from "../../src/data/countryRiskV2.js";
import { computeCountryRiskV3 } from "../../src/data/countryRiskV3.js";
import { resolveCountryRiskMethodology, CURRENT_COUNTRY_RISK_METHODOLOGY_VERSION } from "../../src/data/countryRiskMethodology.js";
import { getCpi, CPI_LICENCE, CPI_SOURCE, CPI_YEAR } from "../../src/data/cpiData.js";
import { computeCountryRiskScore } from "../../src/data/countryRiskScore.js";
import { countryRiskSourcesForMethodology } from "../../src/data/countryRiskSources.js";
import { buildCountryRiskPublicSurface } from "../../src/data/countryRiskSurface.js";
import { getSanctionsRegimeCandidates } from "../../src/data/sanctionsRegimeCandidates.js";
import {
  getApprovedSanctions,
  getApprovedSanctionsCoverage,
  SANCTIONS_APPROVED_SNAPSHOT,
} from "../../src/data/sanctionsApprovedData.js";
import { getSqlClient } from "../../server/db.js";
import { buildCountryRiskContext } from "../../src/data/countryRiskContext.js";
import { authoriseDeveloperApiRequest, setDeveloperApiCache } from "../../server/services/developerApiAccess.js";

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== "GET") return res.status(405).json({ error: "Method not allowed" });
  const access = await authoriseDeveloperApiRequest(req, res, "/api/country-risk/{iso2}");
  if (!access) return;
  setDeveloperApiCache(res, access);
  const iso2 = String(req.query.iso2 ?? "").toUpperCase();
  const requested = req.query.methodology == null ? null : String(req.query.methodology);
  let methodology: "v2" | "v3";
  try {
    methodology = resolveCountryRiskMethodology(requested);
  } catch {
    return res.status(400).json({ error: `Unsupported methodology: ${requested}` });
  }
  const country = getCountryByIso2(iso2);
  if (!country) return res.status(404).json({ error: "Country not found" });
  const asOf = new Date();
  if (methodology === "v3") {
    const result = computeCountryRiskV3(iso2, { asOf });
    const sources = countryRiskSourcesForMethodology("v3", asOf, iso2);
    const fatf = getFatfStatus(iso2);
    const sanctions = getApprovedSanctions(iso2);
    let history: Array<Record<string, unknown>> = [];
    try {
      const sql = getSqlClient();
      history = await sql(
        `SELECT sr.id AS score_run_id, sr.run_hash, sr.completed_at,
                sr.input_source_runs->>'publishedDate' AS published_date,
                s.score, s.band, s.publication_status, s.confidence, s.arithmetic
         FROM country_risk_scores s
         JOIN country_risk_score_runs sr ON sr.id = s.score_run_id
         WHERE s.iso2 = $1 AND sr.methodology_version = $2
           AND sr.status = 'succeeded' AND sr.completed_at IS NOT NULL
         ORDER BY sr.completed_at DESC, sr.id DESC LIMIT 12`,
        [iso2, result.methodologyVersion],
      );
    } catch (error) {
      console.warn("Current country-risk score history unavailable", error instanceof Error ? error.message : error);
    }
    return res.status(200).json({
      country,
      result,
      recommendedChecks: countryRecommendedChecks(country, asOf),
      history,
      methodologyVersion: CURRENT_COUNTRY_RISK_METHODOLOGY_VERSION,
      sources,
      evidence: {
        beneficialOwnership: result.beneficialOwnership,
        overlays: result.overlays,
        fatf: fatf ?? null,
        // The website uses the headline and dated history, not the download feed.
        ...(access.mode === "registered" ? {
          fatfAssessment: getCurrentFatfAssessment(iso2) ?? null,
          governance: getCurrentGovernanceDimensions(iso2) ?? null,
        } : {}),
        sanctions: sanctions?.programs ?? [],
      },
      context: { transparencyInternationalCpi: getCpi(iso2) ?? null, scored: false },
      contextualEvidence: buildCountryRiskContext(iso2),
    });
  }
  const result = computeCountryRiskV2(iso2, { asOf });
  const previous = computeCountryRiskScore(iso2);
  const previousScore = previous.hasGovernance ? previous.score : null;
  const assessment = getFatfAssessment(iso2);
  const assessmentReport = fatfSupplementFor(assessment);
  const rerating = fatfReratingFor(assessment);
  const fatf = getFatfStatus(iso2);
  const governance = getGovernanceDimensions(iso2);
  const sanctions = getApprovedSanctions(iso2);
  const sanctionsCoverage = getApprovedSanctionsCoverage(iso2);
  const sanctionsCandidates = getSanctionsRegimeCandidates(iso2);
  const appliedFloors = result.floors.filter((floor) => floor.applied);
  const sources = countryRiskSourcesForMethodology("v2", asOf);
  const surface = buildCountryRiskPublicSurface(iso2, asOf);
  let persistedHistory: Array<Record<string, unknown>> = [];
  try {
    const sql = getSqlClient();
    persistedHistory = await sql(
      `SELECT sr.id AS score_run_id,
              sr.run_hash,
              sr.completed_at,
              s.score,
              s.band,
              s.publication_status,
              s.confidence,
              s.arithmetic
       FROM country_risk_scores s
       JOIN country_risk_score_runs sr ON sr.id = s.score_run_id
       WHERE s.iso2 = $1 AND sr.methodology_version = $2
       ORDER BY sr.completed_at DESC, sr.id DESC
       LIMIT 12`,
      [iso2, COUNTRY_RISK_METHODOLOGY_VERSION],
    );
  } catch (error) {
    console.warn("Country-risk score history unavailable", error instanceof Error ? error.message : error);
  }
  const currentPersisted = persistedHistory[0] ?? null;
  const persistedScore = currentPersisted?.score == null ? null : Number(currentPersisted.score);
  const currentMatchesPersisted = Boolean(currentPersisted)
    && persistedScore === result.score
    && currentPersisted?.band === result.band
    && currentPersisted?.publication_status === result.status
    && currentPersisted?.confidence === result.confidence
    && currentPersisted?.arithmetic === result.arithmetic;
  return res.status(200).json({
    country,
    result,
    surface,
    previous: {
      methodologyVersion: "1.0.0",
      score: previousScore,
      band: previous.hasGovernance ? previous.band : null,
      status: previous.hasGovernance ? "rated" : "insufficient-data",
    },
    change: result.score === null || previousScore === null ? null : {
      points: Math.round((result.score - previousScore) * 10) / 10,
      explanation: appliedFloors.length
        ? `The weighted v2 score was raised by ${appliedFloors.map((floor) => `${floor.reason} (${floor.minimum})`).join(", ")}.`
        : "No regulatory floor raised the weighted v2 score; any unavailable pillar is explicitly excluded and the available weights are renormalised.",
      drivers: {
        weightedBeforeFloors: result.preFloorScore,
        floors: result.floors,
        bandAdjustment: result.bandAdjustment,
        unavailablePillars: Object.entries(result.pillars)
          .filter(([, pillar]) => pillar.coverageStatus === "unavailable")
          .map(([pillar]) => pillar),
      },
    },
    calculationContext: {
      asOf: result.asOf,
      methodologyVersion: COUNTRY_RISK_METHODOLOGY_VERSION,
      persistedScoreRunId: currentPersisted?.score_run_id ?? null,
      runHash: currentPersisted?.run_hash ?? null,
      matchesRequestTimeCalculation: currentMatchesPersisted,
      note: currentMatchesPersisted
        ? "The request-time calculation matches an immutable persisted v2 score-run lineage."
        : currentPersisted
          ? "The request-time inputs differ from the latest persisted run; publication should remain fail-closed until a new run is persisted."
          : "This API response is calculated deterministically at request time; persisted history is temporarily unavailable.",
    },
    history: persistedHistory,
    evidence: {
      aml: {
        coverageStatus: result.pillars.aml.coverageStatus,
        sourceState: result.pillars.aml.sourceState,
        listing: fatf ?? null,
        assessment: assessment ? {
          country: assessment.country,
          methodology: assessment.methodology,
          assessmentDate: assessment.assessmentDate ?? null,
          ratingsDate: assessment.ratingsDate ?? null,
          dateSemantics: assessmentReport
            ? "assessmentDate and ratingsDate are the month the evaluation report was published; no legal adoption date is inferred."
            : "assessmentDate and ratingsDate are the fields published in the consolidated FATF workbook; no legal adoption date is inferred.",
          effectiveness: assessment.effectiveness,
          technicalCompliance: assessment.technicalCompliance,
          technicalNotApplicable: assessment.technicalNotApplicable ?? [],
          calculatedComponents: fatfAssessmentRisk(assessment),
        } : null,
        source: {
          url: assessmentReport?.sourceUrl ?? FATF_ASSESSMENT_SOURCE,
          effectiveAt: assessmentReport?.publishedAt ?? FATF_ASSESSMENT_EFFECTIVE_AT,
          retrievedAt: assessmentReport?.addedAt ?? FATF_ASSESSMENT_RETRIEVED_AT,
          sha256: assessmentReport?.sha256 ?? FATF_ASSESSMENT_SHA256,
        },
        // Recommendations raised by a follow-up report newer than the workbook; ratingsDate is that report's.
        followUp: rerating ? {
          url: rerating.sourceUrl,
          publishedAt: rerating.publishedAt,
          retrievedAt: rerating.addedAt,
          sha256: rerating.sha256,
          changedRatings: rerating.reratings,
        } : null,
        listingSource: {
          url: FATF_SOURCE_URL,
          verifiedAt: FATF_VERIFIED_AT,
          sha256: FATF_LIST_SHA256,
          state: sources.find((source) => source.id === "fatf-lists")?.state ?? "unavailable",
        },
      },
      governance: {
        coverageStatus: result.pillars.governance.coverageStatus,
        sourceState: result.pillars.governance.sourceState,
        dimensions: governance ?? null,
        formula: "For each of cc, rl, rq, ge, pv and va: (100 - percentile) / 10; then equal-weight the six results.",
        source: {
          url: GOVERNANCE_SOURCE,
          vintage: GOVERNANCE_VINTAGE,
          retrievedAt: GOVERNANCE_RETRIEVED_AT,
          sha256: GOVERNANCE_SHA256,
          licence: GOVERNANCE_LICENCE,
        },
      },
      sanctions: {
        coverageStatus: result.pillars.sanctions.coverageStatus,
        sourceState: result.pillars.sanctions.sourceState,
        approvedSnapshot: SANCTIONS_APPROVED_SNAPSHOT,
        approvedPrograms: sanctions?.programs ?? [],
        imposerCoverage: sanctionsCoverage,
        catalogueCandidates: sanctionsCandidates,
        pendingCandidates: SANCTIONS_APPROVED_SNAPSHOT.coverageComplete ? [] : sanctionsCandidates,
        formula: "70% of the highest imposer score plus 30% of the mean across OFAC, UK, EU and UN; an absent programme can score zero only after complete catalogue approval.",
      },
    },
    context: {
      transparencyInternationalCpi: getCpi(iso2) ?? null,
      cpiYear: CPI_YEAR,
      cpiSource: CPI_SOURCE,
      cpiLicence: CPI_LICENCE,
      scored: false,
    },
    contextualEvidence: buildCountryRiskContext(iso2),
    methodologyVersion: COUNTRY_RISK_METHODOLOGY_VERSION,
    sources,
    sanctionsEvidenceCandidates: sanctionsCandidates,
  });
}
