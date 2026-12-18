// Council adoption date, not a change to any score or approval.
// https://www.consilium.europa.eu/en/press/press-releases/2026/10/09/taxation-council-updates-the-eu-list-of-non-cooperative-jurisdictions-for-tax-purposes/
export const EU_TAX_LIST_SOURCE_URL =
  "https://www.consilium.europa.eu/en/policies/eu-list-of-non-cooperative-jurisdictions/";
export const EU_TAX_LIST_REVIEWED = "2026-10-09";
export const EU_TAX_LIST_RETRIEVED = "2026-12-18";
export const EU_TAX_LIST_NEXT_REVIEW = "2027-02";
export interface EuTaxListing { iso2: string; name: string }
export const EU_TAX_LIST_CHANGES = {
  date: EU_TAX_LIST_REVIEWED,
  added: [] as EuTaxListing[],
  removed: [{ iso2: "PA", name: "Panama" }, { iso2: "VN", name: "Vietnam" }],
};
// Annex II means cooperation with pending commitments, not Annex I listing.
export const EU_TAX_COMMITMENTS = new Set(["VG","BN","SZ","GL","JO","ME","MA","PA","TR","VN"]);

export const EU_TAX_LIST: EuTaxListing[] = [
  { iso2: "AS", name: "American Samoa" },
  { iso2: "AI", name: "Anguilla" },
  { iso2: "GU", name: "Guam" },
  { iso2: "PW", name: "Palau" },

  { iso2: "RU", name: "Russia" }, // Russian Federation
  { iso2: "TC", name: "Turks and Caicos Islands" },
  { iso2: "VI", name: "US Virgin Islands" },
  { iso2: "VU", name: "Vanuatu" },

];

const LISTED_ISO2 = new Set<string>(EU_TAX_LIST.map((e) => e.iso2));

/** True if the jurisdiction is on the EU tax blacklist (Annex I). */
export function isEuTaxListed(iso2: string): boolean {
  return LISTED_ISO2.has(iso2.toUpperCase());
}

/** ISO2 codes of all Annex I jurisdictions. */
export function euTaxListedIso2(): string[] {
  return EU_TAX_LIST.map((e) => e.iso2);
}
