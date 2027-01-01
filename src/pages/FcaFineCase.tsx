import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import {
  AlertTriangle,
  ArrowLeft,
  CalendarDays,
  CheckCircle2,
  CircleHelp,
  FileSearch,
  Landmark,
  Scale,
  ShieldCheck,
} from "lucide-react";
import {
  FcaFineCaseRequestError,
  fetchFcaFineCase,
} from "../api.js";
import { EvidenceTrigger } from "../components/EvidenceTrigger.js";
import { useSEO } from "../hooks/useSEO.js";
import type {
  FcaFineCaseRecord,
  FcaFineCaseSourceStatus,
} from "../types.js";
import { buildEvidenceCase } from "../utils/evidenceCase.js";
import { formatBreachCategory } from "../utils/labelConversion.js";
import { fcaReviewFor } from "../data/fcaReviews.js";
import "../styles/fca-fine-case.css";

const currency = new Intl.NumberFormat("en-GB", {
  style: "currency",
  currency: "GBP",
  maximumFractionDigits: 0,
});

function formatDate(value: string | null) {
  if (!value) return "Not recorded";
  const parsed = /^\d{4}-\d{2}-\d{2}$/.test(value)
    ? new Date(`${value}T00:00:00`)
    : new Date(value);
  if (Number.isNaN(parsed.getTime())) return "Not recorded";
  return new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "long",
    year: "numeric",
  }).format(parsed);
}

function hubSlug(value: string) {
  const slug = value
    .replace(/_/g, " ")
    .trim()
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/-{2,}/g, "-")
    .replace(/^-+|-+$/g, "");
  return slug || "item";
}

function themeLabel(value: string) {
  const cleaned = value.replace(/_/g, " ").trim();
  if (cleaned !== cleaned.toUpperCase()) {
    return cleaned.replace(/^./, (character) => character.toUpperCase());
  }
  const acronyms = new Set(["AML", "CFT", "FCA", "KYC", "SMCR"]);
  return cleaned
    .split(/\s+/)
    .map((word) => acronyms.has(word) ? word : `${word[0]}${word.slice(1).toLowerCase()}`)
    .join(" ");
}

function statusLabel(value: string | null) {
  if (!value) return "Recorded";
  return themeLabel(value);
}

function sourceStatusCopy(status: FcaFineCaseSourceStatus) {
  if (status === "verified_publication") {
    return {
      label: "FCA publication",
      detail: "Read the case in the FCA’s own publication.",
      tone: "verified",
    } as const;
  }
  if (status === "verified_detail") {
    return {
      label: "Official FCA notice",
      detail: "Read the FCA’s notice for this case.",
      tone: "verified",
    } as const;
  }
  if (status === "official_unverified") {
    return {
      label: "FCA website link",
      detail: "The link goes to the FCA’s website, but we haven’t confirmed it leads to this case.",
      tone: "review",
    } as const;
  }
  if (status === "listing_only") {
    return {
      label: "FCA source list available",
      detail: "We don’t have a direct link to this case. Look for it in the FCA’s list of cases.",
      tone: "review",
    } as const;
  }
  return {
    label: "Official notice not available here",
    detail: "We don’t have a confirmed FCA link for this case.",
    tone: "missing",
  } as const;
}

const QUALITY_REASON_COPY: Record<string, string> = {
  invalid_case_id: "The public case identifier is not valid.",
  missing_firm: "The firm or individual name is not sufficiently recorded.",
  invalid_date: "The issue date is not valid.",
  date_parts_mismatch: "The recorded issue date needs reconciliation.",
  non_positive_amount: "A confirmed positive monetary amount is not available.",
  missing_summary: "A case summary is not yet available.",
  summary_missing: "A case summary is not yet available.",
  thin_summary: "The case summary needs additional source-grounded detail.",
  missing_breach_context: "A breach or control theme is not yet recorded.",
  missing_source: "A reliable official source is not yet available.",
  source_missing: "A reliable official source is not yet available.",
  missing_official_source: "A reliable official FCA source is not yet available.",
  source_unverified: "We don’t have a confirmed FCA link for this case.",
  unverified_source: "We don’t have a confirmed FCA link for this case.",
  source_check_missing: "We don’t have a confirmed FCA link for this case.",
  source_check_failed: "We don’t have a confirmed FCA link for this case.",
  source_domain_mismatch: "We don’t have a confirmed FCA link for this case.",
  source_needs_review: "We don’t have a confirmed FCA link for this case.",
  amount_review_required: "The recorded amount requires review.",
  amount_under_review: "The recorded amount requires review.",
};

function qualityReasonCopy(reasons: string[]) {
  const translated = reasons
    .map((reason) => QUALITY_REASON_COPY[reason.trim().toLowerCase()])
    .filter((reason): reason is string => Boolean(reason));
  return Array.from(new Set(translated));
}

function setRobots(content: string) {
  let element = document.querySelector<HTMLMetaElement>('meta[name="robots"]');
  if (!element) {
    element = document.createElement("meta");
    element.setAttribute("name", "robots");
    document.head.appendChild(element);
  }
  element.content = content;
}

function CaseState({
  title,
  message,
  retry,
}: {
  title: string;
  message: string;
  retry?: () => void;
}) {
  return (
    <article className="fca-case-page">
      <div className="fca-case-shell">
        <section className="fca-case-state" role="status">
          <FileSearch size={32} aria-hidden="true" />
          <h1>{title}</h1>
          <p>{message}</p>
          <div className="fca-case-state__actions">
            {retry ? <button type="button" onClick={retry}>Try again</button> : null}
            <Link to="/fines/actions">Browse FCA actions</Link>
          </div>
        </section>
      </div>
    </article>
  );
}

export function FcaFineCase() {
  const { caseId = "", year: routeYear, firmSlug: routeFirmSlug } = useParams<{
    caseId: string;
    year: string;
    firmSlug: string;
  }>();
  const [record, setRecord] = useState<FcaFineCaseRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorStatus, setErrorStatus] = useState<number | null>(null);
  const [loadAttempt, setLoadAttempt] = useState(0);

  const canonicalPath = record?.canonicalPath
    || `/fca-fines/${routeYear || "case"}/${routeFirmSlug || "record"}/${caseId || "unknown"}`;
  const pageTitle = record
    ? `${record.firm} FCA Fine: ${record.requiresAmountReview ? "Amount Under Review" : currency.format(record.amount)} (${record.year}) | RegActions`
    : "FCA Fine Case | RegActions";
  const pageDescription = record?.summary?.trim()
    || (record
      ? `Review the FCA enforcement record for ${record.firm}, including the recorded amount, date, breach themes and official evidence status.`
      : "Review a source-linked FCA enforcement record in RegActions.");

  useSEO({
    title: pageTitle,
    description: pageDescription,
    canonicalPath,
    ogTitle: pageTitle,
    ogDescription: pageDescription,
    ogType: "article",
  });

  useEffect(() => {
    if (!caseId) {
      setLoading(false);
      setErrorStatus(404);
      return;
    }
    const controller = new AbortController();
    setLoading(true);
    setErrorStatus(null);
    fetchFcaFineCase(caseId, controller.signal)
      .then((response) => setRecord(response.data))
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        setRecord(null);
        setErrorStatus(error instanceof FcaFineCaseRequestError ? error.status : 500);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [caseId, loadAttempt]);

  useEffect(() => {
    // Only a case that does not exist is hidden. A failed load says nothing about the page.
    const shouldNoIndex = errorStatus === 404 || Boolean(record && !record.quality.indexable);
    setRobots(shouldNoIndex ? "noindex, follow" : "index, follow");
  }, [errorStatus, record]);

  const themes = useMemo(() => {
    if (!record) return [];
    const bySlug = new Map<string, string>();
    for (const theme of [record.breach, ...record.categories]) {
      if (!theme?.trim()) continue;
      const slug = hubSlug(theme);
      if (!bySlug.has(slug)) bySlug.set(slug, themeLabel(theme));
    }
    return Array.from(bySlug, ([slug, label]) => ({ slug, label }));
  }, [record]);

  const evidence = useMemo(() => {
    if (!record) return null;
    const sourceStatus = record.sourceStatus ?? "missing";
    return buildEvidenceCase({
      id: record.caseId,
      entity: record.firm,
      regulator: "FCA",
      regulatorFullName: "Financial Conduct Authority",
      country: "United Kingdom",
      dateIssued: record.dateIssued,
      amount: record.amount,
      currency: "GBP",
      breachType: record.breach,
      categories: themes
        .filter((theme) => !record.breach || theme.slug !== hubSlug(record.breach))
        .map((theme) => theme.label),
      summary: record.summary,
      final_notice_url: record.noticeUrl,
      source_url: record.sourceUrl,
      listing_url: record.listingSourceUrl,
      detail_url: sourceStatus !== "verified_publication" ? record.resolvedSourceUrl : null,
      official_publication_url: sourceStatus === "verified_publication" ? record.resolvedSourceUrl : null,
      source_link_status: sourceStatus,
      source_link_label: "Open official FCA source",
      sourceCheckedAt: record.sourceLastVerifiedAt || record.sourceCheckedAt,
      sourceHttpStatus: record.sourceHttpStatus,
      amountQuality: record.amountQuality,
      requiresAmountReview: record.requiresAmountReview,
    }, "fca_fines_report");
  }, [record, themes]);

  if (loading) {
    return <CaseState title="Loading FCA enforcement record" message="The case details will appear here shortly." />;
  }
  if (errorStatus === 404) {
    return <CaseState title="FCA fine case not found" message="This case identifier does not match a published RegActions FCA fine record." />;
  }
  if (!record || errorStatus) {
    return (
      <CaseState
        title="Unable to load this FCA fine case"
        message="The record could not be retrieved. No case facts have been inferred or displayed."
        retry={() => setLoadAttempt((attempt) => attempt + 1)}
      />
    );
  }

  const sourceCopy = sourceStatusCopy(record.sourceStatus ?? "missing");
  const qualityReasons = qualityReasonCopy(record.quality.reasons);
  const review = fcaReviewFor(record.dateIssued);
  const routeDiffersFromCanonical = canonicalPath !== `/fca-fines/${routeYear}/${routeFirmSlug}/${caseId}`;

  return (
    <article className="fca-case-page">
      <div className="fca-case-shell">
        <nav className="fca-case-breadcrumbs" aria-label="Breadcrumb">
          <Link to="/">Home</Link><span aria-hidden="true">/</span>
          <Link to="/regulators/fca">FCA</Link><span aria-hidden="true">/</span>
          <Link to={`/years/${record.year}`}>{record.year}</Link><span aria-hidden="true">/</span>
          <Link to={`/firms/${record.firmSlug}`}>{record.firm}</Link><span aria-hidden="true">/</span>
          <span aria-current="page">Case record</span>
        </nav>

        {!record.quality.indexable ? (
          <section className="fca-case-quality" role="note">
            <AlertTriangle size={19} aria-hidden="true" />
            <div>
              <strong>Some case details are incomplete</strong>
              {qualityReasons.length ? <ul>{qualityReasons.map((reason) => <li key={reason}>{reason}</li>)}</ul> : null}
            </div>
          </section>
        ) : null}

        {routeDiffersFromCanonical ? (
          <p className="fca-case-canonical-note">
            <Link to={record.canonicalPath}>Open the main page for this case</Link>.
          </p>
        ) : null}

        <header className="fca-case-hero">
          <div className="fca-case-hero__copy">
            <p className="fca-case-eyebrow"><Landmark size={15} aria-hidden="true" /> FCA enforcement record</p>
            <h1>{record.firm}</h1>
            <p className="fca-case-hero__lead">
              A source-linked record of a Financial Conduct Authority enforcement action issued in {record.year}.
            </p>
            <div className="fca-case-hero__actions">
              {evidence ? (
                <EvidenceTrigger className="fca-case-primary-action" evidence={evidence}>
                  <ShieldCheck size={17} aria-hidden="true" /> Review source evidence
                </EvidenceTrigger>
              ) : null}
              <Link className="fca-case-secondary-action" to="/regulators/fca/actions">
                <ArrowLeft size={16} aria-hidden="true" /> FCA actions
              </Link>
            </div>
          </div>
          <aside className="fca-case-amount" aria-label="Recorded action amount">
            <span>Recorded amount</span>
            <strong>{record.requiresAmountReview ? "Under review" : record.amount > 0 ? currency.format(record.amount) : "Non-monetary action"}</strong>
            {record.requiresAmountReview ? <small>RegActions is reviewing the amount before presenting it as settled evidence.</small> : <small>Shown in the source record currency, GBP.</small>}
          </aside>
        </header>

        <section className="fca-case-facts" aria-label="Case facts">
          <article><CalendarDays aria-hidden="true" /><span>Date issued</span><strong>{formatDate(record.dateIssued)}</strong></article>
          <article><Scale aria-hidden="true" /><span>Amount status</span><strong>{record.requiresAmountReview ? "Review required" : statusLabel(record.amountQuality)}</strong></article>
          <article><Landmark aria-hidden="true" /><span>Regulator</span><strong>Financial Conduct Authority</strong></article>
          <article><FileSearch aria-hidden="true" /><span>Case ID</span><strong>{record.caseId}</strong></article>
        </section>

        <div className="fca-case-layout">
          <div className="fca-case-main">
            <section className="fca-case-card">
              <p className="fca-case-section-label">Case summary</p>
              <h2>What the public record says</h2>
              {record.summary?.trim() ? (
                <p className="fca-case-summary">{record.summary}</p>
              ) : (
                <div className="fca-case-empty-copy">
                  <CircleHelp size={18} aria-hidden="true" />
                  <p>A concise case summary is not currently available. Use the evidence panel to review the available FCA source.</p>
                </div>
              )}
            </section>

            <section className="fca-case-card">
              <p className="fca-case-section-label">Classification</p>
              <h2>Breach and control themes</h2>
              {themes.length ? (
                <div className="fca-case-themes">
                  {themes.map((theme) => <Link key={theme.slug} to={`/breaches/${theme.slug}`}>{theme.label}</Link>)}
                </div>
              ) : <p className="fca-case-muted">No breach theme has been assigned to this record.</p>}
              <p className="fca-case-caption">Themes support comparison and research. They do not replace the findings in the official FCA material.</p>
            </section>

            <section className="fca-case-card fca-case-methodology">
              <p className="fca-case-section-label">Methodology</p>
              <h2>How to interpret this record</h2>
              <p>This page describes one enforcement case. The notice may cover more than one finding or outcome. Read the official FCA notice for the full decision.</p>
              <Link to="/methodology/enforcement">Review the RegActions methodology</Link>
            </section>

            {record.relatedCases.length ? (
              <section className="fca-case-card">
                <p className="fca-case-section-label">Related FCA records</p>
                <h2>More actions involving this firm</h2>
                <div className="fca-case-related">
                  {record.relatedCases.slice(0, 4).map((related) => (
                    <Link key={related.caseId} to={related.canonicalPath}>
                      <span>{formatDate(related.dateIssued)}</span>
                      <strong>{related.breach || related.categories[0] ? formatBreachCategory((related.breach || related.categories[0])!) : "FCA enforcement record"}</strong>
                      <em>{related.amount > 0 ? currency.format(related.amount) : "Non-monetary action"}</em>
                    </Link>
                  ))}
                </div>
              </section>
            ) : null}
          </div>

          <aside className="fca-case-rail">
            <section className={`fca-case-source fca-case-source--${sourceCopy.tone}`}>
              {sourceCopy.tone === "verified" ? <CheckCircle2 aria-hidden="true" /> : <AlertTriangle aria-hidden="true" />}
              <div>
                <p className="fca-case-section-label">Source</p>
                <h2>{sourceCopy.label}</h2>
                <p>{sourceCopy.detail}</p>
                {evidence ? <EvidenceTrigger className="fca-case-source__button" evidence={evidence}>Review evidence details</EvidenceTrigger> : null}
              </div>
            </section>

            <section className="fca-case-pathways">
              <h2>Continue your research</h2>
              {review ? <Link to={review.href}><span>{review.title}</span><small>Our article, with the cases explained</small></Link> : null}
              <Link to="/regulators/fca"><span>FCA overview</span><small>Coverage, trends and methodology</small></Link>
              <Link to={`/years/${record.year}`}><span>FCA actions in {record.year}</span><small>Annual totals and largest cases</small></Link>
              <Link to={`/firms/${record.firmSlug}`}><span>{record.firm}</span><small>All matched firm records</small></Link>
              {themes.slice(0, 1).map((theme) => <Link key={theme.slug} to={`/breaches/${theme.slug}`}><span>{theme.label}</span><small>Explore this breach theme</small></Link>)}
            </section>
          </aside>
        </div>
      </div>
    </article>
  );
}

export default FcaFineCase;
