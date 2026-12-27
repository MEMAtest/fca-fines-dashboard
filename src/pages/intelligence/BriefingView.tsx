/** The briefing itself, read like a weekly journal: what happened, why it matters, what to do. */
import { ArrowRight, Clipboard, ExternalLink } from "lucide-react";
import { Link } from "react-router-dom";
import type { EnforcementBriefingResponse } from "../../api.js";
import { formatBreachCategory } from "../../utils/labelConversion.js";
import { describeGenerationBoundary, formatAmount, formatDate } from "./model.js";

type Citation = EnforcementBriefingResponse["citations"][number];

const citationNumber = (id: string) => {
  const numeric = Number(id.replace(/^\D+/, ""));
  return Number.isFinite(numeric) ? numeric : Number.MAX_SAFE_INTEGER;
};

/** The cases the briefing points at, then enough others to make twelve. */
function shownCitations(result: EnforcementBriefingResponse): Citation[] {
  const referenced = new Set([
    ...result.briefing.keyThemes.flatMap((theme) => theme.evidenceIds),
    ...result.briefing.notablePrecedents.flatMap((item) => item.citationId ?? []),
  ]);
  const selected = new Map<string, Citation>();
  for (const citation of result.citations) {
    if (referenced.has(citation.id) || selected.size < 12) selected.set(citation.id, citation);
  }
  return [...selected.values()].sort((a, b) => citationNumber(a.id) - citationNumber(b.id));
}

function Counts({ title, rows }: { title: string; rows: Array<{ label: string; count: number }> }) {
  const peak = Math.max(...rows.map((row) => row.count), 1);
  return (
    <div className="ib-counts">
      <h3>{title}</h3>
      {rows.length === 0 ? <p className="rj-note">Nothing repeats in this sample.</p> : (
        <ul>
          {rows.map((row) => (
            <li key={row.label}>
              <span>{row.label}</span>
              <b>{row.count.toLocaleString("en-GB")}</b>
              <i aria-hidden="true" style={{ width: `${Math.max(3, (row.count / peak) * 100)}%` }} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function BriefingView({ result, copied, onCopy, onOpen, onNext }: {
  result: EnforcementBriefingResponse;
  copied: boolean | "failed";
  onCopy: () => void;
  onOpen: (citation: Citation) => void;
  onNext: () => void;
}) {
  const { briefing, stats, datasetSummary: data } = result;
  const byId = new Map(result.citations.map((citation) => [citation.id, citation]));
  const top = stats.topCategories[0]?.category;

  return (
    <div className="ib-briefing">
      <div className="ib-toolbar">
        <p className="rj-byline">
          <span>{result.fallbackUsed ? "Briefing from our records" : "Evidence-generated briefing"}{result.cached ? " (saved copy)" : ""}</span>
          <span>Prepared {formatDate(result.generatedAt)}</span>
          <span>{data.scopeLabel}</span>
        </p>
        <button type="button" className="rj-textbutton" onClick={onCopy}><Clipboard size={16} aria-hidden="true" />{copied === true ? "Copied" : "Copy"}</button>
        {copied === "failed" && <span role="status">Your browser blocked copying. Select the text and copy it instead.</span>}
        <Link className="rj-textbutton" to="/board-pack">Make a board pack</Link>
      </div>

      <dl className="ib-figures" aria-label="Briefing figures">
        <div><dt>Actions matched</dt><dd>{stats.totalActions.toLocaleString("en-GB")}</dd></div>
        <div><dt>Sampled value</dt><dd>{formatAmount(stats.sampledTotalAmount ?? stats.totalAmount, result.filters.currency)}</dd></div>
        <div><dt>Top theme</dt><dd>{top ? formatBreachCategory(top) : "Mixed"}</dd></div>
        <div><dt>Confidence</dt><dd className="ib-capital">{briefing.confidence}</dd></div>
      </dl>

      <article className="ib-summary">
        <h3>What happened</h3>
        <p>{briefing.executiveSummary}</p>
      </article>

      <section aria-labelledby="ib-stories">
        <h3 id="ib-stories" className="ib-rule">Stories, in order of priority</h3>
        <ol className="ib-stories">
          {briefing.keyThemes.map((theme, index) => (
            <li key={`${theme.title}-${index}`} className={index === 0 ? "is-lead" : undefined}>
              <p className="rj-kicker">{index === 0 ? "Start here" : `Story ${index + 1}`}</p>
              <h4>{theme.title}</h4>
              <dl>
                <dt>What happened</dt>
                <dd>{theme.narrative}</dd>
                <dt>Why it matters</dt>
                <dd>{theme.implication}</dd>
                {theme.evidenceIds.length > 0 && (
                  <>
                    <dt>What to do</dt>
                    <dd>
                      Read these cases and test your own controls against them.
                      <span className="ib-evidence">
                        {theme.evidenceIds.map((id) => {
                          const citation = byId.get(id);
                          return (
                            <button type="button" key={id} disabled={!citation} title={citation ? citation.firm : undefined} aria-label={`Open evidence ${id}${citation ? `, ${citation.firm}` : ""}`} onClick={() => citation && onOpen(citation)}>{id}</button>
                          );
                        })}
                      </span>
                    </dd>
                  </>
                )}
              </dl>
            </li>
          ))}
        </ol>
      </section>

      <section className="ib-actions" aria-labelledby="ib-do">
        <h3 id="ib-do">What to do: MLRO watch-points</h3>
        <ul>{briefing.mlroWatchPoints.map((point) => <li key={point}>{point}</li>)}</ul>
        <button type="button" className="rj-button rj-button--solid ib-primary" onClick={onNext}>Check these against my firm<ArrowRight size={18} aria-hidden="true" /></button>
      </section>

      <section aria-labelledby="ib-precedents">
        <h3 id="ib-precedents" className="ib-rule">Cases supporting this briefing</h3>
        <div className="ib-cases">
          {briefing.notablePrecedents.map((precedent) => {
            const citation = precedent.citationId ? byId.get(precedent.citationId) : undefined;
            return (
              <button type="button" key={`${precedent.firm}-${precedent.dateIssued}`} disabled={!citation} onClick={() => citation && onOpen(citation)}>
                <strong>{precedent.firm}</strong>
                <small>{precedent.regulator} · {formatDate(precedent.dateIssued)}</small>
                <span>{precedent.reason}</span>
                {citation && <em>Open evidence {citation.id}</em>}
              </button>
            );
          })}
        </div>
      </section>

      <section className="ib-numbers" aria-label="The cases behind this briefing">
        <Counts title="Most common themes" rows={data.topThemes.slice(0, 6).map((theme) => ({ label: formatBreachCategory(theme.label), count: theme.count }))} />
        <Counts title="Names that repeat" rows={data.topFirms.slice(0, 5)} />
        <Counts title="How the evidence was chosen" rows={[
          { label: "Matched", count: data.matchedActions },
          { label: "Used for figures", count: data.sampledActions },
          { label: "Cited", count: data.evidenceActions },
        ]} />
      </section>

      <section aria-labelledby="ib-citations">
        <h3 id="ib-citations" className="ib-rule">Evidence citations</h3>
        <ul className="ib-citations">
          {shownCitations(result).map((citation) => (
            <li key={citation.id}>
              <button type="button" id={`citation-${citation.id}`} onClick={() => onOpen(citation)}>
                <b>{citation.id}</b>
                <span><strong>{citation.firm}</strong><small>{citation.regulator} · {formatDate(citation.dateIssued)}</small></span>
                <ExternalLink size={14} aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      </section>

      <details className="ib-audit">
        <summary>How this briefing was made</summary>
        <p>{describeGenerationBoundary(result)}</p>
        <p>Categorised with the {data.taxonomy.name}. Filters used: {data.filtersApplied.join("; ")}.</p>
        <dl>
          <div><dt>Evidence reference</dt><dd>{result.evidenceHash}</dd></div>
          <div><dt>Model route</dt><dd>{result.model}</dd></div>
          <div><dt>Review state</dt><dd>{result.fallbackUsed ? "Written from our records" : "Language reviewed against citations"}</dd></div>
          <div><dt>As at</dt><dd>{formatDate(result.generatedAt)}</dd></div>
        </dl>
        {briefing.limitations.length > 0 && <ul>{briefing.limitations.map((limitation) => <li key={limitation}>{limitation}</li>)}</ul>}
      </details>
      <p className="rj-note">{briefing.disclaimer}</p>
    </div>
  );
}
