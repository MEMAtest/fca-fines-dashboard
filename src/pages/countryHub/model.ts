import { countrySlug, getCountryByIso2, getCountryBySlug } from "../../data/countries.js";
import { getNarrative } from "../../data/countryNarratives.js";
import { officialListNames, officialListsFor } from "../../data/officialLists.js";
import { ruleFacts as factsFor } from "../../data/ruleFacts.js";
import { isEuTaxListed } from "../../data/euTaxList.js";
import { isEuHighRiskListed } from "../../data/euHighRiskList.js";
import { bandRiskLabel } from "../../components/risk/riskBands.js";
import { countryTreatmentPolicy } from "../../data/countryTreatmentPolicy.js";
import { currentBandFor } from "../../data/countryRiskV3.js";
import type { Position } from "./treatmentPlan.js";
import { getEgmontMember } from "../../data/egmontMembership.js";
import { getFatfAssessmentLink } from "../../data/fatfAssessmentLinks.js";
import { beneficialOwnershipRegisterRisk } from "../../data/beneficialOwnershipRegisters.js";
import { BO_REGISTERS_REVIEWED, getBoRegister, boRegisterSignal } from "../../data/boRegisters.js";
import { FATF_VERIFIED_AT, FATF_NEXT_PLENARY, FATF_NEXT_PLENARY_START, FATF_NEXT_PLENARY_START_CONFIRMED } from "../../data/fatfStatus.js";
import { FATF_ASSESSMENT_EFFECTIVE_AT } from "../../data/fatfAssessmentData.js";
import { snapshotSeries } from "../../data/scoreMovers.js";
import { SANCTIONS_APPROVED_SNAPSHOT } from "../../data/sanctionsApprovedData.js";
import { comparePairSlug } from "../../data/countryCompare.js";
import { getGovernanceVintage } from "../../data/governanceV4.js";
import { nameInSentence } from "../../data/nameInSentence.js";
import { CPI_TOTAL } from "../../data/cpiData.js";
import { countryRiskSourcesForMethodology } from "../../data/countryRiskSources.js";
import { latestCountryRiskSourceCheck } from "../../data/countryRiskPresentation.js";
import { buildCountryRiskV3PublicExplanation } from "../../data/countryRiskV3Presentation.js";
import { buildCountryRiskContext } from "../../data/countryRiskContext.js";
import { buildCountryRiskGovernanceEvidenceRows, governanceHeadlineFigures } from "../../data/countryRiskGovernancePresentation.js";
import { getRegulatorySignalCountry } from "../../data/regulatorySignal.js";
import { buildCountryView, formatDate, globalRank } from "../../data/countryView.js";
import { buildSanctionsStatement } from "../../data/countrySanctionsStatement.js";
import { reviewRoute } from "../../data/countrySanctionsReview.js";
import { controlTiles } from "./shared.js";

export function buildHubModel(
  country: NonNullable<ReturnType<typeof getCountryBySlug>>,
  view: ReturnType<typeof buildCountryView>,
  slug: string | undefined,
  persistedScoreHistory: Array<{ date: string; score: number; arithmetic?: string }>,
) {
  const {
    statusHeading,
    riskV3,
    publicSurface,
    breakdown,
    globalAverage,
    regionalPeers,
    decision,
    scoreHistory,
    regulatory,
    cpi,
    sanctionsTier,
    hasComprehensiveSanctions,
    attribution,
    sectorExposure,
  } = view;

  const rank = globalRank(country.iso2);
  const publicExplanation = buildCountryRiskV3PublicExplanation(riskV3);
  const countryRiskContext = buildCountryRiskContext(country.iso2);
  const governanceEvidenceRows = buildCountryRiskGovernanceEvidenceRows(country.iso2);
  const latestSourceCheck = latestCountryRiskSourceCheck(countryRiskSourcesForMethodology("v3", new Date(), country.iso2));
  const scoreAvailable = riskV3.score !== null && riskV3.band !== null;
  const publishedScore = riskV3.score;
  const publishedBand = riskV3.band;
  const snapshotHistory = snapshotSeries(country.iso2);
  const trendSource: "persisted" | "weekly-snapshots" | "baseline" = persistedScoreHistory.length >= 2
    ? "persisted"
    : snapshotHistory.length >= 2 ? "weekly-snapshots" : "baseline";
  const effectiveScoreHistory = trendSource === "persisted"
    ? persistedScoreHistory
    : trendSource === "weekly-snapshots" ? snapshotHistory
    : persistedScoreHistory.length ? persistedScoreHistory : scoreHistory;
  const { controlBand } = countryTreatmentPolicy(country.iso2, publishedBand);
  const tiles = controlTiles(controlBand, decision.treatmentHeadline);
  // Country-specific monitoring items from the grounded narrative (unique per country).
  const watchpointsAll = getNarrative(country.iso2)?.keyWatchpoints ?? [];
  const regulatorySignal = getRegulatorySignalCountry(country.iso2);

  // Peer comparison: this country + regional peers, safest first (matches #36).
  const peerBars = [
    {
      iso2: country.iso2,
      name: country.name,
      flag: view.flag,
      score: publishedScore,
      band: publishedBand,
      current: true,
      slug: slug ?? countrySlug(country),
    },
    ...regionalPeers.map((p) => ({
      iso2: p.country.iso2,
      name: p.country.name,
      flag: p.flag,
      score: p.score,
      band: p.band,
      current: false,
      slug: countrySlug(p.country),
      // Canonical compare slug for this country vs the peer (a "Compare ->" link).
      compareSlug: comparePairSlug(country, p.country),
    })),
  ].sort((a, b) => {
    if (a.score === null) return b.score === null ? a.name.localeCompare(b.name) : 1;
    if (b.score === null) return -1;
    return a.score - b.score;
  });

  const recordedStatement = buildSanctionsStatement({
    name: country.name,
    iso2: country.iso2,
    sanctions: view.sanctions,
    coverageComplete: view.sanctionsCoverageComplete,
  });
  const { renewal } = reviewRoute(riskV3.overlays.sanctions, new Date(), country.iso2);
  const sanctionsStatement = renewal && recordedStatement.state === "incomplete" ? {
    ...recordedStatement,
    headline: `EU decision ${renewal.decision} renewed specific measures. Check the scope, other applicable restrictions and named parties before proceeding.`,
    short: "EU measures renewed · check scope",
  } : recordedStatement;
  // A territory with no figures of its own is given the weakest among its state and that state's
  // other territories (estimatedGovernance.ts), and the source line has to say so.
  const estimatedFrom = riskV3.pillars.governance.estimatedFrom;
  const family = estimatedFrom ? getCountryByIso2(country.parent ?? "") : undefined;
  const worldBankYear = getGovernanceVintage(estimatedFrom?.iso2 ?? country.iso2);
  const worldBankSource = family ? `${worldBankYear}, estimated from ${nameInSentence(family.name)} and its territories` : worldBankYear;
  // What the rating rests on. The corruption index is context, so it is not listed here.
  const sources = [
    `FATF ratings and lists (${formatDate(view.lastPlenary)} plenary)`,
    `World Bank governance indicators (${worldBankSource})`,
    "UN, UK, EU and US country sanctions",
  ];

  // ── Regulators & legal framework module ──────────────────────────────────
  // FATF-network membership phrasing (direct FATF, or "via <FSRB>").
  const fatfNetworkLabel = regulatory.fatfMember
    ? regulatory.suspended
      ? "FATF member (membership suspended)"
      : "FATF member"
    : regulatory.fsrbs.length > 0
      ? `FATF-style regional body: ${regulatory.fsrbs.map((f) => f.code).join(" · ")}`
      : regulatory.observerOf
        ? `Not a member of the FATF network. Observer of the ${regulatory.observerOf.map((f) => f.code).join(" · ")}`
        : "Outside the FATF regional network";

  // Framework signals: deterministic, data-derived only (no invented statutes).
  // The same World Bank rows as the drivers tab, so this figure cannot drift from them.
  const governmentAndRuleOfLaw = governanceHeadlineFigures(country.iso2)?.governmentAndRuleOfLaw ?? null;
  const sanctionsSignal = sanctionsStatement.short;
  // EU tax blacklist (Annex I) — a licence-clean signal, shown only when listed.
  const euTaxListed = isEuTaxListed(country.iso2);
  // Egmont Group FIU membership — shown in the National-regulators column.
  const egmont = getEgmontMember(country.iso2);
  // FATF mutual-evaluation date + report link (surfaces dates already in
  // fatfAssessmentData.ts, no licensed ratings) — rendered in the FATF-network column.
  const meLink = getFatfAssessmentLink(country.iso2);
  // Beneficial-ownership register availability (Open Ownership, CC BY 4.0) —
  // a Framework-signals line, only where the source confirms a live register.
  const sourcesLastUpdated = [
    FATF_VERIFIED_AT,
    FATF_ASSESSMENT_EFFECTIVE_AT,
    SANCTIONS_APPROVED_SNAPSHOT.effectiveAt,
    BO_REGISTERS_REVIEWED,
  ]
    .filter((value): value is string => Boolean(value))
    .sort()
    .slice(-1)[0];
  const daysToPlenary = Math.ceil(
    (new Date(`${FATF_NEXT_PLENARY_START}T00:00:00Z`).getTime() - Date.now()) / 86_400_000,
  );
  // "expected", because a plenary runs over several days and the start can move.
  const nextPlenaryLabel = FATF_NEXT_PLENARY_START_CONFIRMED && daysToPlenary > 1
    ? `Next FATF plenary expected ${formatDate(FATF_NEXT_PLENARY)} · in ${daysToPlenary} days`
    : `Next FATF plenary expected ${formatDate(FATF_NEXT_PLENARY)}`;

  const boReg = getBoRegister(country.iso2);
  const boRegisterAccess = beneficialOwnershipRegisterRisk(country.iso2);
  // Official lists a reader would expect to see named wherever the country's status is stated.
  const euHighRisk = isEuHighRiskListed(country.iso2);
  const lists = [
    ...(view.fatf ? [`FATF ${statusHeading.toLowerCase()}`] : []),
    ...(euHighRisk ? ["EU high-risk list"] : []),
    ...(euTaxListed ? ["EU tax blacklist"] : []),
  ];
  const officialLists = officialListsFor(country.iso2);
  /** For showing. `lists` above holds only those that can change a treatment. */
  const listNames = officialListNames(country.iso2);
  const onLists = lists.length ? `on the ${lists.length > 1 ? `${lists.slice(0, -1).join(", the ")} and the ${lists[lists.length - 1]}` : lists[0]}` : "";
  const riskLists = Boolean(view.fatf) || euHighRisk;
  const position: Position = {
    country: country.name,
    // Limits on part of a country need the same check as limits on some of its business.
    sanctions: sanctionsStatement.regional ? "sectoral" : sanctionsStatement.state,
    sanctionsLine: sanctionsStatement.headline,
    enhanced: decision.enhancedScope,
    retainTriggerReview: decision.retainTriggerReview,
    callForAction: view.fatf?.listing === "call-for-action",
    enhancedReason: riskLists ? `${country.name} is ${onLists}.`
      : decision.enhancedScope === "every" && sanctionsStatement.state !== "none" ? sanctionsStatement.headline
        : decision.treatmentNote ?? (publishedBand ? `${country.name} is rated ${bandRiskLabel(publishedBand).toLowerCase()}.` : `No score is published for ${country.name}.`),
    register: boReg?.status === "live-public" && boRegisterAccess.fullEconomy ? "public"
      : boRegisterAccess.tier === "none-identified" || !boRegisterAccess.fullEconomy ? "none"
        : boRegisterAccess.tier === "cdd-accessible" ? "firms" : "closed",
  };
  // Missing evidence never earns the lower label, which otherwise looks like a mistake beside the figure.
  const bandNote = publishedScore !== null && currentBandFor(publishedScore) === "low" && publishedBand === "moderate"
    ? `The figure falls in the lower range, but we label it ${bandRiskLabel(publishedBand).toLowerCase()} because some information is missing.`
    : null;
  const frameworkSignals: { label: string; value: string }[] = [
    { label: "FATF listing", value: statusHeading },
    { label: "International sanctions", value: sanctionsSignal },
    ...(euTaxListed
      ? [{ label: "EU tax list", value: "Listed (Annex I)" }]
      : []),
    ...(boReg
      ? [{ label: "BO register", value: boRegisterSignal(country.iso2) }]
      : []),
    {
      label: "Corruption (CPI · context only)",
      value: cpi
        ? `${cpi.score}/100 · rank ${cpi.rank} of ${CPI_TOTAL}`
        : "No score",
    },
    {
      label: "Government and rule of law",
      value:
        governmentAndRuleOfLaw !== null
          ? `${governmentAndRuleOfLaw.toFixed(1)}/10 risk`
          : "No World Bank figures",
    },
  ];
  const ruleFacts = factsFor(view);
  return { worldBankSource, ruleFacts, lists, officialLists, listNames, position, bandNote, euHighRisk, rank, publicExplanation, countryRiskContext, governanceEvidenceRows, latestSourceCheck, scoreAvailable, publishedScore, publishedBand, snapshotHistory, trendSource, effectiveScoreHistory, tiles, watchpointsAll, regulatorySignal, peerBars, sources, fatfNetworkLabel, sanctionsSignal, sanctionsStatement, euTaxListed, egmont, meLink, sourcesLastUpdated, daysToPlenary, nextPlenaryLabel, boReg, boRegisterAccess, frameworkSignals, statusHeading, riskV3, publicSurface, breakdown, globalAverage, regionalPeers, decision, scoreHistory, regulatory, cpi, sanctionsTier, hasComprehensiveSanctions, attribution, sectorExposure };
}

export type HubModel = ReturnType<typeof buildHubModel> & {
  country: NonNullable<ReturnType<typeof getCountryBySlug>>;
  view: ReturnType<typeof buildCountryView>;
  slug: string | undefined;
};
