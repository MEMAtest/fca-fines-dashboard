/** The four risk bands: one place for their names, ranges, colours and what each asks of a firm. */
import type { RiskBand } from "../../data/countryRiskScore.js";

export interface RiskBandInfo {
  band: RiskBand;
  label: string;
  /** Matches `bandFor()` for one-decimal scores. */
  range: string;
  min: number;
  max: number;
  /** Fills and marks only, never behind white text for the lighter bands. */
  colour: string;
  /** Pill background and the text colour that reads on it. */
  tint: string;
  text: string;
  /** Short form of the treatment wording in countryDecision.ts. */
  action: string;
}

export const RISK_BANDS: Record<RiskBand, RiskBandInfo> = {
  low: {
    band: "low", label: "Lower", range: "0 to 2.9", min: 0, max: 3,
    colour: "#0f7a5c", tint: "#e1f1ea", text: "#0b5c45",
    action: "Standard due diligence for most, with a closer look where ownership or payments raise the risk.",
  },
  moderate: {
    band: "moderate", label: "Moderate", range: "3.0 to 4.9", min: 3, max: 5,
    colour: "#dba535", tint: "#fbefd3", text: "#6b4a06",
    action: "Standard due diligence for most, with enhanced checks where risk triggers appear.",
  },
  high: {
    band: "high", label: "High", range: "5.0 to 6.9", min: 5, max: 7,
    colour: "#cf5a28", tint: "#fbe6dc", text: "#8c360f",
    action: "Enhanced due diligence where risk triggers are present, and record why you accept.",
  },
  "very-high": {
    band: "very-high", label: "Very high", range: "7.0 to 10", min: 7, max: 10,
    colour: "#9b1b30", tint: "#f6e0e4", text: "#841628",
    action: "Enhanced due diligence on every relationship, with senior approval.",
  },
};

/** Lowest risk first, as on a 0 to 10 scale. */
export const BANDS_ASCENDING: RiskBand[] = ["low", "moderate", "high", "very-high"];
export const BANDS_DESCENDING: RiskBand[] = [...BANDS_ASCENDING].reverse();

export const BAND_COLOUR: Record<RiskBand, string> = {
  low: RISK_BANDS.low.colour,
  moderate: RISK_BANDS.moderate.colour,
  high: RISK_BANDS.high.colour,
  "very-high": RISK_BANDS["very-high"].colour,
};

export const NO_SCORE_COLOUR = "#cbd5e1";

export function bandRiskLabel(band: RiskBand): string {
  return `${RISK_BANDS[band].label} risk`;
}
