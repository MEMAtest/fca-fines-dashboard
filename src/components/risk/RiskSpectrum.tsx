import type { RiskBand } from "../../data/countryRiskScore.js";
import { BANDS_ASCENDING, bandRiskLabel, RISK_BANDS } from "./riskBands.js";
import "../../styles/risk.css";

/** The 0 to 10 scale as four bands, with a marker at the score. */
export function RiskSpectrum({ score, band, name, variant = "full", missing = "No score published" }: {
  score: number | null;
  band: RiskBand | null;
  /** Shown on the marker in the full version. */
  name: string;
  variant?: "full" | "slim";
  missing?: string;
}) {
  const text = score === null || !band
    ? `${name}: ${missing}. This is not a low-risk result.`
    : `${name}: ${score.toFixed(1)} out of 10, ${bandRiskLabel(band).toLowerCase()}, on a scale from 0 (lower risk) to 10 (very high risk).`;
  const position = score === null ? null : Math.min(100, Math.max(0, score * 10));
  return (
    <div className={`risk-spectrum risk-spectrum--${variant}`} role="img" aria-label={text}>
      {variant === "full" && position !== null && (
        <div className="risk-spectrum__flagline" aria-hidden="true">
          {/* The bubble slides within the bar so it never leaves it at either end. */}
          <span className="risk-spectrum__bubble" style={{ left: `${position}%`, transform: `translateX(-${position}%)` }}>
            {name} <b>{score!.toFixed(1)} / 10</b>
          </span>
        </div>
      )}
      <div className="risk-spectrum__track" aria-hidden="true">
        {BANDS_ASCENDING.map((key) => (
          <span
            key={key}
            className={`risk-spectrum__seg risk-spectrum__seg--${key}`}
            style={{ flexGrow: RISK_BANDS[key].max - RISK_BANDS[key].min }}
          >
            {variant === "full" && (
              <>
                <b>{RISK_BANDS[key].label}</b>
                <small>{RISK_BANDS[key].range}</small>
              </>
            )}
          </span>
        ))}
        {position !== null && <span className="risk-spectrum__marker" style={{ left: `${position}%` }} />}
      </div>
      <div className="risk-spectrum__axis" aria-hidden="true">
        {(variant === "full" ? [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10] : [0, 10]).map((tick) => <span key={tick}>{tick}</span>)}
      </div>
    </div>
  );
}
