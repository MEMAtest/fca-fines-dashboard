import type { RiskBand } from "../../data/countryRiskScore.js";
import { BANDS_ASCENDING, bandRiskLabel, BAND_COLOUR, RISK_BANDS } from "./riskBands.js";
import { RiskPill } from "./RiskPill.js";
import "../../styles/risk-dial.css";

const CX = 200;
const CY = 196;
const OUTER = 176;
const INNER = 146;

/** Where a score sits on the half circle: 0 at the left end, 10 at the right. */
function point(score: number, radius: number) {
  const angle = Math.PI * (1 - score / 10);
  return [CX + radius * Math.cos(angle), CY - radius * Math.sin(angle)].map((value) => value.toFixed(1)).join(" ");
}

const segment = (from: number, to: number) =>
  `M${point(from, OUTER)}A${OUTER} ${OUTER} 0 0 1 ${point(to, OUTER)}L${point(to, INNER)}A${INNER} ${INNER} 0 0 0 ${point(from, INNER)}Z`;

/** A half-circle dial in four bands. The country's own band is in full colour, with a needle at the score. */
export function RiskDial({ score, band, missing = "No score" }: { score: number | null; band: RiskBand | null; missing?: string }) {
  const scored = score !== null && band !== null;
  const label = scored
    ? `Country risk score ${score.toFixed(1)} out of 10, ${bandRiskLabel(band).toLowerCase()}.`
    : `${missing}. This is not a low-risk result.`;
  const at = scored ? Math.min(10, Math.max(0, score)) : 0;
  return (
    <div className="risk-dial" role="img" aria-label={label}>
      <svg viewBox="0 0 400 226" aria-hidden="true">
        {BANDS_ASCENDING.map((item) => (
          <path
            key={item}
            d={segment(RISK_BANDS[item].min, RISK_BANDS[item].max)}
            fill={scored ? BAND_COLOUR[item] : "#cbd5d1"}
            className={`risk-dial__band${item === band ? " is-current" : ""}`}
          />
        ))}
        {Array.from({ length: 21 }, (_, index) => index / 2).map((tick) => (
          <path key={tick} d={`M${point(tick, INNER - 8)}L${point(tick, INNER - (tick % 1 ? 14 : 19))}`} className="risk-dial__tick" />
        ))}
        {scored && (
          <path
            className="risk-dial__needle"
            d={`M${CX - 3} ${CY - 116}L${CX - 1} ${CY - 163}h2L${CX + 3} ${CY - 116}a3 3 0 0 1 -6 0Z`}
            transform={`rotate(${(at - 5) * 18} ${CX} ${CY})`}
          />
        )}
        <text x={CX - (OUTER + INNER) / 2} y="218" textAnchor="middle">0</text>
        <text x={CX + (OUTER + INNER) / 2} y="218" textAnchor="middle">10</text>
      </svg>
      <div className="risk-dial__centre" aria-hidden="true">
        {scored ? <p><b>{score.toFixed(1)}</b> / 10</p> : <p><b className="risk-dial__none">Not scored</b></p>}
        <RiskPill band={band} missing={missing} size="lg" />
      </div>
    </div>
  );
}
