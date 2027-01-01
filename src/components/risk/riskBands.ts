/** Current country risk bands. The country decision, not the colour, sets the checks. */
import type { RiskBand } from "../../data/countryRiskScore.js";

export interface RiskBandInfo {
  band: RiskBand;
  label: string;
  /** Full ratings only. The next band's minimum is the upper edge on continuous scales. */
  range: string;
  min: number;
  max: number;
  /** Fills and marks only, never behind white text for the lighter bands. */
  colour: string;
  /** Pill background and the text colour that reads on it. */
  tint: string;
  text: string;
  description: string;
}

export const RISK_BANDS: Record<RiskBand, RiskBandInfo> = {
  low: {
    band: "low", label: "Lower", range: "0 to 3.7", min: 0, max: 3.8,
    colour: "#0f7a5c", tint: "#e1f1ea", text: "#0b5c45",
    description: "Only full ratings qualify. A lower score does not reduce customer checks.",
  },
  moderate: {
    band: "moderate", label: "Moderate", range: "3.8 to 4.9", min: 3.8, max: 5,
    colour: "#dba535", tint: "#fbefd3", text: "#6b4a06",
    description: "Also includes provisional ratings with scores of 3.7 or less.",
  },
  high: {
    band: "high", label: "High", range: "5.0 to 6.9", min: 5, max: 7,
    colour: "#cf5a28", tint: "#fbe6dc", text: "#8c360f",
    description: "Check whether an official listing or a financial restriction sets a minimum score.",
  },
  "very-high": {
    band: "very-high", label: "Very high", range: "7.0 to 10", min: 7, max: 10,
    colour: "#9b1b30", tint: "#f6e0e4", text: "#841628",
    description: "Review the country’s restrictions and any approval needed before proceeding.",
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
