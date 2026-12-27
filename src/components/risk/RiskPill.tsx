import type { RiskBand } from "../../data/countryRiskScore.js";
import { bandRiskLabel, RISK_BANDS } from "./riskBands.js";
import "../../styles/risk.css";

/** A band as words on its tint. With no band it says why, and never looks like low risk. */
export function RiskPill({ band, missing = "No score", short, size = "md" }: {
  band: RiskBand | null;
  missing?: string;
  short?: boolean;
  size?: "sm" | "md" | "lg";
}) {
  return (
    <span className={`risk-pill risk-pill--${band ?? "none"} risk-pill--${size}`}>
      {band ? (short ? RISK_BANDS[band].label : bandRiskLabel(band)) : missing}
    </span>
  );
}
