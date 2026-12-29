import { CaseSummary } from "./CaseSummary.js";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import {
  CalendarDays,
  CheckCircle2,
  Clipboard,
  ExternalLink,
  Info,
  Landmark,
  Scale,
  ShoppingBasket,
  X,
} from "lucide-react";
import type { EvidenceCase } from "../utils/evidenceCase.js";
import { caseStudyFor } from "../data/articleTemplates.js";
import { ControlMatches } from "./ControlMatches.js";
import { useEvidenceBasket } from "../hooks/useEvidenceBasket.js";
import { statedOutcome } from "../utils/fineAmountLabel.js";
import { trackEvent } from "../utils/analytics.js";
import { formatBreachCategory } from "../utils/labelConversion.js";
import RegulatorMark from "./RegulatorMark.js";
import "../styles/evidence-modal.css";

interface EvidenceModalContextValue {
  openEvidence: (evidence: EvidenceCase) => void;
  closeEvidence: () => void;
}

const EvidenceModalContext = createContext<EvidenceModalContextValue | null>(null);

const FOCUSABLE_SELECTOR = [
  "a[href]",
  "button:not([disabled])",
  "input:not([disabled])",
  "select:not([disabled])",
  "textarea:not([disabled])",
  "[tabindex]:not([tabindex='-1'])",
].join(",");

function formatDate(value: string) {
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return "Date not recorded";
  return new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "long",
    year: "numeric",
  }).format(parsed);
}

function formatAmount(value: number | null | undefined, currency: string) {
  if (!Number.isFinite(Number(value)) || Number(value) <= 0) {
    return "Fine details unavailable";
  }
  try {
    return new Intl.NumberFormat("en-GB", {
      style: "currency",
      currency,
      maximumFractionDigits: 0,
    }).format(Number(value));
  } catch {
    return `${currency} ${Number(value).toLocaleString("en-GB")}`;
  }
}

function sourceHost(value: string | null) {
  if (!value) return null;
  try {
    return new URL(value).hostname.replace(/^www\./, "");
  } catch {
    return null;
  }
}

function evidenceThemes(evidence: EvidenceCase) {
  const seen = new Set<string>();

  return [evidence.breachType, ...evidence.categories]
    .filter((value): value is string => Boolean(value?.trim()))
    .filter((value) => {
      const trimmed = value.trim();
      // Some source feeds put the complete notice narrative in breach_type.
      // A theme must remain a scan-friendly taxonomy label, not a second copy
      // of the case summary inside a badge.
      return trimmed.length <= 80 && trimmed.split(/\s+/).length <= 10;
    })
    .map((value) => formatBreachCategory(value.trim()))
    .filter((value) => {
      const key = value.toLocaleLowerCase("en-GB");
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
}

export function sourceStatusCopy(evidence: EvidenceCase) {
  if (evidence.sourceStatus === "verified_publication") {
    return {
      label: "Official publication",
      detail: "The link below opens the regulator’s own document for this case.",
      tone: "verified",
    } as const;
  }
  if (evidence.sourceStatus === "verified_detail") {
    return {
      label: "Official regulator notice",
      detail: "The link below opens the regulator’s own notice for this case.",
      tone: "verified",
    } as const;
  }
  if (evidence.noticeRetired) {
    return {
      label: "The regulator has taken this notice down",
      detail: "This regulator removes its notices after about five years, and this one is older than that. Check with the regulator before you quote this case.",
      tone: "listing",
    } as const;
  }
  if (evidence.sourceStatus === "official_unverified" && !evidence.directSourceUrl) {
    return {
      label: "The regulator has moved or removed this page",
      detail: evidence.listingSourceUrl
        ? "The address we held no longer opens. Open the regulator’s list and look for the firm name and date above."
        : "The address we held no longer opens. Check with the regulator before you quote this case.",
      tone: "listing",
    } as const;
  }
  if (evidence.sourceStatus === "official_unverified") {
    return {
      label: "Regulator’s website",
      detail: "The link opens the regulator’s page, but we have not confirmed it is this exact notice. Match the firm name and date before you quote it.",
      tone: "listing",
    } as const;
  }
  if (evidence.sourceStatus === "listing_only") {
    return {
      label: "Regulator’s list of notices",
      detail: "The regulator does not give this case its own page. Open the list and look for the firm name and date above.",
      tone: "listing",
    } as const;
  }
  return {
    label: "No official link yet",
    detail: "We do not hold a link to the original notice. Check with the regulator before you quote this case.",
    tone: "missing",
  } as const;
}

async function copyText(value: string) {
  if (navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(value);
    return;
  }
  const textarea = document.createElement("textarea");
  textarea.value = value;
  textarea.style.position = "fixed";
  textarea.style.opacity = "0";
  document.body.appendChild(textarea);
  textarea.focus();
  textarea.select();
  document.execCommand("copy");
  textarea.remove();
}

export function EvidenceModalProvider({ children }: { children: ReactNode }) {
  const evidenceBasket = useEvidenceBasket();
  const [evidence, setEvidence] = useState<EvidenceCase | null>(null);
  const [copyStatus, setCopyStatus] = useState<string | null>(null);
  const dialogRef = useRef<HTMLElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const triggerRef = useRef<HTMLElement | null>(null);
  const titleId = useId();
  const descriptionId = useId();

  const closeEvidence = useCallback(() => setEvidence(null), []);
  const openEvidence = useCallback((nextEvidence: EvidenceCase) => {
    triggerRef.current = document.activeElement instanceof HTMLElement
      ? document.activeElement
      : null;
    setCopyStatus(null);
    setEvidence(nextEvidence);
    trackEvent("evidence_modal_opened", {
      regulator: nextEvidence.regulator,
      source_status: nextEvidence.sourceStatus,
      surface: nextEvidence.surface,
    });
  }, []);

  useEffect(() => {
    if (!evidence) return;
    const root = document.getElementById("root");
    const previousOverflow = document.body.style.overflow;
    root?.setAttribute("aria-hidden", "true");
    if (root) root.inert = true;
    document.body.style.overflow = "hidden";

    const frame = window.requestAnimationFrame(() => closeButtonRef.current?.focus());
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        closeEvidence();
        return;
      }
      if (event.key !== "Tab" || !dialogRef.current) return;
      const focusable = Array.from(
        dialogRef.current.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR),
      ).filter((element) => !element.hasAttribute("disabled"));
      if (!focusable.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKeyDown);

    return () => {
      window.cancelAnimationFrame(frame);
      document.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = previousOverflow;
      if (root) root.inert = false;
      root?.removeAttribute("aria-hidden");
      window.requestAnimationFrame(() => triggerRef.current?.focus());
    };
  }, [closeEvidence, evidence]);

  const contextValue = useMemo(
    () => ({ openEvidence, closeEvidence }),
    [closeEvidence, openEvidence],
  );
  const source = evidence?.directSourceUrl ?? evidence?.listingSourceUrl ?? null;
  const sourceCopy = evidence ? sourceStatusCopy(evidence) : null;
  const host = sourceHost(source);
  const themes = evidence ? evidenceThemes(evidence) : [];

  const handleCopy = async () => {
    if (!evidence || !source) return;
    try {
      await copyText(source);
      setCopyStatus("Source link copied");
      trackEvent("evidence_source_link_copied", {
        regulator: evidence.regulator,
        source_status: evidence.sourceStatus,
        surface: evidence.surface,
      });
    } catch {
      setCopyStatus("Unable to copy the source link");
    }
  };

  const study = evidence
    ? caseStudyFor({ regulator: evidence.regulator, date_issued: evidence.dateIssued, firm_individual: evidence.entity })
    : null;
  const modal = evidence && sourceCopy ? (
    <div className="evidence-modal" data-testid="evidence-modal-layer">
      <button
        type="button"
        className="evidence-modal__scrim"
        onClick={closeEvidence}
        aria-label="Close evidence summary"
      />
      <section
        ref={dialogRef}
        className="evidence-modal__dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={descriptionId}
      >
        <header className="evidence-modal__header">
          <div className="evidence-modal__regulator">
            <RegulatorMark
              regulator={evidence.regulator}
              label={evidence.regulatorFullName ?? evidence.regulator}
              country={evidence.country ?? undefined}
              size="medium"
              surface="light"
              showCode
              decorative={false}
            />
            <span>RegActions evidence summary</span>
          </div>
          <button
            ref={closeButtonRef}
            type="button"
            className="evidence-modal__close"
            onClick={closeEvidence}
            aria-label="Close evidence summary"
          >
            <X size={20} />
          </button>
        </header>

        <div className="evidence-modal__body">
          <div className="evidence-modal__title-block">
            <p>Enforcement case</p>
            <h2 id={titleId}>{evidence.entity}</h2>
            <span id={descriptionId}>
              See the case details and available sources below.
            </span>
          </div>

          <div className="evidence-modal__facts" aria-label="Case facts">
            <div><CalendarDays size={16} /><span>Date</span><strong>{formatDate(evidence.dateIssued)}</strong></div>
            <div><Scale size={16} /><span>Amount</span><strong>{evidence.requiresAmountReview ? "Amount under review" : evidence.penaltyStatus !== "disclosed" && statedOutcome(evidence.summary) ? statedOutcome(evidence.summary)!.value : evidence.penaltyStatus === "none" ? "Non-financial action" : evidence.penaltyStatus === "undisclosed" ? "Amount not disclosed" : evidence.penaltyStatus === "unknown" ? "Fine details unavailable" : formatAmount(evidence.amount, evidence.currency)}</strong></div>
            <div><Landmark size={16} /><span>Regulator</span><strong>{evidence.regulatorFullName || evidence.regulator}</strong></div>
          </div>

          <section className="evidence-modal__section">
            <h3>RegActions summary</h3>
            <CaseSummary regulator={evidence.regulator} text={evidence.summary ?? ""}/>
            {study ? <p><a className="evidence-modal__study" href={`/blog/${study}`}>Read our case study: what happened and what to check</a></p> : null}
          </section>

          {themes.length > 0 ? (
            <section className="evidence-modal__section evidence-modal__section--themes">
              <h3>Breach themes</h3>
              <div className="evidence-modal__chips" aria-label="Breach themes">
                {themes.map((theme) => <span key={theme}>{theme}</span>)}
              </div>
            </section>
          ) : null}

          {evidence.controlMatches?.length ? (
            <section className="evidence-modal__section" aria-label="Control evidence matches">
              <h3>Your search</h3>
              <ControlMatches matches={evidence.controlMatches} />
            </section>
          ) : null}

          <section className="evidence-modal__section evidence-modal__source">
            <h3>Where this comes from</h3>
            <p className="evidence-modal__source-line">
              {sourceCopy.tone === "verified" ? <CheckCircle2 size={17} aria-hidden="true" /> : <Info size={17} aria-hidden="true" />}
              <strong>{sourceCopy.label}</strong>
              {host ? <span>{host}</span> : null}
            </p>
            <p>{evidence.sourceWindowNote || sourceCopy.detail}</p>
          </section>

          <p className="evidence-modal__reference">Case reference: {evidence.id}</p>

          {copyStatus ? <p className="evidence-modal__status" role="status">{copyStatus}</p> : null}
        </div>

        <footer className="evidence-modal__footer">
          <button type="button" className="evidence-modal__secondary" onClick={closeEvidence}>
            Return to results
          </button>
          {source ? (
            <button type="button" className="evidence-modal__secondary" onClick={handleCopy}>
              <Clipboard size={16} /> Copy source link
            </button>
          ) : null}
          <button
            type="button"
            className="evidence-modal__secondary"
            onClick={() => {
              if (evidenceBasket.contains(evidence.id)) {
                evidenceBasket.remove(evidence.id);
                trackEvent("evidence_basket_removed", { regulator: evidence.regulator, surface: evidence.surface });
              } else {
                evidenceBasket.add(evidence);
                trackEvent("evidence_basket_added", { regulator: evidence.regulator, surface: evidence.surface });
              }
            }}
          >
            <ShoppingBasket size={16} />
            {evidenceBasket.contains(evidence.id) ? "Remove from board pack" : "Add to board pack"}
          </button>
          {source ? (
            <a
              className="evidence-modal__primary"
              href={source}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => trackEvent("evidence_official_source_opened", {
                regulator: evidence.regulator,
                source_status: evidence.sourceStatus,
                surface: evidence.surface,
              })}
            >
              {!evidence.directSourceUrl ? "Open regulator source list" : "Open official source"}
              <ExternalLink size={16} />
            </a>
          ) : null}
        </footer>
      </section>
    </div>
  ) : null;

  return (
    <EvidenceModalContext.Provider value={contextValue}>
      {children}
      {typeof document !== "undefined" && modal ? createPortal(modal, document.body) : null}
    </EvidenceModalContext.Provider>
  );
}

export function useEvidenceModal() {
  const context = useContext(EvidenceModalContext);
  if (!context) {
    throw new Error("useEvidenceModal must be used within EvidenceModalProvider");
  }
  return context;
}
