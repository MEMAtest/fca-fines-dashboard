import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { fetchAgenticWorkbench, fetchEnforcementBriefing, type AgenticWorkbenchResponse, type EnforcementBriefingResponse } from "../api.js";
import { useEvidenceModal } from "../components/EvidenceModalProvider.js";
import { ArtImage } from "../components/research/ArtImage.js";
import { RESEARCH_ART } from "../data/researchArt.js";
import { useSEO } from "../hooks/useSEO.js";
import { trackEvent } from "../utils/analytics.js";
import { buildEvidenceCase } from "../utils/evidenceCase.js";
import { BriefingView } from "./intelligence/BriefingView.js";
import { ChooseStep } from "./intelligence/ChooseStep.js";
import { EXAMPLE_FIRM, FirmStep, type Firm } from "./intelligence/FirmStep.js";
import { Step, Tracker, type StepState } from "./intelligence/Step.js";
import { buildCopyText, describeChoices, firstChoices, splitTerms, type Choices } from "./intelligence/model.js";
import "../styles/journal.css";

export function Intelligence() {
  const { openEvidence } = useEvidenceModal();
  useSEO({
    title: "Enforcement Briefing | RegActions",
    description: "Generate cited enforcement briefings and recurring themes from RegActions regulatory action data.",
    keywords: "agentic compliance intelligence, enforcement briefing, MLRO enforcement themes, regulatory fines AI",
    canonicalPath: "/intelligence",
    ogTitle: "Enforcement Briefing - RegActions",
    ogDescription: "Generate cited enforcement pattern briefings for compliance teams.",
    ogType: "website",
    ogImage: "https://regactions.com/og-image.png",
  });

  const [open, setOpen] = useState<1 | 2 | 3>(1);
  const [choices, setChoices] = useState<Choices>(firstChoices);
  /** The choices the shown briefing was made from. */
  const [used, setUsed] = useState<Choices | null>(null);
  const [result, setResult] = useState<EnforcementBriefingResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState<boolean | "failed">(false);
  const [firm, setFirm] = useState<Firm>(EXAMPLE_FIRM);
  const [firmResult, setFirmResult] = useState<AgenticWorkbenchResponse | null>(null);
  const [firmLoading, setFirmLoading] = useState(false);
  const [firmError, setFirmError] = useState<string | null>(null);

  const headings = [useRef<HTMLHeadingElement>(null), useRef<HTMLHeadingElement>(null), useRef<HTMLHeadingElement>(null)];
  const [moved, setMoved] = useState(0);
  const goTo = (step: 1 | 2 | 3) => {
    setOpen(step);
    setMoved((count) => count + 1);
  };
  // After a step changes, take the reader (and the keyboard) to it. Not on first load.
  useEffect(() => {
    if (!moved) return;
    const heading = headings[open - 1].current;
    heading?.focus({ preventScroll: true });
    heading?.closest("section")?.scrollIntoView?.({ block: "start" });
  }, [moved]); // eslint-disable-line react-hooks/exhaustive-deps

  async function generate() {
    setLoading(true);
    setError(null);
    setCopied(false);
    try {
      const next = await fetchEnforcementBriefing({
        dateFrom: choices.dateFrom,
        dateTo: choices.dateTo,
        regulator: choices.regulator || undefined,
        personaId: choices.personaId || undefined,
        query: choices.query.trim() || undefined,
        currency: choices.currency,
        limit: 45,
      });
      setResult(next);
      setUsed(choices);
      setFirmResult(null);
      goTo(2);
      trackEvent("briefing_generated", { surface: "intelligence_workspace", result_status: next.fallbackUsed ? "deterministic" : "model" });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to generate briefing.");
    } finally {
      setLoading(false);
    }
  }

  async function checkFirm() {
    setFirmLoading(true);
    setFirmError(null);
    setFirmResult(null);
    const scope = used ?? choices;
    try {
      setFirmResult(await fetchAgenticWorkbench({
        dateFrom: scope.dateFrom,
        dateTo: scope.dateTo,
        regulator: scope.regulator || undefined,
        profile: {
          profileName: firm.profileName,
          personaId: firm.personaId || undefined,
          jurisdictions: splitTerms(firm.jurisdictions),
          regulators: scope.regulator ? [scope.regulator] : undefined,
          products: splitTerms(firm.products),
          riskFlags: splitTerms(firm.riskFlags),
        },
        controlFramework: firm.controlFramework,
        researchQuestion: firm.researchQuestion,
        lookbackDays: 30,
      }));
    } catch (err) {
      setFirmError(err instanceof Error ? err.message : "Unable to run agentic workbench.");
    } finally {
      setFirmLoading(false);
    }
  }

  async function copyBriefing() {
    if (!result) return;
    try {
      await navigator.clipboard.writeText(buildCopyText(result));
      setCopied(true);
    } catch {
      setCopied("failed");
    }
  }

  function openCitation(citation: EnforcementBriefingResponse["citations"][number]) {
    openEvidence(buildEvidenceCase({
      id: citation.actionId,
      entity: citation.firm,
      regulator: citation.regulator,
      dateIssued: citation.dateIssued,
      currency: result?.filters.currency || "GBP",
      summary: citation.title,
      source_url: citation.url,
    }, "intelligence_briefing"));
  }

  const found = result && result.datasetSummary.matchedActions > 0;
  const states: StepState[] = [
    open === 1 ? "current" : used ? "done" : "later",
    open === 2 ? "current" : result ? "done" : "later",
    open === 3 ? "current" : "later",
  ];
  // Without a briefing, step 1 was skipped rather than done.
  if (open === 3 && !used) states[0] = "later";

  return (
    <div className="rj ib">
      <div className="rj-wrap">
        <header className="ib-masthead">
          <div>
            <p className="rj-kicker">RegActions Research</p>
            <h1>Enforcement Briefing</h1>
            <p>A cited briefing on the cases you choose, then a check against your firm. Setting it up takes about a minute.</p>
          </div>
          <ArtImage art={RESEARCH_ART.anatomy} lead quiet />
        </header>

        <Tracker states={states} />

        <Step
          ref={headings[0]}
          number={1}
          state={states[0] === "later" ? "done" : states[0]}
          todo="Pick a starting point."
          why="It decides which cases are read, so the briefing is about your world."
          summary={used ? describeChoices(used) : "No cases chosen yet."}
          change={open !== 1 ? { label: used ? "Change" : "Choose cases", onClick: () => goTo(1) } : undefined}
        >
          <ChooseStep choices={choices} onChange={setChoices} onSubmit={() => void generate()} loading={loading} error={error} />
        </Step>

        <Step
          ref={headings[1]}
          number={2}
          state={states[1]}
          todo={result ? "Start with the first story." : "Choose your cases first."}
          why={result ? "Each one says what happened, why it matters and what to do, with the cases behind it." : "Your briefing will appear here: a summary, the stories in priority order, watch-points and cited cases."}
          summary={result ? `Prepared from ${result.datasetSummary.matchedActions.toLocaleString("en-GB")} matching actions.` : undefined}
          change={result && open !== 2 ? { label: "Show briefing", onClick: () => goTo(2) } : undefined}
        >
          {open === 2 && result && (found
            ? <BriefingView result={result} copied={copied} onCopy={() => void copyBriefing()} onOpen={openCitation} onNext={() => goTo(3)} />
            : (
              <div className="ib-empty">
                <p><b>No cases matched.</b> Try wider dates, another regulator or a broader theme.</p>
                <button type="button" className="rj-button rj-button--solid ib-primary" onClick={() => goTo(1)}>Change my choices</button>
              </div>
            ))}
        </Step>

        <Step
          ref={headings[2]}
          number={3}
          state={states[2]}
          todo={open === 3 ? "Describe your firm." : "Read your briefing first."}
          why={open === 3 ? "You get the gaps to close, what changed recently and an answer to your question." : "Here you will compare the cases with your products, risks and controls."}
          change={open !== 3 ? { label: "Go straight to the firm check", onClick: () => goTo(3) } : undefined}
        >
          {open === 3 && <FirmStep firm={firm} onChange={setFirm} onSubmit={() => void checkFirm()} loading={firmLoading} error={firmError} result={firmResult} />}
        </Step>

        <nav className="ib-links" aria-label="More on briefings">
          <Link to="/board-pack">Board pack</Link>
          <Link to="/methodology/enforcement">Methodology</Link>
          <Link to="/regulators">Regulator directory</Link>
        </nav>
      </div>
    </div>
  );
}
