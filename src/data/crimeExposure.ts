/**
 * Crime exposure: a separate rating shown beside the country-risk score, never
 * part of it. Blending it in was tested on all 214 countries and lowered places
 * such as Panama and the UAE only because experts rarely name them.
 *
 * Sources
 *  - World Cybercrime Index: Bruce M, Lusthaus J, Kashyap R, Phair N, Varese F
 *    (2024), PLOS ONE 19(4): e0297312, S1 Indices. CC BY 4.0. Survey of 92
 *    experts, March to October 2021.
 *  - FBI Internet Crime Complaint Center, 2025 Internet Crime Report, page 24,
 *    "Highest International Wire Transaction Destinations in 2025".
 */
export const WCI_SOURCE_URL = "https://doi.org/10.1371/journal.pone.0297312";
export const WCI_SURVEY_YEAR = 2021;
export const WCI_EXPERTS = 92;
export const WCI_COUNTRIES_NAMED = 97;
export const FBI_SOURCE_URL = "https://www.ic3.gov/AnnualReport/Reports/2025_IC3Report.pdf";
export const FBI_YEAR = 2025;
export const CRIME_EXPOSURE_CHECKED_AT = "2026-12-27";
/** Below this many mentions the index position rests on too few opinions to rate. */
export const WCI_MINIMUM_MENTIONS = 5;
const TOP_PLACES = 10;

interface WciEntry { rank: number; mentions: number; scams?: number; laundering?: number }

/** Every country named at least five times. `scams` and `laundering` are top-ten places only. */
const WCI: Readonly<Record<string, WciEntry>> = {
  RU: { rank: 1, mentions: 304, scams: 3, laundering: 1 },
  UA: { rank: 2, mentions: 202, scams: 7, laundering: 2 },
  CN: { rank: 3, mentions: 162, scams: 4, laundering: 4 },
  US: { rank: 4, mentions: 154, scams: 2, laundering: 3 },
  NG: { rank: 5, mentions: 143, scams: 1, laundering: 6 },
  RO: { rank: 6, mentions: 96, scams: 5, laundering: 7 },
  KP: { rank: 7, mentions: 65 },
  GB: { rank: 8, mentions: 57, scams: 9, laundering: 5 },
  BR: { rank: 9, mentions: 63, scams: 10, laundering: 9 },
  IN: { rank: 10, mentions: 40, scams: 6 },
  IR: { rank: 11, mentions: 33 },
  BY: { rank: 12, mentions: 25 },
  GH: { rank: 13, mentions: 23, scams: 8 },
  ZA: { rank: 14, mentions: 20 },
  MD: { rank: 15, mentions: 16 },
  IL: { rank: 16, mentions: 14 },
  PL: { rank: 17, mentions: 13 },
  DE: { rank: 18, mentions: 13, laundering: 10 },
  NL: { rank: 19, mentions: 12 },
  LV: { rank: 20, mentions: 11 },
  KZ: { rank: 21, mentions: 11 },
  VN: { rank: 22, mentions: 12 },
  EE: { rank: 23, mentions: 10 },
  AE: { rank: 24, mentions: 10, laundering: 8 },
  CA: { rank: 25, mentions: 8 },
  MY: { rank: 26, mentions: 12 },
  PH: { rank: 27, mentions: 11 },
  TR: { rank: 28, mentions: 10 },
  FR: { rank: 29, mentions: 8 },
  ID: { rank: 29, mentions: 8 },
  BG: { rank: 31, mentions: 8 },
  TH: { rank: 32, mentions: 7 },
  MX: { rank: 33, mentions: 7 },
  AU: { rank: 34, mentions: 8 },
  IT: { rank: 35, mentions: 5 },
  KR: { rank: 36, mentions: 5 },
  CM: { rank: 37, mentions: 5 },
  CO: { rank: 37, mentions: 5 },
};

/** Fraudulent wire transactions reported to the FBI, by destination, in chart order. */
const FBI_DESTINATIONS: ReadonlyArray<readonly [string, number]> = [
  ["HK", 1858], ["MX", 1782], ["ID", 1685], ["VN", 1583], ["PH", 1538],
  ["CN", 1301], ["IN", 918], ["CR", 831], ["GB", 767], ["AE", 550],
];

export type CrimeExposureLevel = "high" | "medium" | "not-rated";

export interface CrimeExposure {
  iso2: string;
  level: CrimeExposureLevel;
  label: string;
  /** One line that says what the rating rests on. */
  basis: string;
  facts: string[];
  /** Always false: this never changes the country-risk score. */
  scored: false;
}

export const CRIME_EXPOSURE_RULE =
  `We rate only countries that experts named at least ${WCI_MINIMUM_MENTIONS} times. High means a top ${TOP_PLACES} place overall in the cybercrime index, or on the FBI list. Medium means neither. Other countries are not rated, even if they are on the FBI list, and that does not mean low.`;

export const CRIME_EXPOSURE_LIMITS =
  `The cybercrime index is from a ${WCI_SURVEY_YEAR} survey of ${WCI_EXPERTS} experts, so newer hotspots may be missing. The FBI figures count reports made to the FBI and are not adjusted for country size.`;

const ordinal = (n: number) => {
  const suffix = n % 100 >= 11 && n % 100 <= 13 ? "th" : ["th", "st", "nd", "rd"][n % 10] ?? "th";
  return `${n}${suffix}`;
};

export function ratedCrimeExposureIso2(): string[] {
  return Object.keys(WCI);
}

export function getCrimeExposure(iso2: string): CrimeExposure {
  const code = iso2.toUpperCase();
  const wci = Object.prototype.hasOwnProperty.call(WCI, code) ? WCI[code] : undefined;
  const fbiIndex = FBI_DESTINATIONS.findIndex(([entry]) => entry === code);
  const facts: string[] = [];
  if (wci) {
    facts.push(`Ranked ${ordinal(wci.rank)} out of ${WCI_COUNTRIES_NAMED} countries as a source of cybercrime (1st is the worst)`);
    if (wci.laundering) facts.push(`Ranked ${ordinal(wci.laundering)} for cashing out and money laundering`);
    if (wci.scams) facts.push(`Ranked ${ordinal(wci.scams)} for scams`);
  }
  if (fbiIndex >= 0) {
    facts.push(`${fbiIndex === 0 ? "The" : `The ${ordinal(fbiIndex + 1)}`} most common overseas destination for fraudulent wire payments reported to the FBI in ${FBI_YEAR} (${FBI_DESTINATIONS[fbiIndex][1].toLocaleString("en-GB")} payments)`);
  }
  const level: CrimeExposureLevel = !wci
    ? "not-rated"
    : wci.rank <= TOP_PLACES || fbiIndex >= 0 ? "high" : "medium";
  return {
    iso2: code,
    level,
    label: level === "high" ? "High" : level === "medium" ? "Medium" : "Not enough information",
    basis: level === "not-rated"
      ? "Too few experts named this place to rate it. That does not mean its exposure is low."
      : level === "high"
        ? "It is in the top ten overall for cybercrime, or on the FBI list."
        : "Experts named it as a source of cybercrime, but it is outside the top ten overall and not on the FBI list.",
    facts,
    scored: false,
  };
}
