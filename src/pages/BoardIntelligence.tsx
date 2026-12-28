import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Download,
  FileText,
  LoaderCircle,
  LockKeyhole,
  ListChecks,
  Mail,
  Settings2,
  Sparkles,
  X,
} from "lucide-react";
import { BoardPackDashboard } from "../components/BoardPackDashboard.js";
import {
  BOARD_ARCHETYPES,
  BOARD_ARCHETYPES_BY_ID,
  BOARD_FOCUS_OPTIONS,
  BOARD_THEME_OPTIONS,
  DEFAULT_BOARD_PACK_SETTINGS,
  DEFAULT_BOARD_PROFILE,
  type BoardArchetypeId,
  type BoardFirmProfile,
  type BoardFocusId,
  type BoardThemeId,
} from "../data/boardIntelligence.js";
import { LIVE_REGULATOR_NAV_ITEMS } from "../data/regulatorCoverage.js";
import { useMediaQuery } from "../components/explorer/useMediaQuery.js";
import { useLocalStorage } from "../hooks/useLocalStorage.js";
import { useEvidenceBasket } from "../hooks/useEvidenceBasket.js";
import { useWorkspaceReturn } from "../hooks/useWorkspaceReturn.js";
import { useSEO } from "../hooks/useSEO.js";
import { useBoardPackEvidence } from "../hooks/useBoardPackEvidence.js";
import { trackEvent } from "../utils/analytics.js";
import { trackDownload } from "../utils/siteActions.js";
import {
  buildBoardPack,
  buildControlChecklist,
  type BoardPackBand,
  getExposureBandLabel,
  summarizeControlChallenge,
  type ControlStatus,
} from "../utils/boardIntelligence.js";
import type { BoardPackDraftPayloadV1 } from "../types/boardPackPersistence.js";
import {
  BOARD_PACK_LOCAL_DRAFT_V1,
  migrateBoardPackLocalDraftV1,
  readBoardPackRemoteOwner,
  writeBoardPackRemoteOwner,
  type BoardPackRemoteOwnerV1,
} from "../utils/boardPackDraftStorage.js";
import "../styles/board-intelligence.css";

interface LeadForm {
  name: string;
  email: string;
  organisation: string;
  consent: boolean;
  marketingConsent: boolean;
  website: string;
}

export interface BoardActionEntry {
  owner: string;
  deadline: string;
  status: "not-started" | "in-progress" | "complete";
}
export interface BoardPackSnapshot {
  savedAt: string;
  scopeKey: string;
  relevantActionCount: number;
  exposureBand: BoardPackBand;
  evidenceSufficient?: boolean;
  themeCounts: Record<string, number>;
}

const EMPTY_LEAD: LeadForm = {
  name: "",
  email: "",
  organisation: "",
  consent: false,
  marketingConsent: false,
  website: "",
};

const BOARD_REGION_OPTIONS = Array.from(new Set(LIVE_REGULATOR_NAV_ITEMS.map((item) => item.region))).sort();

function toggle<T>(items: T[], item: T) {
  return items.includes(item) ? items.filter((value) => value !== item) : [...items, item];
}

export function BoardIntelligence() {
  useSEO({
    title: "Quick Board Pack | RegActions",
    description: "Create and download a concise external enforcement-pressure board brief without an account.",
  });

  const [profile, setProfile] = useLocalStorage<BoardFirmProfile>(
    "regactions-board-pack-profile-v2",
    DEFAULT_BOARD_PROFILE,
  );
  const wide = useMediaQuery("(min-width: 768px)");
  const [leadOpen, setLeadOpen] = useState(false);
  const [lead, setLead] = useState<LeadForm>(EMPTY_LEAD);
  const [submitting, setSubmitting] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [assuranceMode, setAssuranceMode] = useState(false);
  const persistenceEnabled = import.meta.env.VITE_BOARD_PACK_PERSISTENCE_ENABLED === "true";
  const [remoteOwner, setRemoteOwner] = useState<BoardPackRemoteOwnerV1 | null>(() => {
    if (typeof window === "undefined") return null;
    migrateBoardPackLocalDraftV1();
    return readBoardPackRemoteOwner();
  });
  const [persistenceBusy, setPersistenceBusy] = useState(false);
  const [shareUrl, setShareUrl] = useState("");
  const [regulatorSearch, setRegulatorSearch] = useState("");
  const [controlStatuses, setControlStatuses] = useLocalStorage<Record<string, ControlStatus>>(
    "regactions-board-pack-control-statuses-v1",
    {},
  );
  const [actionTracker, setActionTracker] = useLocalStorage<Record<string, BoardActionEntry>>(
    "regactions-board-pack-actions-v1", {},
  );
  const [committeeDecisionNotes, setCommitteeDecisionNotes] = useLocalStorage(
    "regactions-board-pack-decision-notes-v1", "",
  );
  const [savedSnapshot, setSavedSnapshot] = useLocalStorage<BoardPackSnapshot | null>(
    "regactions-board-pack-comparison-v1", null,
  );
  const [searchParams] = useSearchParams();
  const evidenceBasket = useEvidenceBasket();
  const idempotencyKey = useRef(crypto.randomUUID());
  const builderStarted = useRef(false);

  useEffect(() => {
    if (!persistenceEnabled || !remoteOwner) return;
    const controller = new AbortController();
    fetch(`/api/board-pack/packs/${remoteOwner.packId}`, {
      headers: { Authorization: `Bearer ${remoteOwner.ownerToken}` },
      signal: controller.signal,
    })
      .then(async (response) => {
        if (response.status === 404) {
          writeBoardPackRemoteOwner(null);
          setRemoteOwner(null);
          return null;
        }
        const body = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(body.error || "Unable to reopen the saved Board Pack");
        return body;
      })
      .then((body) => {
        if (!body?.payload) return;
        const payload = body.payload as BoardPackDraftPayloadV1;
        setProfile(payload.firmProfile);
        setControlStatuses(payload.controlStatuses);
        setAssuranceMode(payload.assuranceMode);
        const next = { ...remoteOwner, revision: Number(body.revision) };
        writeBoardPackRemoteOwner(next);
        setRemoteOwner(next);
      })
      .catch((caught) => {
        if ((caught as Error).name !== "AbortError") {
          setStatus(caught instanceof Error ? caught.message : "Unable to reopen the saved Board Pack");
        }
      });
    return () => controller.abort();
  // Reopen only when the stored pack identity changes.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [persistenceEnabled, remoteOwner?.packId]);

  const safeProfile = useMemo(() => ({
    ...profile,
    firmName: profile.firmName.trim() || "Your organisation",
  }), [profile]);
  const { pack: serverPack, loading, error, totalConsidered, methodologyVersion, analysisDate, selectedCaseResolutions, controlEvidenceAvailable } = useBoardPackEvidence(safeProfile, evidenceBasket.items.map((item) => item.id));
  const resolvedSelectionIds = useMemo(() => new Set(selectedCaseResolutions.map((resolution) => resolution.requestedId)), [selectedCaseResolutions]);
  const unresolvedSelectedCases = loading ? [] : evidenceBasket.items.filter((item) => !resolvedSelectionIds.has(item.id));
  const pack = useMemo(() => serverPack ?? buildBoardPack([], safeProfile), [safeProfile, serverPack]);
  const savedControlEvidenceNotRevalidated = controlEvidenceAvailable === false && evidenceBasket.items.some((item) => item.controlMatches?.length);
  const savedControlEvidenceOmitted = controlEvidenceAvailable === true && evidenceBasket.items.some((item) => {
    if (!item.controlMatches?.length) return false;
    const canonicalId = selectedCaseResolutions.find((resolution) => resolution.requestedId === item.id)?.canonicalCaseId ?? item.id;
    const serverMatches = pack.selectedCases.find((caseStudy) => caseStudy.id === canonicalId)?.controlMatches ?? [];
    return item.controlMatches.some((match) => !serverMatches.some((current) => current.code === match.code && current.basis === match.basis && current.contentHash === match.contentHash && current.passage === match.passage));
  });
  const boardActions = useMemo(() => [...pack.recommendedActions, ...pack.nextSteps].filter((item, index, all) => all.indexOf(item) === index), [pack]);
  const currentSnapshot: BoardPackSnapshot = {
    savedAt: analysisDate ?? new Date().toISOString(),
    scopeKey: JSON.stringify({ archetypeId: profile.archetypeId, priorityRegulators: [...profile.priorityRegulators].sort(), focusRegions: [...profile.focusRegions].sort(), priorityThemeIds: [...profile.priorityThemeIds].sort() }),
    relevantActionCount: pack.relevantActionCount,
    exposureBand: pack.exposureBand,
    evidenceSufficient: pack.evidenceSufficient,
    themeCounts: Object.fromEntries(pack.topThemes.map((theme) => [theme.id, theme.matchedActions])),
  };
  const controls = useMemo(() => buildControlChecklist(pack), [pack]);
  const effectiveControlStatuses = assuranceMode ? controlStatuses : {};
  const controlSummary = useMemo(
    () => summarizeControlChallenge(controls, effectiveControlStatuses),
    [controls, effectiveControlStatuses],
  );
  const generatedLabel = useMemo(() => new Intl.DateTimeFormat("en-GB", { day: "2-digit", month: "short", year: "numeric" }).format(new Date(analysisDate ?? Date.now())), [analysisDate]);
  const archetype = BOARD_ARCHETYPES_BY_ID[profile.archetypeId];
  const boardFocus = BOARD_FOCUS_OPTIONS.find((item) => item.id === profile.boardFocus)!;
  const lowerConfidenceCodes = profile.priorityRegulators.filter((code) => LIVE_REGULATOR_NAV_ITEMS.find((item) => item.code === code)?.operationalConfidence === "lower");
  // Shared with the other workspace-sidebar destinations (/regulators,
  // /methodology/enforcement) so the open-redirect guard on `from` has exactly
  // one implementation.
  const { destination: returnDestination, label: returnLabel } =
    useWorkspaceReturn();

  const markBuilderStarted = () => {
    if (builderStarted.current) return;
    builderStarted.current = true;
    trackEvent("board_pack_builder_started", { source: "public_builder" });
  };

  const buildDraftPayload = (): BoardPackDraftPayloadV1 => {
    const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
    return {
      schemaVersion: 1,
      label: safeProfile.firmName,
      currency: "GBP",
      firmProfile: safeProfile,
      presentationSettings: DEFAULT_BOARD_PACK_SETTINGS,
      analystNote: "",
      evidenceLocators: evidenceBasket.items
        .filter((item) => uuid.test(item.id))
        .slice(0, 50)
        .map((item) => ({ caseId: item.id, regulator: item.regulator })),
      assuranceMode,
      controlStatuses: effectiveControlStatuses,
    };
  };

  useEffect(() => {
    window.localStorage.setItem(
      BOARD_PACK_LOCAL_DRAFT_V1,
      JSON.stringify(buildDraftPayload()),
    );
  // The legacy keys remain the active local editor state for two releases.
  // This v1 mirror enables rollback without uploading anything automatically.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile, assuranceMode, effectiveControlStatuses, evidenceBasket.items]);

  const saveAnonymousDraft = async () => {
    setPersistenceBusy(true);
    setStatus(null);
    try {
      const payload = buildDraftPayload();
      window.localStorage.setItem(BOARD_PACK_LOCAL_DRAFT_V1, JSON.stringify(payload));
      const response = remoteOwner
        ? await fetch(`/api/board-pack/packs/${remoteOwner.packId}`, {
            method: "PATCH",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${remoteOwner.ownerToken}`,
            },
            body: JSON.stringify({ revision: remoteOwner.revision, payload }),
          })
        : await fetch("/api/board-pack/packs", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload),
          });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(body.error || "Unable to save the anonymous draft");
      const next: BoardPackRemoteOwnerV1 = remoteOwner
        ? { ...remoteOwner, revision: Number(body.revision) }
        : { packId: body.id, ownerToken: body.ownerToken, revision: Number(body.revision) };
      writeBoardPackRemoteOwner(next);
      setRemoteOwner(next);
      setStatus("Anonymous draft saved. The owner credential stays only in this browser.");
      return next;
    } catch (caught) {
      setStatus(caught instanceof Error ? caught.message : "Unable to save the anonymous draft");
      return null;
    } finally {
      setPersistenceBusy(false);
    }
  };

  const shareAnonymousDraft = async () => {
    setStatus(null);
    try {
      // A share must capture the inputs currently visible in the editor, not
      // the last explicitly saved revision.
      const owner = await saveAnonymousDraft();
      if (!owner) return;
      setPersistenceBusy(true);
      const response = await fetch(`/api/board-pack/packs/${owner.packId}/shares`, {
        method: "POST",
        headers: { Authorization: `Bearer ${owner.ownerToken}` },
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(body.error || "Unable to create a shared snapshot");
      const next = {
        ...owner,
        latestShare: { shareId: body.id, shareToken: body.shareToken },
      };
      writeBoardPackRemoteOwner(next);
      setRemoteOwner(next);
      setShareUrl(new URL(body.shareUrl, window.location.origin).toString());
      setStatus("Read-only snapshot created. It expires after 30 days.");
    } catch (caught) {
      setStatus(caught instanceof Error ? caught.message : "Unable to create a shared snapshot");
    } finally {
      setPersistenceBusy(false);
    }
  };

  const revokeLatestShare = async () => {
    if (!remoteOwner?.latestShare) return;
    setPersistenceBusy(true);
    try {
      const response = await fetch(
        `/api/board-pack/packs/${remoteOwner.packId}/shares/${remoteOwner.latestShare.shareId}`,
        { method: "DELETE", headers: { Authorization: `Bearer ${remoteOwner.ownerToken}` } },
      );
      if (!response.ok) {
        const body = await response.json().catch(() => ({}));
        throw new Error(body.error || "Unable to revoke the shared snapshot");
      }
      const next = { ...remoteOwner, latestShare: undefined };
      writeBoardPackRemoteOwner(next);
      setRemoteOwner(next);
      setShareUrl("");
      setStatus("Shared snapshot revoked.");
    } catch (caught) {
      setStatus(caught instanceof Error ? caught.message : "Unable to revoke the shared snapshot");
    } finally {
      setPersistenceBusy(false);
    }
  };

  const updateArchetype = (archetypeId: BoardArchetypeId) => {
    markBuilderStarted();
    const next = BOARD_ARCHETYPES_BY_ID[archetypeId];
    setProfile({
      ...profile,
      archetypeId,
      priorityRegulators: next.suggestedRegulators.slice(0, 5),
      focusRegions: next.suggestedRegions,
      priorityThemeIds: next.defaultThemes,
    });
  };

  const downloadPack = async () => {
    setStatus(null);
    if (!profile.firmName.trim()) {
      setStatus("Enter the organisation name before creating the pack.");
      document.getElementById("board-firm-name")?.focus();
      return;
    }
    if (error || !serverPack) {
      setStatus("The live evidence could not be loaded. Refresh the page before creating the pack.");
      return;
    }
    if (unresolvedSelectedCases.length) {
      setStatus("One or more selected cases could not be resolved to a current public case. Remove or replace them before downloading.");
      return;
    }

    setDownloading(true);
    trackEvent("board_pack_pdf_download_started", { archetype: profile.archetypeId });
    try {
      const [{ pdf }, documentModule] = await Promise.all([
        import("@react-pdf/renderer"),
        import("../components/BoardPackPdfDocument.js"),
      ]);
      const PdfDocument = documentModule.BoardPackPdfDocument;
      const blob = await pdf(
        <PdfDocument
          pack={pack}
          profile={safeProfile}
          generatedLabel={generatedLabel}
          controlSummary={controlSummary}
          controlChecklist={controls}
          controlStatuses={effectiveControlStatuses}
          actionTracker={actionTracker}
          committeeDecisionNotes={committeeDecisionNotes}
          previousSnapshot={savedSnapshot}
        />,
      ).toBlob();
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `${safeProfile.firmName.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "")}-regactions-board-pack.pdf`;
      anchor.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1_000);
      trackDownload("board pack", "pdf");
      trackEvent("board_pack_pdf_downloaded", { archetype: profile.archetypeId, access: "direct" });
      setStatus("Your board pack has downloaded. No account or contact details were required.");
    } catch (caught) {
      trackEvent("board_pack_pdf_download_error", { archetype: profile.archetypeId });
      setStatus(caught instanceof Error ? caught.message : "Unable to create the PDF. Please try again.");
    } finally {
      setDownloading(false);
    }
  };

  const openAdvisoryRequest = () => {
    setStatus(null);
    trackEvent("board_pack_advisory_opened", { archetype: profile.archetypeId });
    setLead((current) => ({
      ...current,
      organisation: current.organisation || (profile.firmName === "Your organisation" ? "" : profile.firmName),
    }));
    setLeadOpen(true);
  };

  const submitAdvisoryRequest = async (event: React.FormEvent) => {
    event.preventDefault();
    setStatus(null);
    if (!lead.consent) {
      setStatus("Please acknowledge the privacy notice before sending the advisory request.");
      return;
    }
    setSubmitting(true);
    trackEvent("board_pack_advisory_submitted", {
      archetype: profile.archetypeId,
      marketingConsent: lead.marketingConsent,
    });
    try {
      const response = await fetch("/api/board-pack/leads", {
        method: "POST",
        headers: { "Content-Type": "application/json", "Idempotency-Key": idempotencyKey.current },
        body: JSON.stringify({
          ...lead,
          idempotencyKey: idempotencyKey.current,
          profile: safeProfile,
          generatedAt: new Date().toISOString(),
        }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok || !result.persisted) {
        throw new Error(result.error || "We could not record the download request. Please try again.");
      }
      trackEvent("board_pack_lead_saved", {
        archetype: profile.archetypeId,
        notificationStatus: result.notificationStatus ?? "unknown",
      });

      trackEvent("board_pack_advisory_saved", { archetype: profile.archetypeId, notificationStatus: result.notificationStatus ?? "unknown" });
      setLeadOpen(false);
      setLead(EMPTY_LEAD);
      idempotencyKey.current = crypto.randomUUID();
      setStatus(result.notificationStatus === "sent" ? "Your advisory request has been sent." : "Your advisory request has been recorded and the notification is queued.");
    } catch (caught) {
      trackEvent("board_pack_advisory_error", { archetype: profile.archetypeId });
      setStatus(caught instanceof Error ? caught.message : "Unable to record the advisory request. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="board-quick">
      {returnDestination ? (
        <Link className="board-quick__back" to={returnDestination}>
          <ArrowLeft size={15} aria-hidden="true" />
          Back to {returnLabel}
        </Link>
      ) : null}
      <section className="board-quick__hero">
        <div>
          <span className="board-quick__eyebrow"><Sparkles size={15}/> Quick Board Pack</span>
          <h1>Create a committee-ready enforcement brief</h1>
          <p>Choose the organisation profile and risk lens, review external enforcement pressure, then download a structured PDF. No account is required. </p>
          <div className="board-quick__assurance"><span><CheckCircle2 size={14}/> Public enforcement evidence</span><span><CheckCircle2 size={14}/> Your controls are not scored unless you add evidence</span><span><CheckCircle2 size={14}/> Direct PDF download</span></div>
        </div>
        <div className="board-quick__hero-actions">
          <button type="button" className="board-quick__download" onClick={downloadPack} disabled={loading || Boolean(error) || !serverPack || unresolvedSelectedCases.length > 0 || downloading}>{downloading?<LoaderCircle className="spin" size={18}/>:<Download size={18}/>} {downloading?"Creating PDF...":"Download PDF"}</button>
          <button type="button" className="board-quick__secondary" onClick={openAdvisoryRequest}><Mail size={17}/> Request tailored support</button>
          {persistenceEnabled ? <button type="button" className="board-quick__secondary" onClick={saveAnonymousDraft} disabled={persistenceBusy}>{remoteOwner ? "Update anonymous draft" : "Save anonymous draft"}</button> : null}
          {persistenceEnabled ? <button type="button" className="board-quick__secondary" onClick={shareAnonymousDraft} disabled={persistenceBusy}>Create read-only share</button> : null}
          {persistenceEnabled && remoteOwner?.latestShare ? <button type="button" className="board-quick__secondary" onClick={revokeLatestShare} disabled={persistenceBusy}>Revoke latest share</button> : null}
          {shareUrl ? <a className="board-quick__secondary" href={shareUrl} target="_blank" rel="noreferrer">Open shared snapshot</a> : null}
        </div>
      </section>

      <section className="board-quick__builder">
        <aside className="board-quick__form">
          <div className="board-quick__form-heading"><Settings2 size={17}/><div><h2>Build your pack</h2><p>About two minutes. Your settings stay on this device.</p></div></div>
          <label>Organisation name<input id="board-firm-name" value={profile.firmName === "Your organisation" ? "" : profile.firmName} onChange={(event) => { markBuilderStarted(); setProfile({...profile,firmName:event.target.value}); }} placeholder="e.g. Acme Payments Ltd"/></label>
          <label>Firm type<select value={profile.archetypeId} onChange={(event)=>updateArchetype(event.target.value as BoardArchetypeId)}>{BOARD_ARCHETYPES.map((item)=><option value={item.id} key={item.id}>{item.label}</option>)}</select><small>{archetype.description}</small></label>
          <details className="board-quick__group" open={wide}><summary>Committee lens</summary><fieldset><legend className="sr-only">Committee lens</legend><div className="board-quick__choice-grid">{BOARD_FOCUS_OPTIONS.map((item)=><button type="button" key={item.id} className={profile.boardFocus===item.id?"is-selected":""} onClick={()=>setProfile({...profile,boardFocus:item.id as BoardFocusId})}><strong>{item.label}</strong><span>{item.description}</span></button>)}</div></fieldset></details>
          <details className="board-quick__group" open={wide}><summary>Priority themes</summary><fieldset><legend className="sr-only">Priority themes</legend><div className="board-quick__chips">{BOARD_THEME_OPTIONS.map((item)=><button type="button" key={item.id} className={profile.priorityThemeIds.includes(item.id)?"is-selected":""} onClick={()=>setProfile({...profile,priorityThemeIds:toggle(profile.priorityThemeIds,item.id as BoardThemeId).slice(-5)})}>{item.shortLabel}</button>)}</div><small>Select up to five.</small></fieldset></details>
          <details className="board-quick__group" open={wide}><summary>Regions in scope</summary><fieldset><legend className="sr-only">Regions in scope</legend><div className="board-quick__chips">{BOARD_REGION_OPTIONS.map((region)=><button type="button" key={region} className={profile.focusRegions.includes(region)?"is-selected":""} onClick={()=>setProfile({...profile,focusRegions:toggle(profile.focusRegions,region).slice(-12)})}>{region}</button>)}</div><small>Select the regions the committee is responsible for; up to 12 can be in scope.</small></fieldset></details>
          <details className="board-quick__group"><summary>Priority regulators</summary><fieldset><legend className="sr-only">Priority regulators</legend><label>Search live regulators<input type="search" value={regulatorSearch} onChange={(event)=>setRegulatorSearch(event.target.value)} placeholder="Search code or regulator name"/></label><div className="board-quick__chips">{LIVE_REGULATOR_NAV_ITEMS.filter((item)=>`${item.code} ${item.fullName}`.toLowerCase().includes(regulatorSearch.toLowerCase())).map((item)=><button type="button" key={item.code} aria-pressed={profile.priorityRegulators.includes(item.code)} className={profile.priorityRegulators.includes(item.code)?"is-selected":""} onClick={()=>setProfile({...profile,priorityRegulators:toggle(profile.priorityRegulators,item.code).slice(-5)})}>{item.code}</button>)}</div><small>Select up to five from all live regulators. The PDF links supporting cases to official evidence.</small></fieldset></details>
          <details className="board-quick__group" open={evidenceBasket.items.length > 0 || savedControlEvidenceOmitted || savedControlEvidenceNotRevalidated}><summary>Selected evidence</summary><fieldset><legend className="sr-only">Selected evidence</legend><p className="board-quick__field-note">Cases added from evidence summaries stay in this browser and are shown separately from automatic matches.</p><div className="board-quick__basket-summary"><strong>{evidenceBasket.items.length}</strong><span>{evidenceBasket.items.length === 1 ? "case selected" : "cases selected"}</span></div>{savedControlEvidenceNotRevalidated ? <div className="board-quick__status" role="status"><strong>Control provenance unavailable</strong><p>Saved control excerpts could not be rechecked against current public evidence and have been omitted from this pack.</p></div> : savedControlEvidenceOmitted ? <div className="board-quick__status" role="status"><strong>Saved control provenance changed</strong><p>One or more saved control excerpts no longer match the current source or respondent and have been omitted.</p></div> : null}{unresolvedSelectedCases.length > 0 ? <div className="board-quick__status" role="alert"><strong>Selected case needs attention</strong><p>Could not match {unresolvedSelectedCases.length === 1 ? "this selected case" : "these selected cases"} to a current public record. Remove it below or reopen the case and add it again. PDF download is paused until every selected case resolves.</p>{unresolvedSelectedCases.map((item)=><div key={item.id} className="board-quick__unresolved-case"><span>{item.entity} ({item.regulator})</span><button type="button" className="board-quick__secondary" onClick={()=>evidenceBasket.remove(item.id)}>Remove</button></div>)}</div> : null}{evidenceBasket.items.length ? <button type="button" className="board-quick__secondary board-quick__secondary--full" onClick={evidenceBasket.clear}>Clear selected evidence</button> : <small>Open a case anywhere in RegActions and choose Add to board pack.</small>}</fieldset></details>
          <details className="board-quick__group" open={assuranceMode}><summary>Optional assurance inputs</summary><fieldset><legend className="sr-only">Optional assurance inputs</legend><p className="board-quick__field-note">The quick brief does not assess your controls. Add explicit responses only if you want a control-readiness conclusion in the preview and PDF.</p><button type="button" className="board-quick__secondary board-quick__secondary--full" onClick={()=>setAssuranceMode((current)=>!current)}>{assuranceMode?"Return to external-pressure brief":"Add control evidence"}</button>{assuranceMode?<small>{controlSummary.assessedControlCount} of {controls.length} controls assessed. Readiness remains unassessed until all are completed.</small>:null}</fieldset></details>
          {status && <div className="board-quick__status" role="status">{status}</div>}
          <button type="button" className="board-quick__download board-quick__download--full" onClick={downloadPack} disabled={loading || Boolean(error) || !serverPack || unresolvedSelectedCases.length > 0 || downloading}>{loading||downloading?<LoaderCircle className="spin" size={18}/>:<FileText size={18}/>} {downloading?"Creating PDF...":"Create and download pack"} <ArrowRight size={17}/></button>
          <button type="button" className="board-quick__secondary board-quick__secondary--full" onClick={openAdvisoryRequest}><Mail size={16}/> Optional advisory request</button>
        </aside>

        <div className="board-quick__preview">
          <div className="board-quick__preview-heading"><div><span>Live preview</span>{error || loading || !serverPack ? <h2>{safeProfile.firmName}</h2> : null}</div><span>{totalConsidered.toLocaleString("en-GB")} actions considered</span></div>
          {error ? <div className="board-quick__empty">The live evidence could not be loaded. Please refresh before creating a pack.</div> : loading || !serverPack ? <div className="board-quick__empty"><LoaderCircle className="spin"/> Building the evidence view...</div> : <><BoardPackDashboard pack={{ ...pack, profile: { ...pack.profile, firmName: safeProfile.firmName } }} profileSummary={`${archetype.label} under a ${boardFocus.label.toLowerCase()} lens.`} archetypeLabel={archetype.label} boardFocusLabel={boardFocus.label} generatedLabel={generatedLabel} confidentialityLabel="Board / Risk Committee Use" clientLabel="" analystNote="" workingMode={assuranceMode} lowerConfidenceCodes={lowerConfidenceCodes} controlSummary={controlSummary} controlChecklist={controls} controlStatuses={effectiveControlStatuses} onControlStatusChange={(controlId,nextStatus)=>setControlStatuses({...controlStatuses,[controlId]:nextStatus})}
            record={
            <section className="board-pack-dashboard__card board-pack-dashboard__card--wide">
              <div className="board-pack-dashboard__card-heading"><ListChecks size={19}/><h2>Committee actions and decision record</h2></div>
              <p>Suggested actions are prompts for committee ownership, not firm-specific remediation findings. These notes stay in this browser and are not included in a shared draft.</p>
              {boardActions.map((action) => {
                const key = action.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
                const entry = actionTracker[key] ?? { owner: "", deadline: "", status: "not-started" as const };
                return <div className="board-pack-dashboard__action-row" key={key}><strong>{action}</strong><label>Owner<input value={entry.owner} onChange={(event)=>setActionTracker({...actionTracker,[key]:{...entry,owner:event.target.value}})} placeholder="Role or name"/></label><label>Deadline<input type="date" value={entry.deadline} onChange={(event)=>setActionTracker({...actionTracker,[key]:{...entry,deadline:event.target.value}})}/></label><label>Status<select value={entry.status} onChange={(event)=>setActionTracker({...actionTracker,[key]:{...entry,status:event.target.value as BoardActionEntry["status"]}})}><option value="not-started">Not started</option><option value="in-progress">In progress</option><option value="complete">Complete</option></select></label></div>;
              })}
              <label className="board-pack-dashboard__decision-notes">Committee decision notes<textarea value={committeeDecisionNotes} onChange={(event)=>setCommitteeDecisionNotes(event.target.value)} rows={4} placeholder="Record the decision, rationale, challenge, and follow-up required."/></label>
              <div className="board-pack-dashboard__comparison"><div><strong>Previous saved pack comparison</strong><span>{savedSnapshot ? `Saved ${new Intl.DateTimeFormat("en-GB",{dateStyle:"medium",timeStyle:"short"}).format(new Date(savedSnapshot.savedAt))}: ${savedSnapshot.relevantActionCount} in-scope actions; ${savedSnapshot.evidenceSufficient === true ? `${getExposureBandLabel(savedSnapshot.exposureBand)} verified external-pressure band.` : "no pressure conclusion (verification threshold not met or saved state unknown)."}` : "No comparison baseline saved on this device."}</span>{savedSnapshot ? savedSnapshot.scopeKey === currentSnapshot.scopeKey ? <><span>Same scope — current: {pack.relevantActionCount} matched actions ({pack.relevantActionCount - savedSnapshot.relevantActionCount >= 0 ? "+" : ""}{pack.relevantActionCount - savedSnapshot.relevantActionCount}); {pack.evidenceSufficient ? `${getExposureBandLabel(pack.exposureBand)} verified pressure band` : "Evidence gap; no pressure conclusion"}.</span>{pack.evidenceSufficient && savedSnapshot.evidenceSufficient === true ? <span>Theme changes: {pack.topThemes.map((theme)=>`${theme.shortLabel} ${theme.matchedActions-(savedSnapshot.themeCounts[theme.id]??0)>=0?"+":""}${theme.matchedActions-(savedSnapshot.themeCounts[theme.id]??0)}`).join(" · ")}</span> : null}</> : <span>Scope differs; save a new baseline before comparing action counts.</span> : null}</div><button type="button" className="board-quick__secondary" onClick={()=>setSavedSnapshot(currentSnapshot)}>Save current pack as comparison baseline</button></div>
            </section>
            }/></>}
        </div>
      </section>

      <div className="board-quick__footer"><span>Generated by RegActions from public regulatory evidence.</span><span>Need a tailored board advisory pack? <a href="https://memaconsultants.com" target="_blank" rel="noreferrer">MEMA Consultants</a></span></div>

      {leadOpen && <div className="board-lead" role="dialog" aria-modal="true" aria-labelledby="board-lead-title"><button className="board-lead__scrim" type="button" onClick={()=>!submitting&&setLeadOpen(false)} aria-label="Close advisory form"/><form className="board-lead__panel" onSubmit={submitAdvisoryRequest}><header><div><span>Optional next step</span><h2 id="board-lead-title">Request tailored board advisory</h2><p>Your PDF remains available without this form. Use it only if you want the MEMA board advisory team to follow up.</p></div><button type="button" onClick={()=>setLeadOpen(false)} disabled={submitting} aria-label="Close"><X/></button></header><div className="board-lead__fields"><label>Your name<input required autoComplete="name" value={lead.name} onChange={(event)=>setLead({...lead,name:event.target.value})}/></label><label>Work email<input required type="email" autoComplete="email" value={lead.email} onChange={(event)=>setLead({...lead,email:event.target.value})}/></label><label>Organisation<input required autoComplete="organization" value={lead.organisation} onChange={(event)=>setLead({...lead,organisation:event.target.value})}/></label><label className="board-lead__honeypot" aria-hidden="true">Website<input tabIndex={-1} autoComplete="off" value={lead.website} onChange={(event)=>setLead({...lead,website:event.target.value})}/></label><label className="board-lead__consent"><input required type="checkbox" checked={lead.consent} onChange={(event)=>setLead({...lead,consent:event.target.checked})}/><span>I have read the privacy notice and agree to RegActions and MEMA Consultants processing these details to record and respond to this board advisory request.</span></label><label className="board-lead__consent"><input type="checkbox" checked={lead.marketingConsent} onChange={(event)=>setLead({...lead,marketingConsent:event.target.checked})}/><span>RegActions and MEMA Consultants may contact me by email about relevant board advisory services. This is optional and I can withdraw consent at any time.</span></label><p className="board-lead__privacy"><LockKeyhole size={13}/> Your details are not placed in the PDF or share URLs. See our <Link to="/privacy">privacy notice</Link>.</p>{status&&<div className="board-quick__status" role="alert">{status}</div>}<button className="board-quick__download board-quick__download--full" type="submit" disabled={submitting}>{submitting?<LoaderCircle className="spin" size={18}/>:<Mail size={18}/>} {submitting?"Sending request...":"Send advisory request"}</button></div></form></div>}
    </div>
  );
}
