import { useId, type ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import type { RiskBand } from "../../data/countryRiskScore.js";
import { currentBandFor } from "../../data/countryRiskV3.js";
import { BANDS_ASCENDING, BAND_COLOUR, bandRiskLabel, RISK_BANDS } from "../../components/risk/riskBands.js";
import type { Art as ArtName } from "./treatmentPlan.js";
import { nextTab } from "./useProfileTabs.js";

/** One of the engraved drawings. Decoration only: the words beside it say what it means. */
export function Art({ name, className = "" }: { name: ArtName; className?: string }) {
  return <img src={`/country-art/${name}.webp`} alt="" className={`cv-art ${className}`} loading="lazy" decoding="async" />;
}

export interface TabItem<T extends string> { id: T; label: string; icon?: LucideIcon; art?: ArtName; note?: ReactNode }

/** A row of tabs that swaps what is shown in one place. Pair with <TabPanel>. */
export function SubTabs<T extends string>({ id, label, items, value, onChange, look = "line" }: {
  id: string; label: string; items: Array<TabItem<T>>; value: T; onChange: (id: T) => void; look?: "line" | "art" | "small";
}) {
  return (
    <div
      className={`cv-tabs cv-tabs--${look}`}
      role="tablist"
      aria-label={label}
      onKeyDown={(event) => {
        const next = nextTab(event, items.map((item) => item.id), value);
        if (!next) return;
        onChange(next);
        document.getElementById(`${id}-${next}`)?.focus();
      }}
    >
      {items.map(({ id: item, label: text, icon: Icon, art, note }) => (
        <button
          key={item} id={`${id}-${item}`} type="button" role="tab" aria-selected={item === value}
          aria-controls={`${id}-panel`} tabIndex={item === value ? 0 : -1} onClick={() => onChange(item)}
        >
          {art && <Art name={art} />}
          {Icon && <Icon size={19} aria-hidden="true" />}
          <span>{text}{note}</span>
        </button>
      ))}
    </div>
  );
}

export function TabPanel({ id, value, className = "", children }: { id: string; value: string; className?: string; children: ReactNode }) {
  return <div className={className} id={`${id}-panel`} role="tabpanel" aria-labelledby={`${id}-${value}`} tabIndex={-1}>{children}</div>;
}

/** A 0 to 10 risk figure as a bar. The figure is always written beside it. */
export function Meter({ value }: { value: number | null }) {
  return (
    <span className="cv-meter" aria-hidden="true">
      {value !== null && <i style={{ width: `${value * 10}%`, background: BAND_COLOUR[currentBandFor(Number(value.toFixed(1)))] }} />}
    </span>
  );
}
export const figure = (value: number | null, digits = 1) => (value === null ? "Not available" : value.toFixed(digits));

export function Level({ level }: { level: string }) {
  return <span className={`cp-level cp-level--${level.toLowerCase()}`}>{level}</span>;
}

/** The four bands on one line, with the score marked. */
export function RiskScale({ score, band, missing }: { score: number | null; band: RiskBand | null; missing: string }) {
  const label = score === null || !band
    ? `${missing}. This is not a low-risk result.`
    : `${score.toFixed(1)} out of 10, ${bandRiskLabel(band).toLowerCase()}, on a scale from 0, lower risk, to 10, very high risk.`;
  return (
    <div className="cv-scale" role="img" aria-label={label}>
      <div className="cv-scale__track" aria-hidden="true">
        {BANDS_ASCENDING.map((key) => (
          <span key={key} className={key === band ? "is-current" : undefined} style={{ flexGrow: RISK_BANDS[key].max - RISK_BANDS[key].min }}>
            <i style={{ background: score === null ? "#cbd5d1" : BAND_COLOUR[key] }} />
            <b>{RISK_BANDS[key].range}</b>
            <small>{RISK_BANDS[key].label}</small>
          </span>
        ))}
        {score !== null && <em style={{ left: `${Math.min(100, score * 10)}%` }}>{score.toFixed(1)}</em>}
      </div>
    </div>
  );
}

export function Fact({ icon: Icon, label, children, tone }: { icon: LucideIcon; label: string; children: ReactNode; tone?: "alert" }) {
  return (
    <div className={tone ? `cv-fact cv-fact--${tone}` : "cv-fact"}>
      <dt><Icon size={26} strokeWidth={1.6} aria-hidden="true" />{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}

/** Pick one of a few answers. */
export function Choice({ label, options, value, onChange }: {
  label: string; options: Array<[string, string]>; value: string; onChange: (value: string) => void;
}) {
  const id = useId();
  return (
    <div className="cv-choice" role="group" aria-labelledby={id}>
      <span id={id}>{label}</span>
      <div>{options.map(([key, text]) => (
        <button key={key} type="button" aria-pressed={key === value} onClick={() => onChange(key)}>{text}</button>
      ))}</div>
    </div>
  );
}

export function Pick({ label, options, value, onChange, empty }: {
  label: string; options: ReadonlyArray<readonly [string, string, ...string[]]>; value: string; onChange: (value: string) => void; empty?: string;
}) {
  return (
    <label className="cv-pick">
      <span>{label}</span>
      <select value={value} onChange={(event) => onChange(event.target.value)}>
        {empty && <option value="">{empty}</option>}
        {options.map(([key, text]) => <option key={key} value={key}>{text}</option>)}
      </select>
    </label>
  );
}
