import { AlertTriangle, ArrowRight, Loader2 } from "lucide-react";
import type { AgenticWorkbenchResponse } from "../../api.js";
import { PERSONA_OPTIONS } from "./model.js";

export interface Firm {
  profileName: string;
  personaId: string;
  jurisdictions: string;
  products: string;
  riskFlags: string;
  controlFramework: string;
  researchQuestion: string;
}

export const EXAMPLE_FIRM: Firm = {
  profileName: "Example payments firm",
  personaId: "payments_fintech",
  jurisdictions: "GB",
  products: "payments, e-money, open banking",
  riskFlags: "AML, transaction monitoring, safeguarding",
  controlFramework: "AML policy, customer due diligence, transaction monitoring and complaints MI are reviewed quarterly.",
  researchQuestion: "What are the most common AML breach patterns in payments and fintech firms over the selected date range?",
};

const SEVERITY = { high: "High priority", medium: "Medium priority", low: "Lower priority" };

function Results({ result }: { result: AgenticWorkbenchResponse }) {
  const { comparator, horizonScan, controlGapAnalysis: gaps, research, impact } = result;
  return (
    <div className="ib-results" aria-live="polite">
      <section className="ib-actions">
        <h3>What to do: what your note does not yet show</h3>
        <p>{gaps.summary}</p>
        <ol>
          {gaps.priorityGaps.slice(0, 4).map((gap) => (
            <li key={gap.theme}>
              <strong>{gap.theme}</strong> <em>{SEVERITY[gap.severity]}</em>
              <span>{gap.reason}</span>
              {gap.suggestedEvidence.length > 0 && <span><b>Gather:</b> {gap.suggestedEvidence.join("; ")}</span>}
            </li>
          ))}
        </ol>
      </section>
      <div className="ib-columns">
        <section>
          <h3>Why it matters for this firm</h3>
          <p>{comparator.summary}</p>
          <ul>{comparator.riskThemes.slice(0, 4).map((theme) => <li key={theme.label}><strong>{theme.label}</strong><span>{theme.count} precedents. {theme.watchPoint}</span></li>)}</ul>
        </section>
        <section>
          <h3>What changed recently</h3>
          <p>{horizonScan.summary}</p>
          <ul>{horizonScan.trendDeltas.slice(0, 4).map((trend) => <li key={trend.label}><strong>{trend.label}</strong><span>{trend.recentCount} recently, {trend.previousCount} before</span></li>)}</ul>
        </section>
        <section>
          <h3>Answer to your question</h3>
          <p>{research.answer}</p>
          <ul>{research.topFindings.slice(0, 4).map((finding) => <li key={finding.label}><strong>{finding.label}</strong><span>{finding.count} cited precedents</span></li>)}</ul>
        </section>
        <section>
          <h3>{impact.draftMemo.subject}</h3>
          <p>{impact.summary}</p>
          <ul>{impact.impactFlags.map((flag) => <li key={flag.label}><strong>{flag.label}</strong><span>{SEVERITY[flag.severity]}. {flag.reason}</span></li>)}</ul>
        </section>
      </div>
    </div>
  );
}

export function FirmStep({ firm, onChange, onSubmit, loading, error, result }: {
  firm: Firm;
  onChange: (firm: Firm) => void;
  onSubmit: () => void;
  loading: boolean;
  error: string | null;
  result: AgenticWorkbenchResponse | null;
}) {
  const field = (key: keyof Firm, label: string, wide = false) => (
    <label className={wide ? "is-wide" : undefined}>
      <span>{label}</span>
      <input value={firm[key]} onChange={(event) => onChange({ ...firm, [key]: event.target.value })} />
    </label>
  );
  return (
    <>
      <form onSubmit={(event) => { event.preventDefault(); onSubmit(); }}>
        <p className="rj-note">Example details are filled in. Change them to yours.</p>
        <div className="ib-fields">
          {field("profileName", "Profile name")}
          <label>
            <span>Type of firm</span>
            <select value={firm.personaId} onChange={(event) => onChange({ ...firm, personaId: event.target.value })}>
              {PERSONA_OPTIONS.filter((option) => option.id).map((option) => <option key={option.id} value={option.id}>{option.label}</option>)}
            </select>
          </label>
          {field("jurisdictions", "Jurisdictions")}
          {field("products", "Products", true)}
          {field("riskFlags", "Risk flags", true)}
          <label className="is-wide">
            <span>Control framework</span>
            <textarea rows={3} value={firm.controlFramework} onChange={(event) => onChange({ ...firm, controlFramework: event.target.value })} />
          </label>
          {field("researchQuestion", "Research question", true)}
        </div>
        <button type="submit" className="rj-button rj-button--solid ib-primary" disabled={loading}>
          {loading && <Loader2 size={18} aria-hidden="true" className="spin" />}
          {loading ? "Checking your firm" : "Analyse firm impact"}
          {!loading && <ArrowRight size={18} aria-hidden="true" />}
        </button>
        <p className="ib-status" role="status">{loading ? "This can take a little while. Stay on this page." : ""}</p>
        {error && (
          <div className="ib-alert" role="alert">
            <AlertTriangle size={20} aria-hidden="true" />
            <div><strong>We could not check your firm.</strong><p>Your details are still here. Please try again.</p><small>{error}</small></div>
          </div>
        )}
      </form>
      {result && <Results result={result} />}
    </>
  );
}
