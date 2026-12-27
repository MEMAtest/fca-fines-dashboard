import { AlertTriangle, ArrowRight, Loader2 } from "lucide-react";
import { PERSONA_OPTIONS, REGULATOR_OPTIONS, STARTING_POINTS, describeChoices, sameChoices, type Choices } from "./model.js";

export function ChooseStep({ choices, onChange, onSubmit, loading, error }: {
  choices: Choices;
  onChange: (choices: Choices) => void;
  onSubmit: () => void;
  loading: boolean;
  error: string | null;
}) {
  const set = (update: Partial<Choices>) => onChange({ ...choices, ...update });
  return (
    <form onSubmit={(event) => { event.preventDefault(); onSubmit(); }}>
      <div className="ib-starts" role="group" aria-label="Ready-made starting points">
        {STARTING_POINTS.map((point) => (
          <button key={point.label} type="button" aria-pressed={sameChoices(point.choices(), choices)} onClick={() => onChange(point.choices())}>
            <strong>{point.label}</strong>
            <span>{point.about}</span>
          </button>
        ))}
      </div>

      <details className="ib-own">
        <summary>Set the choices yourself</summary>
        <div className="ib-fields">
          <label><span>Date from</span><input type="date" value={choices.dateFrom} onChange={(event) => set({ dateFrom: event.target.value })} /></label>
          <label><span>Date to</span><input type="date" value={choices.dateTo} onChange={(event) => set({ dateTo: event.target.value })} /></label>
          <label>
            <span>Regulator</span>
            <select value={choices.regulator} onChange={(event) => set({ regulator: event.target.value })}>
              {REGULATOR_OPTIONS.map((option) => <option key={option.code || "all"} value={option.code}>{option.label}</option>)}
            </select>
          </label>
          <label>
            <span>Firm type</span>
            <select value={choices.personaId} onChange={(event) => set({ personaId: event.target.value })}>
              {PERSONA_OPTIONS.map((option) => <option key={option.id || "all"} value={option.id}>{option.label}</option>)}
            </select>
          </label>
          <label><span>Theme or firm</span><input value={choices.query} placeholder="AML, Wise, transaction monitoring" onChange={(event) => set({ query: event.target.value })} /></label>
          <label>
            <span>Currency</span>
            <select value={choices.currency} onChange={(event) => set({ currency: event.target.value as Choices["currency"] })}>
              <option value="GBP">GBP</option>
              <option value="EUR">EUR</option>
            </select>
          </label>
        </div>
      </details>

      <p className="ib-chosen">Your choice: {describeChoices(choices)}</p>
      <button type="submit" className="rj-button rj-button--solid ib-primary" disabled={loading}>
        {loading ? <Loader2 size={18} aria-hidden="true" className="spin" /> : null}
        {loading ? "Reading the cases" : "Get my briefing"}
        {!loading && <ArrowRight size={18} aria-hidden="true" />}
      </button>
      <p className="ib-status" role="status">{loading ? "This can take a little while. Stay on this page." : ""}</p>

      {error && (
        <div className="ib-alert" role="alert">
          <AlertTriangle size={20} aria-hidden="true" />
          <div>
            <strong>We could not prepare your briefing.</strong>
            <p>Your choices are still here. Try again, or narrow the dates.</p>
            <small>{error}</small>
          </div>
        </div>
      )}
    </form>
  );
}
