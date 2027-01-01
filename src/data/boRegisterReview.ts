/**
 * Checks of the Open Ownership register data against the official position,
 * laid over the generated rows so the next refresh does not undo them. These
 * change what a reader is told. They do not change any score or access tier.
 */
export interface BoRegisterReview {
  /** Replaces the access label. */
  label: string;
  /** Short value shown beside the access status, such as "foreign companies only". */
  scopeNote: string;
  /** One plain sentence on what the register no longer covers. */
  note: string;
  sourceUrl: string;
  /** When the official page was read. */
  readOn: string;
}

const REVIEWS: Readonly<Record<string, BoRegisterReview>> = {
  US: {
    label: "Register covers foreign companies only",
    scopeNote: "foreign companies only",
    note: "Since 14 August 2026, companies formed in the US do not report their owners to this register; only foreign companies registered to do business in the US do.",
    sourceUrl: "https://www.fincen.gov/boi",
    readOn: "2027-01-01",
  },
};

export function getBoRegisterReview(iso2: string | null | undefined): BoRegisterReview | undefined {
  const code = iso2?.toUpperCase() ?? "";
  return Object.prototype.hasOwnProperty.call(REVIEWS, code) ? REVIEWS[code] : undefined;
}
