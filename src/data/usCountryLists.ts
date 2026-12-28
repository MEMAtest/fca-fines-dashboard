/**
 * Two United States lists of countries. Shown to readers, never scored.
 *
 * Drugs: the President names the major drug transit and drug producing countries
 * every September, and says which of them "failed demonstrably" to meet their
 * commitments. Being named is not in itself a criticism of a government.
 * Terrorism: the Secretary of State designates State Sponsors of Terrorism.
 *
 * Both are US government works, so free to reuse.
 * `scripts/country-risk/check-official-lists.ts` compares this file with the
 * published lists every week.
 */
export const US_DRUG_LIST = {
  sourceUrl: "https://www.federalregister.gov/documents/2026/09/18/2026-19251/presidential-determination-on-major-drug-transit-or-major-illicit-drug-producing-countries-for",
  legalBasis: "Presidential Determination No. 2026-23",
  documentNumber: "2026-19251",
  publishedAt: "2026-09-18",
  checkedAt: "2026-12-28",
  listed: [
    "AF", "BS", "BZ", "BO", "MM", "CN", "CO", "CR", "DO", "EC", "SV", "GT",
    "HT", "HN", "IN", "JM", "LA", "MX", "NI", "PK", "PA", "PE", "VE",
  ],
  /** Named as having "failed demonstrably" to meet their drug control commitments. */
  failed: ["AF", "BO", "MM", "CO"],
} as const;

export const US_TERRORISM_LIST = {
  sourceUrl: "https://www.state.gov/state-sponsors-of-terrorism/",
  checkedAt: "2026-12-28",
  /** The last official notice adding or removing a country: Syria came off on 31 August 2026. */
  lastNotice: "2026-17653",
  /** ISO2 to the date of the designation now in force. */
  listed: { CU: "2021-01-12", KP: "2017-11-20", IR: "1984-01-19" } as Readonly<Record<string, string>>,
} as const;
