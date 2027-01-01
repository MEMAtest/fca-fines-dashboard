import { minimumScoreSentence } from "./countryRiskMinimumScore.js";
import { recentChangesForCountry } from "./countryChanges.js";
import { countrySlug, getCountryByIso2 } from "./countries.js";
import { computeCountryRiskCurrent } from "./countryRiskMethodology.js";
import { bandLabel } from "./countryRiskScore.js";
import { countryRecommendedChecks } from "./countryRecommendedChecks.js";
import { renewalText } from "./euSanctionsRenewal.js";
import { countryRiskSourcesForMethodology } from "./countryRiskSources.js";
import { getApprovedSanctions, SANCTIONS_APPROVED_SNAPSHOT } from "./sanctionsApprovedData.js";

export const DECISION_PACK_SCOPE = "UK payments and e-money pilot. A country rating is one input, not a customer decision, sanctions screening result, or legal clearance.";
export const DECISION_PACK_RECORD_NOTICE = "Firm-entered record. RegActions has not authenticated the reviewer, verified the firm's checks, or approved this decision.";

export const DECISION_USE_CASES = {
  corridor: "New payment corridor",
  onboarding: "New customer exposure",
  reassessment: "Existing exposure review",
} as const;

export const DECISION_OUTCOMES = {
  hold: "Hold for further review",
  proceed: "Proceed with documented controls",
  decline: "Decline or discontinue",
} as const;

export const DECISION_CONTROL_OPTIONS = {
  ownership: "Verify counterparty ownership and control",
  routing: "Document payment purpose, routing and intermediaries",
  screening: "Document party screening and applicable restrictions",
  monitoring: "Test transaction monitoring and escalation coverage",
} as const;

const FATF_TREATMENT = {
  none: "Not identified on either retained FATF list. This does not establish low risk.",
  "increased-monitoring": "FATF increased monitoring. Assess exposure under the firm's risk-based approach and applicable local rules.",
  "enhanced-due-diligence": "FATF call for enhanced due diligence. Check applicable local obligations separately.",
  countermeasures: "FATF call for countermeasures. Refer to local implementing rules and escalate before use.",
} as const;

const CATALOGUE_LABELS: Record<string, string> = {
  "un-consolidated-list": "UN Security Council consolidated list",
  "uk-regimes": "UK FCDO sanctions regimes",
  "eu-resources": "EU Sanctions Map catalogue",
  "ofac-programmes": "US Treasury OFAC programmes",
};

const SOURCE_LIMITATIONS = {
  "fatf-lists": "The retained listing is not a firm-level decision. Its capture hash identifies the published input, not reconciliation to a persisted scoring run.",
  "fatf-assessments": "These are retained mutual-evaluation ratings. A workbook check is not a new evaluation of this jurisdiction.",
  "world-bank-wgi": "The underlying governance data vintage may predate the snapshot check and does not measure the firm's exposure.",
  "sanctions-regimes": "Catalogue coverage is not legal clearance or party screening. Check the relevant instruments, current measures, exemptions and designations separately.",
} as const;

export const DECISION_REFERENCES = [
  { title: "UK Money Laundering Regulations — regulations 18 and 33", url: "https://www.legislation.gov.uk/uksi/2017/692/contents", kind: "Legislation", text: "Check the current text and applicability to the firm, activity and exposure." },
  { title: "OFSI financial sanctions general guidance", url: "https://www.gov.uk/government/publications/financial-sanctions-general-guidance/uk-financial-sanctions-general-guidance", kind: "Guidance", text: "Use with the applicable legal instrument, not instead of it." },
  { title: "FCA: Metro Bank transaction monitoring enforcement", url: "https://www.fca.org.uk/news/press-releases/fca-fines-metro-bank-16m-financial-crime-failings", kind: "Control example · 12 Nov 2024", text: "The FCA identified a gap in data feeding transaction monitoring. Test that the new corridor's transactions reach monitoring. This case illustrates a control, not the prevalence of country risk." },
] as const;

export function buildCountryDecisionPackEvidence(iso2: string, asOf: Date) {
  const country = getCountryByIso2(iso2);
  if (!country) throw new Error(`Unknown country for decision pack: ${iso2}`);
  const result = computeCountryRiskCurrent(country.iso2, { asOf });
  const sources = countryRiskSourcesForMethodology("v3", asOf, country.iso2).flatMap((source) => {
    if (source.id === "transparency-cpi") return [];
    return [{ ...source, limitation: SOURCE_LIMITATIONS[source.id] }];
  });
  const fatfState = sources.find((source) => source.id === "fatf-lists")?.state;
  const sanctions = result.overlays.sanctions;
  const sanctionsSnapshot = SANCTIONS_APPROVED_SNAPSHOT;
  const recommendedChecks = countryRecommendedChecks(country, asOf);
  const programmes = (getApprovedSanctions(country.iso2)?.programs ?? []).map((programme) => ({
    name: programme.program,
    imposer: programme.imposer,
    tier: programme.tier,
    legalStatus: programme.legalStatus,
    instrumentId: programme.legalInstrumentId,
    url: programme.legalInstrumentUrl,
    effectiveFrom: programme.legalEffectiveFrom,
    effectiveTo: programme.legalEffectiveTo,
  }));
  const catalogueOnly = sanctionsSnapshot.externalValidation !== "independently-validated";

  return {
    country: { name: country.name, iso2: country.iso2, slug: countrySlug(country) },
    asOf: asOf.toISOString(),
    recommendedChecks,
    baseline: {
      version: result.methodologyVersion,
      rating: result.score !== null && result.band
        ? `${result.score.toFixed(1)} / 10 (${bandLabel(result.band)})`
        : "No published score",
      class: result.resultKind === "indicative-governance-proxy" ? "Indicative governance proxy"
        : result.resultKind === "provisional" ? "Provisional" : "Complete inputs",
      confidence: result.confidence,
      minimumNote: minimumScoreSentence(result),
      weightSensitivity: result.sensitivity.scoreRange
        ? `${result.sensitivity.scoreRange.low.toFixed(1)} to ${result.sensitivity.scoreRange.high.toFixed(1)} / 10` : null,
      methodologyUrl: "https://regactions.com/countries/methodology",
    },
    fatfTreatment: fatfState !== "current"
      ? `Retained evidence only; confirm with FATF. ${FATF_TREATMENT[result.overlays.fatf.treatment]}`
      : FATF_TREATMENT[result.overlays.fatf.treatment],
    sanctionsTreatment: sanctions.sourceState !== "current" || !sanctions.coverageComplete
      ? "Retained or incomplete country evidence. Do not infer the absence of restrictions."
      : programmes.length > 0
        ? `${programmes.length} geographic programme${programmes.length === 1 ? "" : "s"} in the retained snapshot. Applicability has not been assessed for this exposure.`
        : "No direct geographic programme identified in the covered snapshot. This is not sanctions clearance.",
    sanctionsVersion: sanctionsSnapshot.version,
    sanctionsReview: catalogueOnly
      ? "No independent legal validation recorded for this snapshot."
      : "Snapshot records independent validation; the firm must still check applicability and current instruments.",
    programmes,
    catalogues: sanctionsSnapshot.sources.map(({ id, url, retrievedAt, rawSha256 }) => ({
      label: CATALOGUE_LABELS[id] ?? id, url, retrievedAt, sha256: rawSha256,
    })),
    sources,
    needsExternalCheck: Boolean(recommendedChecks.euRenewal) || catalogueOnly || sources.some((source) => source.state !== "current")
      || result.status !== "complete" || !sanctions.coverageComplete,
    changes: recentChangesForCountry(country.iso2, 3).filter((entry) => entry.date <= asOf.toISOString().slice(0, 10)),
    references: DECISION_REFERENCES,
  };
}

export type CountryDecisionPackEvidence = ReturnType<typeof buildCountryDecisionPackEvidence>;

export interface CountryDecisionDraft {
  useCase: keyof typeof DECISION_USE_CASES;
  reference: string;
  exposure: string;
  policy: string;
  controls: (keyof typeof DECISION_CONTROL_OPTIONS)[];
  override: string;
  decision: keyof typeof DECISION_OUTCOMES;
  rationale: string;
  reviewReference: string;
  reviewer: string;
  reviewBy: string;
}

export const EMPTY_COUNTRY_DECISION: CountryDecisionDraft = {
  useCase: "corridor", reference: "", exposure: "", policy: "", controls: [], override: "",
  decision: "hold", rationale: "", reviewReference: "", reviewer: "", reviewBy: "",
};

function isReviewDate(value: string, asOf: Date) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value
    && value >= asOf.toISOString().slice(0, 10);
}

export function validateCountryDecisionDraft(draft: CountryDecisionDraft, asOf: Date) {
  const errors: string[] = [];
  if (!draft.exposure.trim()) errors.push("Describe the exposure, including any relevant customer, sector or route.");
  if (!draft.rationale.trim()) errors.push("Record why the firm chose this outcome.");
  if (!draft.reviewer.trim()) errors.push("Enter the decision owner or approver's role or internal reference.");
  if (!isReviewDate(draft.reviewBy, asOf)) errors.push("Enter a valid review date on or after today (UTC).");
  if (draft.decision === "proceed") {
    if (!draft.policy.trim()) errors.push("Cite the firm policy before recording a proceed decision.");
    if (!draft.controls.length) errors.push("Select at least one control for a proceed decision.");
    if (!draft.reviewReference.trim()) errors.push("Record where the firm verified current sources, restrictions and screening for this exposure.");
  }
  return errors;
}

export function freezeCountryDecisionPack(iso2: string, draft: CountryDecisionDraft, asOf: Date) {
  const errors = validateCountryDecisionDraft(draft, asOf);
  if (errors.length) throw new Error(errors.join(" "));
  return {
    schemaVersion: 1 as const,
    recordedAt: asOf.toISOString(),
    scope: DECISION_PACK_SCOPE,
    notice: DECISION_PACK_RECORD_NOTICE,
    evidence: buildCountryDecisionPackEvidence(iso2, asOf),
    decision: {
      useCase: DECISION_USE_CASES[draft.useCase],
      reference: draft.reference.trim(),
      exposure: draft.exposure.trim(),
      policy: draft.policy.trim(),
      controls: draft.controls.map((key) => DECISION_CONTROL_OPTIONS[key]),
      override: draft.override.trim(),
      outcome: DECISION_OUTCOMES[draft.decision],
      rationale: draft.rationale.trim(),
      reviewReference: draft.reviewReference.trim(),
      reviewer: draft.reviewer.trim(),
      reviewBy: draft.reviewBy,
    },
  };
}

export type CountryDecisionPack = ReturnType<typeof freezeCountryDecisionPack>;

export interface CountryDecisionPackSection {
  title: string;
  rows: { label: string; text: string; url?: string }[];
}

const stamp = (value: string | null) => value ?? "Not recorded";

// A single presentation contract for the on-screen frozen record and PDF.
export function countryDecisionPackSections(evidence: CountryDecisionPackEvidence, record?: CountryDecisionPack): CountryDecisionPackSection[] {
  const renewal = evidence.recommendedChecks?.euRenewal;
  const decision = record?.decision;
  const baseline = evidence.baseline;
  return [
    ...(decision ? [{ title: "Firm decision record", rows: [
      { label: "Outcome", text: decision.outcome },
      { label: "Use case", text: decision.useCase },
      { label: "Record reference", text: decision.reference || "Not recorded" },
      { label: "Exposure", text: decision.exposure },
      { label: "Firm policy reference", text: decision.policy || "Not recorded" },
      { label: "Controls recorded by firm", text: decision.controls.join("; ") || "None recorded" },
      { label: "Policy override or exception", text: decision.override || "None recorded" },
      { label: "Rationale", text: decision.rationale },
      { label: "Firm's verification reference", text: decision.reviewReference || "Not recorded" },
      { label: "Decision owner or approver", text: decision.reviewer },
      { label: "Next review date", text: decision.reviewBy },
    ] }] : []),
    { title: "Published country baseline", rows: [
      { label: "Rating and methodology", text: `${baseline.rating} | version ${baseline.version} | ${baseline.class} | ${baseline.confidence} confidence`, url: baseline.methodologyUrl },
      ...(baseline.minimumNote ? [{ label: "Minimum score", text: baseline.minimumNote }] : []),
      ...(baseline.weightSensitivity ? [{ label: "Weight sensitivity (not a confidence interval)", text: baseline.weightSensitivity }] : []),
      { label: "FATF treatment", text: evidence.fatfTreatment },
      ...(evidence.recommendedChecks ? [
        { label: "Recommended checks", text: evidence.recommendedChecks.guidance },
        ...evidence.recommendedChecks.checklist.map(text => ({ label: "Check", text })),
      ] : []),
      { label: "Geographic sanctions treatment", text: evidence.sanctionsTreatment },
      { label: "Sanctions review status", text: evidence.sanctionsReview },
      { label: "Sanctions snapshot", text: stamp(evidence.sanctionsVersion) },
      ...(renewal ? [{
        label: "EU renewal · separate from the rating",
        text: `${renewalText(renewal)} Decision ${renewal.provision}. Renewal effective ${renewal.effectiveFrom}. This supersedes only the corresponding EU snapshot date.`,
        url: renewal.sourceUrl,
      }] : []),
    ] },
    { title: "Source dates and limitations", rows: evidence.sources.map((source) => ({
      label: source.name,
      text: `${source.state === "current" ? "Up to date" : `Out of date (${source.state}): check before relying on it`}. Evidence effective: ${stamp(source.effectiveAt)}. ${source.limitation}${source.sha256 ? ` Snapshot SHA-256: ${source.sha256}.` : ""}`,
      // Sanctions provenance is listed catalogue-by-catalogue below.
      url: source.id === "sanctions-regimes" ? undefined : source.sourceUrl,
    })) },
    { title: "Official sanctions catalogues", rows: evidence.catalogues.map((source) => ({
      label: source.label,
      text: `Raw capture SHA-256: ${source.sha256}.`,
      url: source.url,
    })) },
    ...(evidence.programmes.length ? [{ title: "Retained legal instrument references", rows: evidence.programmes.map((programme) => ({
      label: `${programme.imposer}: ${programme.name}`,
      text: `${programme.instrumentId}. Snapshot status: ${programme.legalStatus}. ${renewal && programme.imposer === "EU" && programme.effectiveTo === renewal.recordedTo
        ? "Historical reference only. See the EU renewal for the decision’s current term."
        : "Recorded dates: " + stamp(programme.effectiveFrom) + " to " + stamp(programme.effectiveTo) + "."} Confirm the current text and applicability.`,
      url: programme.url,
    })) }] : []),
    { title: "What changed in the tracked evidence", rows: evidence.changes.length
      ? evidence.changes.map((change) => ({ label: `${change.date} — ${change.title}`, text: change.detail, url: new URL(change.href, "https://regactions.com").href }))
      : [{ label: "Tracked country updates", text: "No country-specific entry in the tracked history. This is not confirmation that nothing changed.", url: "https://regactions.com/countries/changes" }],
    },
    { title: "Legal, guidance and control references", rows: evidence.references.map((ref) => ({
      label: `${ref.kind}: ${ref.title}`, text: ref.text, url: ref.url,
    })) },
  ];
}
