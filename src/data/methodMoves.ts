/**
 * Ratings that moved on the day a method took effect, and places first rated that day.
 * This is a dated record. The figures are history, so they are written down here and
 * never worked out again from today's scores.
 */
import type { RiskBand } from "./countryRiskScore.js";

export interface MethodMove {
  iso2: string;
  from: number;
  fromBand: RiskBand;
  to: number;
  toBand: RiskBand;
}

export interface FirstRating {
  iso2: string;
  to: number;
  toBand: RiskBand;
}

export interface MethodRelease {
  version: string;
  /** The day the method took effect (YYYY-MM-DD). */
  date: string;
  moves: MethodMove[];
  firstRated: FirstRating[];
}

export const METHOD_RELEASES: MethodRelease[] = [
  {
    version: "4.3.0",
    date: "2027-01-01",
    moves: [
      { iso2: "AS", from: 2.8, fromBand: "moderate", to: 2.5, toBand: "moderate" },
      { iso2: "CW", from: 6.3, fromBand: "high", to: 4.6, toBand: "moderate" },
      { iso2: "GG", from: 3.5, fromBand: "moderate", to: 3.0, toBand: "moderate" },
      { iso2: "GI", from: 5.5, fromBand: "high", to: 4.0, toBand: "moderate" },
      { iso2: "IM", from: 5.4, fromBand: "high", to: 4.0, toBand: "moderate" },
      { iso2: "IR", from: 8.5, fromBand: "very-high", to: 8.6, toBand: "very-high" },
      { iso2: "MM", from: 7.2, fromBand: "very-high", to: 8.0, toBand: "very-high" },
      { iso2: "MS", from: 5.3, fromBand: "high", to: 4.1, toBand: "moderate" },
      { iso2: "SD", from: 7.6, fromBand: "very-high", to: 7.8, toBand: "very-high" },
      { iso2: "SO", from: 7.9, fromBand: "very-high", to: 7.8, toBand: "very-high" },
      { iso2: "SS", from: 7.0, fromBand: "very-high", to: 8.0, toBand: "very-high" },
      { iso2: "SX", from: 7.8, fromBand: "very-high", to: 5.5, toBand: "high" },
      { iso2: "SY", from: 7.0, fromBand: "very-high", to: 7.6, toBand: "very-high" },
      { iso2: "TC", from: 6.2, fromBand: "high", to: 4.4, toBand: "moderate" },
      { iso2: "VG", from: 6.8, fromBand: "high", to: 5.0, toBand: "high" },
      { iso2: "VI", from: 3.5, fromBand: "moderate", to: 3.4, toBand: "moderate" },
      { iso2: "YE", from: 7.0, fromBand: "very-high", to: 7.8, toBand: "very-high" },
    ],
    firstRated: [
      { iso2: "FM", to: 3.4, toBand: "moderate" },
      { iso2: "KI", to: 3.6, toBand: "moderate" },
      { iso2: "PR", to: 3.9, toBand: "moderate" },
      { iso2: "TV", to: 3.3, toBand: "moderate" },
    ],
  },
];
