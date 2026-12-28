import {
  AlertCircle,
  BarChart3,
  CheckCircle2,
  CircleHelp,
  ClipboardCheck,
  FileSearch,
  Landmark,
  ListChecks,
  ShieldCheck,
  Target,
  TrendingUp,
  Users,
} from "lucide-react";
import { useId, useState, type KeyboardEvent, type ReactNode } from "react";
import RegulatorMark from "./RegulatorMark.js";
import type {
  ControlChallengeSummary,
  ControlChecklistItem,
  ControlStatus,
  BoardPackResult,
} from "../utils/boardIntelligence.js";
import { getExposureBandLabel } from "../utils/boardIntelligence.js";
import { BOARD_PACK_COUNTRY_EVIDENCE_SCOPE, getBoardPackCountryEvidence } from "../data/boardPackCountryEvidence.js";
import "../styles/board-pack-dashboard.css";
import "../styles/board-pack-tabs.css";

interface BoardPackDashboardProps {
  pack: BoardPackResult;
  profileSummary: string;
  archetypeLabel: string;
  boardFocusLabel: string;
  generatedLabel: string;
  confidentialityLabel: string;
  clientLabel: string;
  analystNote: string;
  workingMode: boolean;
  readOnly?: boolean;
  lowerConfidenceCodes: string[];
  controlSummary: ControlChallengeSummary | null;
  controlChecklist: ControlChecklistItem[];
  controlStatuses: Record<string, ControlStatus>;
  onControlStatusChange: (controlId: string, status: ControlStatus) => void;
  /** The owner's actions and decision notes, which live with the builder. */
  record?: ReactNode;
}

const TABS = [
  { id: "summary", label: "Summary" },
  { id: "evidence", label: "Evidence" },
  { id: "actions", label: "Controls and questions" },
  { id: "record", label: "Committee record" },
  { id: "sources", label: "Sources and method" },
] as const;
type TabId = (typeof TABS)[number]["id"];

const DRIVER_COLOURS = ["#ef4444", "#f97316", "#eab308", "#22c55e", "#3b82f6"];

const CONTROL_STATUS_OPTIONS: ControlStatus[] = [
  "unassessed",
  "not-tested",
  "needs-work",
  "evidence-partial",
  "evidenced",
];

function getStatusLabel(status: ControlStatus) {
  if (status === "unassessed") return "Unassessed";
  if (status === "needs-work") return "Needs work";
  if (status === "evidence-partial") return "Partially evidenced";
  if (status === "evidenced") return "Evidenced";
  return "Not tested";
}

function formatDate(value: string | null) {
  if (!value) return "Date not recorded";
  return new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(new Date(value));
}

function buildDriverGradient(scores: number[]) {
  const safeScores = scores.map((score) => Math.max(score, 1));
  const total = safeScores.reduce((sum, score) => sum + score, 0) || 1;
  let cursor = 0;
  const stops = safeScores.map((score, index) => {
    const start = cursor;
    cursor += (score / total) * 100;
    return `${DRIVER_COLOURS[index % DRIVER_COLOURS.length]} ${start.toFixed(1)}% ${cursor.toFixed(1)}%`;
  });
  return `conic-gradient(${stops.join(", ")})`;
}

export function BoardPackDashboard({
  pack,
  profileSummary,
  archetypeLabel,
  boardFocusLabel,
  generatedLabel,
  confidentialityLabel,
  clientLabel,
  analystNote,
  workingMode,
  readOnly = false,
  lowerConfidenceCodes,
  controlSummary,
  controlChecklist,
  controlStatuses,
  onControlStatusChange,
  record,
}: BoardPackDashboardProps) {
  // One section on screen at a time. The others are only hidden on screen, so printing gives the whole pack.
  // Someone who arrives with cases already picked sees those first.
  const [chosen, setTab] = useState<TabId | null>(null);
  const tab: TabId = chosen ?? (pack.selectedCases.length > 0 ? "evidence" : "summary");
  const tabsId = useId();
  const tabs = TABS.filter((item) => item.id !== "record" || record);
  const onTabKey = (event: KeyboardEvent<HTMLDivElement>) => {
    const at = tabs.findIndex((item) => item.id === tab);
    const to = event.key === "ArrowRight" ? at + 1 : event.key === "ArrowLeft" ? at - 1
      : event.key === "Home" ? 0 : event.key === "End" ? tabs.length - 1 : null;
    if (to === null) return;
    event.preventDefault();
    const next = tabs[(to + tabs.length) % tabs.length].id;
    setTab(next);
    document.getElementById(`${tabsId}-${next}`)?.focus();
  };
  const panelProps = (id: TabId) => ({
    id: `${tabsId}-${id}-panel`,
    role: "tabpanel",
    "aria-labelledby": `${tabsId}-${id}`,
    className: `board-pack-panel${tab === id ? "" : " is-off"}`,
  });
  const driverThemes = pack.topThemes.slice(0, 5);
  const driverTotal =
    driverThemes.reduce((sum, theme) => sum + theme.matchedActions, 0) || 1;
  const actionItems = [...pack.recommendedActions, ...pack.nextSteps].filter(
    (item, index, all) => all.indexOf(item) === index,
  );

  return (
    <div className="board-pack-dashboard">
      <header className="board-pack-dashboard__profile-header">
        <div>
          <span className="board-pack-dashboard__eyebrow">
            Board intelligence pack
          </span>
          <h2>{pack.profile.firmName}</h2>
          {clientLabel && (
            <p className="board-pack-dashboard__client">
              Prepared for {clientLabel}
            </p>
          )}
          <p>{profileSummary}</p>
          <div className="board-pack-dashboard__chips">
            <span>{archetypeLabel}</span>
            <span>{boardFocusLabel}</span>
            <span>Generated {generatedLabel}</span>
            <span>{confidentialityLabel}</span>
          </div>
        </div>
        <div className="board-pack-dashboard__headline-score">
          <span>Evidence-led pressure</span>
          <strong>{pack.evidenceSufficient ? getExposureBandLabel(pack.exposureBand) : "Evidence gap"}</strong>
          <em
            className={`board-pack-dashboard__band board-pack-dashboard__band--${pack.exposureBand}`}
          >
            {pack.evidenceSufficient ? `${getExposureBandLabel(pack.exposureBand)} external pressure` : "No conclusion"}
          </em>
          <small>{pack.verifiedEvidenceCount} verified of {pack.relevantActionCount} in-scope actions</small>
        </div>
      </header>

      <section
        className="board-pack-dashboard__kpis"
        aria-label="Board pack key indicators"
      >
        <article>
          <FileSearch size={18} />
          <span>Verified evidence</span>
          <strong>{pack.verifiedEvidenceCount}</strong>
          <small>of {pack.relevantActionCount} in-scope actions</small>
        </article>
        <article>
          <ShieldCheck size={18} />
          <span>Control readiness</span>
          <strong>
            {controlSummary
              ? controlSummary.readinessBand
                ? getExposureBandLabel(controlSummary.readinessBand)
                : "Unassessed"
              : "Unassessed"}
          </strong>
          <small>
            {controlSummary?.challengeHeadline ??
              "Control evidence review required"}
          </small>
        </article>
        <article>
          <ClipboardCheck size={18} />
          <span>Assessed controls</span>
          <strong>{controlSummary?.assessedControlCount ?? 0}</strong>
          <small>Based only on supplied responses</small>
        </article>
        <article>
          <FileSearch size={18} />
          <span>Control prompts</span>
          <strong>{controlChecklist.length}</strong>
          <small>Evidence requests for management</small>
        </article>
      </section>

      {lowerConfidenceCodes.length > 0 && (
        <div className="board-pack-dashboard__coverage-warning">
          <AlertCircle size={17} />
          <span>
            Directional source coverage applies to{" "}
            {lowerConfidenceCodes.join(", ")}. Validate material decisions
            against the linked official evidence.
          </span>
        </div>
      )}

      {!pack.evidenceSufficient && (
        <div className="board-pack-dashboard__coverage-warning">
          <AlertCircle size={17} />
          <span>
            Evidence-gap brief: fewer than three verified case-level sources match this scope. No committee-level exposure conclusion or peer comparison is presented.
          </span>
        </div>
      )}

      <div className="board-pack-tabs" role="tablist" aria-label="Sections of the pack" onKeyDown={onTabKey}>
        {tabs.map((item) => (
          <button key={item.id} id={`${tabsId}-${item.id}`} type="button" role="tab" aria-selected={tab === item.id} aria-controls={`${tabsId}-${item.id}-panel`} tabIndex={tab === item.id ? 0 : -1} onClick={() => setTab(item.id)}>
            {item.label}
          </button>
        ))}
      </div>

      <div {...panelProps("summary")}>
        <div className="board-pack-dashboard__grid">
        <div className="board-pack-summary board-pack-dashboard__card--wide">
          <div>
        <section className="board-pack-dashboard__card board-pack-dashboard__card--takeaways">
          <div className="board-pack-dashboard__card-heading">
            <Target size={19} />
            <h2>Executive takeaways</h2>
          </div>
          <ul className="board-pack-dashboard__check-list">
            {pack.executiveSummaryBullets.slice(0, 4).map((bullet) => (
              <li key={bullet}>
                <CheckCircle2 size={15} />
                {bullet}
              </li>
            ))}
          </ul>
        </section>
        <section className="board-pack-dashboard__card">
          <div className="board-pack-dashboard__card-heading">
            <TrendingUp size={19} />
            <h2>Why this matters now</h2>
          </div>
          <ul className="board-pack-dashboard__plain-list">
            {pack.whyNowBullets.slice(0, 4).map((bullet) => (
              <li key={bullet}>{bullet}</li>
            ))}
          </ul>
        </section>
          </div>
          <div>
        <section className="board-pack-dashboard__card">
          <div className="board-pack-dashboard__card-heading">
            <BarChart3 size={19} />
            <h2>{pack.evidenceSufficient ? "Exposure drivers" : "Matched themes — evidence gap"}</h2>
          </div>
          {!pack.evidenceSufficient ? <p>Fewer than three verified case sources match this scope. Theme matches are shown as unverified research leads only; no theme-level pressure conclusion is available.</p> : <div className="board-pack-dashboard__drivers">
            <div
              className="board-pack-dashboard__donut"
              style={{
                background: buildDriverGradient(
                  driverThemes.map((theme) => theme.matchedActions),
                ),
              }}
              role="img"
              aria-label="Share of exposure by leading theme"
            >
              <div>
                <strong>{pack.relevantActionCount}</strong>
                <span>Actions</span>
              </div>
            </div>
            <ol className="board-pack-dashboard__legend">
              {driverThemes.map((theme, index) => (
                <li key={theme.id}>
                  <i style={{ background: DRIVER_COLOURS[index] }} />
                  <span>{theme.shortLabel}</span>
                  <strong>
                    {Math.round((theme.matchedActions / driverTotal) * 100)}
                    %
                  </strong>
                </li>
              ))}
            </ol>
          </div>}
        </section>
          <div className="board-pack-dashboard__conclusion">
            <strong>Key conclusion</strong>
            <p>{pack.summaryHeadline}</p>
          </div>
          </div>
        </div>
        {analystNote.trim() && (
          <section className="board-pack-dashboard__card board-pack-dashboard__card--wide board-pack-dashboard__advisory">
            <div className="board-pack-dashboard__card-heading">
              <FileSearch size={19} />
              <h2>MEMA advisory note</h2>
            </div>
            <p>{analystNote}</p>
          </section>
        )}
        </div>
      </div>

      <div {...panelProps("evidence")}>
        <div className="board-pack-dashboard__grid">
        {pack.selectedCases.length > 0 && (
          <section className="board-pack-dashboard__card board-pack-dashboard__card--wide">
            <div className="board-pack-dashboard__card-heading">
              <FileSearch size={19} />
              <h2>Cases selected for this pack</h2>
            </div>
            <div className="board-pack-dashboard__signals">
              {pack.selectedCases.map((caseStudy) => (
                <div key={caseStudy.id}>
                  <i />
                  <span><strong>{caseStudy.regulator}: {caseStudy.firm}</strong><small>{caseStudy.breachType ?? caseStudy.reason}</small></span>
                  {caseStudy.controlMatches?.length ? <span className="board-pack-dashboard__selected-control-evidence">{caseStudy.controlMatches.map((match, index) => <span key={`${match.code}-${match.basis}-${index}`}><strong>{match.label}</strong> <small>{match.basis === "stored_summary" ? "Stored summary match" : "Approved official passage"}: {match.passage}</small>{match.sourceUrl ? <a href={match.sourceUrl} target="_blank" rel="noreferrer">Open official passage source</a> : null}{match.contentHash ? <small>Source content hash: {match.contentHash}</small> : null}</span>)}</span> : null}
                  <time dateTime={caseStudy.dateIssued}>{formatDate(caseStudy.dateIssued)}</time>
                </div>
              ))}
            </div>
          </section>
        )}
        <section className="board-pack-dashboard__card">
          <div className="board-pack-dashboard__card-heading">
            <Users size={19} />
            <h2>Evidence coverage</h2>
          </div>
          <div className="board-pack-dashboard__comparison">
            <div>
              <span>In-scope actions</span>
              <strong>{pack.relevantActionCount}</strong>
              <small>{pack.activeRegulatorCount} regulators in the selected perimeter</small>
            </div>
            {pack.pillarScores.slice(0, 3).map((pillar) => (
              <div key={pillar.id}>
                <span>{pillar.label}</span>
                <strong>{pillar.actionCount}</strong>
                <small>{pillar.actionCount} matched actions</small>
              </div>
            ))}
          </div>
        </section>
        <section className="board-pack-dashboard__card">
          <div className="board-pack-dashboard__card-heading">
            <Landmark size={19} />
            <h2>{pack.evidenceSufficient ? "Top regulators shaping this profile" : "Regulators represented in matched records"}</h2>
          </div>
          <div className="board-pack-dashboard__regulators">
            {pack.regulatorSignals.slice(0, 5).map((signal) => (
              <div key={signal.code}>
                <RegulatorMark
                  regulator={signal.code}
                  label={signal.label}
                  size="small"
                  decorative
                />
                <span>
                  <strong>{signal.code}</strong>
                  <small>{signal.label}</small>
                </span>
                <em
                  className={`board-pack-dashboard__band board-pack-dashboard__band--${signal.band}`}
                >
                  {pack.evidenceSufficient ? getExposureBandLabel(signal.band) : "No conclusion"}
                </em>
              </div>
            ))}
          </div>
        </section>
        <section className="board-pack-dashboard__card">
          <div className="board-pack-dashboard__card-heading">
            <TrendingUp size={19} />
            <h2>Selected enforcement comparators</h2>
          </div>
          <div className="board-pack-dashboard__signals">
            {pack.notableCases.slice(0, 5).map((caseStudy) => (
              <div key={caseStudy.id}>
                <i />
                <span>
                  <strong>
                    {caseStudy.regulator}: {caseStudy.firm}
                  </strong>
                  <small>{caseStudy.breachType ?? caseStudy.reason}</small>
                </span>
                <time dateTime={caseStudy.dateIssued}>
                  {formatDate(caseStudy.dateIssued)}
                </time>
              </div>
            ))}
          </div>
        </section>
        <section className="board-pack-dashboard__card">
          <div className="board-pack-dashboard__card-heading">
            <AlertCircle size={19} />
            <h2>Key scenarios</h2>
          </div>
          <div className="board-pack-dashboard__scenario-list">
            {pack.scenarios.slice(0, 4).map((scenario) => (
              <article key={scenario.themeId}>
                <div>
                  <strong>{scenario.themeLabel}</strong>
                  <small>{scenario.headline}</small>
                </div>
                <em
                  className={`board-pack-dashboard__band board-pack-dashboard__band--${scenario.band}`}
                >
                  {getExposureBandLabel(scenario.band)}
                </em>
              </article>
            ))}
          </div>
        </section>
        <section className="board-pack-dashboard__card board-pack-dashboard__card--wide">
          <div className="board-pack-dashboard__card-heading">
            <FileSearch size={19} />
            <h2>Key evidence</h2>
          </div>
          <ul className="board-pack-dashboard__evidence">
            <li>
              <strong>{pack.relevantActionCount}</strong>
              <span>matched enforcement actions analysed</span>
            </li>
            <li>
              <strong>{pack.recentActionCount}</strong>
              <span>actions in the recent analysis window</span>
            </li>
            <li>
              <strong>{pack.activeRegulatorCount}</strong>
              <span>regulators represented in scope</span>
            </li>
            <li>
              <strong>{pack.notableCases.length}</strong>
              <span>priority cases selected for board challenge</span>
            </li>
          </ul>
        </section>
        </div>
      </div>

      <div {...panelProps("actions")}>
        <div className="board-pack-dashboard__grid">
        <section className="board-pack-dashboard__card">
          <div className="board-pack-dashboard__card-heading">
            <ClipboardCheck size={19} />
            <h2>Control evidence prompts</h2>
          </div>
          <div className="board-pack-dashboard__control-list">
            {controlChecklist.slice(0, workingMode ? 8 : 5).map((item) => {
              const status = controlStatuses[item.id] ?? item.defaultStatus;
              return (
                <div key={item.id}>
                  <span>
                    <strong>{item.control}</strong>
                    <small>{item.themeLabel}</small>
                  </span>
                  {workingMode && !readOnly ? (
                    <select
                      value={status}
                      onChange={(event) =>
                        onControlStatusChange(
                          item.id,
                          event.target.value as ControlStatus,
                        )
                      }
                      aria-label={`Control status for ${item.control}`}
                    >
                      {CONTROL_STATUS_OPTIONS.map((option) => (
                        <option key={option} value={option}>
                          {getStatusLabel(option)}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <em
                      className={`board-pack-dashboard__status board-pack-dashboard__status--${status}`}
                    >
                      {getStatusLabel(status)}
                    </em>
                  )}
                </div>
              );
            })}
          </div>
        </section>
        <section className="board-pack-dashboard__card">
          <div className="board-pack-dashboard__card-heading">
            <ListChecks size={19} />
            <h2>Actions for next committee cycle</h2>
          </div>
          <ol className="board-pack-dashboard__actions">
            {actionItems.slice(0, 5).map((action, index) => (
              <li key={action}>
                <span>{index < 2 ? "P1" : "P2"}</span>
                <p>{action}</p>
                <strong>{index + 1}</strong>
              </li>
            ))}
          </ol>
        </section>
        <section className="board-pack-dashboard__card board-pack-dashboard__card--questions">
          <div className="board-pack-dashboard__card-heading">
            <CircleHelp size={19} />
            <h2>Board challenge agenda</h2>
          </div>
          <ul>
            {pack.boardQuestions.slice(0, 4).map((question) => (
              <li key={question}>{question}</li>
            ))}
          </ul>
        </section>
        <section className="board-pack-dashboard__card board-pack-dashboard__card--responses">
          <div className="board-pack-dashboard__card-heading">
            <ShieldCheck size={19} />
            <h2>Recommended management responses</h2>
          </div>
          <ul className="board-pack-dashboard__check-list">
            {pack.recommendedActions.slice(0, 5).map((action) => (
              <li key={action}>
                <CheckCircle2 size={15} />
                {action}
              </li>
            ))}
          </ul>
        </section>
        </div>
      </div>

      {record ? <div {...panelProps("record")}>{record}</div> : null}

      <div {...panelProps("sources")}>
      <section className="board-pack-dashboard__card" aria-labelledby="board-pack-country-evidence">
        <div className="board-pack-dashboard__card-heading">
          <FileSearch size={18} aria-hidden="true" />
          <h2 id="board-pack-country-evidence">Country-risk source evidence</h2>
        </div>
        <p>{BOARD_PACK_COUNTRY_EVIDENCE_SCOPE}</p>
        <div className="board-pack-dashboard__grid">
          {getBoardPackCountryEvidence().map((entry) => (
            <article key={entry.id} className="board-pack-dashboard__card">
              <h3>{entry.title}</h3>
              <p><strong>{entry.statusLabel}</strong></p>
              <p>{entry.dates}</p>
              {entry.check && <p>{entry.check}</p>}
              <p>{entry.limitation}</p>
              <ul>{entry.sources.map(({ label, url }) => (
                <li key={url}><a href={url} target="_blank" rel="noreferrer">{label}</a></li>
              ))}</ul>
            </article>
          ))}
        </div>
      </section>

        <div className="board-pack-dashboard__grid">
        <section className="board-pack-dashboard__card board-pack-dashboard__card--wide board-pack-dashboard__appendix">
          <div className="board-pack-dashboard__card-heading">
            <ListChecks size={19} />
            <h2>Appendix</h2>
          </div>
          <div>
            <details>
              <summary>Methodology</summary>
              <ul>
                {pack.appendix.methodology.map((note) => (
                  <li key={note}>{note}</li>
                ))}
              </ul>
            </details>
            <details>
              <summary>Scenario notes</summary>
              <ul>
                {pack.appendix.scenarioNotes.map((note) => (
                  <li key={note}>{note}</li>
                ))}
              </ul>
            </details>
            <details>
              <summary>Supporting case file</summary>
              <ul>
                {pack.appendix.fullCaseList
                  .slice(0, workingMode ? 12 : 6)
                  .map((caseStudy) => (
                    <li key={caseStudy.id}>
                      {caseStudy.regulator}: {caseStudy.firm}
                    </li>
                  ))}
              </ul>
            </details>
          </div>
        </section>
        </div>
      </div>

      <div className="board-pack-dashboard__footer">
        <span>
          Based on selected scope and linked regulatory evidence. Analysis generated{" "}
          {generatedLabel}.
        </span>
        <strong>{confidentialityLabel}</strong>
      </div>
    </div>
  );
}
