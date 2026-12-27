/**
 * EU list of high-risk third countries for money laundering and terrorist
 * financing (Delegated Regulation (EU) 2016/1675 as amended).
 *
 * Read from the Commission's own published table. Reuse: Commission content is
 * CC BY 4.0 unless marked otherwise (commission.europa.eu/legal-notice_en).
 * `scripts/country-risk/check-eu-high-risk-list.ts` compares this file with that
 * table every week, so an amendment cannot go unnoticed.
 */
export const EU_HIGH_RISK_SOURCE_URL =
  "https://finance.ec.europa.eu/financial-crime/anti-money-laundering-and-countering-financing-terrorism-international-level_en";
export const EU_HIGH_RISK_CHECKED_AT = "2026-12-27";

/** ISO2 to the date the listing entered into force, as the Commission shows it. */
export const EU_HIGH_RISK_LIST: Readonly<Record<string, string>> = {
  AF: "2016-09-23", DZ: "2025-08-05", AO: "2025-08-05", BO: "2026-01-29", VG: "2026-01-29",
  CM: "2023-10-18", CI: "2025-08-05", KP: "2016-09-23", CD: "2023-03-16", HT: "2022-03-13",
  IR: "2016-09-23", KE: "2025-08-05", LA: "2025-08-05", LB: "2025-08-05", MC: "2025-08-05",
  MM: "2020-10-01", NA: "2025-08-05", NP: "2025-08-05", RU: "2026-01-29", SS: "2022-03-13",
  SY: "2016-09-23", TT: "2018-03-06", VU: "2016-09-23", VE: "2025-08-05", VN: "2023-10-18",
  YE: "2016-09-23",
};

/** Adopted by the Commission but not in force: shown to readers, never scored. */
export const EU_HIGH_RISK_PENDING = {
  adoptedAt: "2026-12-07",
  added: ["IQ", "KW", "PG"],
  removed: ["DZ", "CI", "CD", "MC", "NA"],
} as const;

export function isEuHighRiskListed(iso2: string): boolean {
  return Object.prototype.hasOwnProperty.call(EU_HIGH_RISK_LIST, iso2.toUpperCase());
}

export function isEuHighRiskRemovalPending(iso2: string): boolean {
  return (EU_HIGH_RISK_PENDING.removed as readonly string[]).includes(iso2.toUpperCase());
}
