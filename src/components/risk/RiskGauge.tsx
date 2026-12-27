import type { RiskBand } from "../../data/countryRiskScore.js";
import { bandRiskLabel, BAND_COLOUR } from "./riskBands.js";
import { RiskPill } from "./RiskPill.js";
import "../../styles/risk.css";

const RADIUS = 86;
const LENGTH = 2 * Math.PI * RADIUS;

/** A ring filled to the score, with the number and band inside. No score leaves the ring dashed. */
export function RiskGauge({ score, band, missing = "No score" }: {
  score: number | null;
  band: RiskBand | null;
  missing?: string;
}) {
  const text = score === null || !band
    ? `${missing}. This is not a low-risk result.`
    : `Country risk score ${score.toFixed(1)} out of 10, ${bandRiskLabel(band).toLowerCase()}.`;
  return (
    <div className="risk-gauge" role="img" aria-label={text}>
      <svg viewBox="0 0 200 200" aria-hidden="true">
        {score !== null && band && <circle cx="100" cy="100" r="70" fill={BAND_COLOUR[band]} opacity="0.09" />}
        <circle cx="100" cy="100" r={RADIUS} className={`risk-gauge__rail${score === null ? " risk-gauge__rail--none" : ""}`} />
        {score !== null && band && (
          <circle
            cx="100" cy="100" r={RADIUS}
            className="risk-gauge__arc"
            stroke={BAND_COLOUR[band]}
            strokeDasharray={`${(Math.min(10, score) / 10) * LENGTH} ${LENGTH}`}
            transform="rotate(-90 100 100)"
          />
        )}
      </svg>
      <div className="risk-gauge__centre" aria-hidden="true">
        {score === null ? <b className="risk-gauge__none">Not scored</b> : <><b>{score.toFixed(1)}</b><span>/ 10</span></>}
        <RiskPill band={band} missing={missing} size="sm" />
      </div>
    </div>
  );
}
