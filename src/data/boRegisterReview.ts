/**
 * Checks of the Open Ownership register data against the official position,
 * laid over the generated rows so the next refresh does not undo them. A review
 * changes what a reader is told and, where the register no longer holds the
 * country's own companies, how far the register counts: it is then treated like
 * any register that covers part of the economy. No country's rating reads this.
 */
export interface BoRegisterReview {
  /** Replaces the access label. */
  label: string;
  /** Short value shown beside the access status, such as "foreign companies only". */
  scopeNote: string;
  /** What the register no longer covers, in plain words. */
  note: string;
  /** False when companies formed in the country are outside the register. */
  coversDomesticCompanies: boolean;
  sourceUrl: string;
  /** When the official page was read. */
  readOn: string;
}

const REVIEWS: Readonly<Record<string, BoRegisterReview>> = {
  US: {
    label: "Register covers foreign companies only",
    scopeNote: "foreign companies only",
    // FinCEN applied the exemption from 21 March 2025 (interim final rule published 26 March 2025).
    // Its final rule of 11 August 2026, in force from 14 August 2026, made it permanent.
    note: "Companies formed in the US have not had to report their owners to this register since March 2025, and a final rule made that permanent on 14 August 2026. Only foreign companies registered to do business in the US still report.",
    coversDomesticCompanies: false,
    sourceUrl: "https://www.fincen.gov/boi",
    readOn: "2027-01-01",
  },
};

export function getBoRegisterReview(iso2: string | null | undefined): BoRegisterReview | undefined {
  const code = iso2?.toUpperCase() ?? "";
  return Object.prototype.hasOwnProperty.call(REVIEWS, code) ? REVIEWS[code] : undefined;
}
