/**
 * Matches a country however people write it: "Korea, Democratic People's Republic of",
 * "Trinidad & Tobago", "St. Lucia", "Hong Kong SAR". Used only for lists people
 * paste or upload. Our data feeds keep the stricter `resolveCountry`.
 */
import { COUNTRIES, resolveCountry, type Country } from "./countries.js";

const EXTRA: Readonly<Record<string, readonly string[]>> = {
  AE: ["Emirates"], BA: ["Bosnia", "Bosnia and Herzegovina"], BO: ["Bolivia Plurinational State"], BN: ["Brunei Darussalam"],
  CD: ["Congo DRC", "Congo Kinshasa", "Congo Dem Rep"], CG: ["Congo Brazzaville"],
  CN: ["PRC", "People's Republic of China", "Mainland China"], CV: ["Cape Verde"], CZ: ["Czech Rep"],
  FM: ["Micronesia", "Federated States of Micronesia"],
  GB: ["England", "Scotland", "Wales", "Northern Ireland", "Britain", "GB and NI"],
  HK: ["Hong Kong SAR", "Hongkong"], IE: ["Eire"], IL: ["State of Israel"], KP: ["N Korea"], KR: ["S Korea"],
  KN: ["St Kitts", "Saint Kitts and Nevis"], KW: ["State of Kuwait"], LA: ["Lao"], LY: ["State of Libya"], MD: ["Republic of Moldova"], MK: ["FYROM"], MO: ["Macau SAR", "Macao SAR"],
  NL: ["Holland", "Netherlands"], PS: ["Palestinian Territories", "Occupied Palestinian Territory", "Palestinian Territory Occupied"], QA: ["State of Qatar"],
  SA: ["KSA"], ST: ["Sao Tome"], TL: ["Democratic Republic of Timor-Leste"], TT: ["Trinidad"], TW: ["Republic of China", "Taiwan ROC"],
  TZ: ["United Republic of Tanzania"], US: ["US", "United States of America", "America"], VA: ["Vatican", "Holy See Vatican City State"], VC: ["St Vincent", "Saint Vincent and the Grenadines"],
  VE: ["Bolivarian Republic of Venezuela"],
};

const SHORT: Readonly<Record<string, string>> = { st: "saint", rep: "republic", dem: "democratic", is: "islands", island: "islands" };
/** The words of a name in one fixed order, so "Korea, Republic of" and "Republic of Korea" are the same. */
function words(value: string): string[] {
  return value.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[.'’`]/g, "").replace(/&/g, " and ")
    .split(/[^a-z]+/).filter((word) => word && !["of", "the", "and"].includes(word)).map((word) => SHORT[word] ?? word).sort();
}

const BY_WORDS = new Map<string, Country>();
for (const country of COUNTRIES) {
  for (const name of [country.name, ...(country.aliases ?? []), ...(EXTRA[country.iso2] ?? [])]) {
    const key = words(name).join(" ");
    if (!BY_WORDS.has(key)) BY_WORDS.set(key, country);
  }
}

export function findCountry(value: string): Country | undefined {
  const exact = resolveCountry(value);
  if (exact) return exact;
  const parts = words(value);
  const found = BY_WORDS.get(parts.join(" "));
  if (found || parts.length < 2) return found;
  // "Republic of Cyprus", "Spain, Kingdom of".
  const title = parts.findIndex((word) => ["republic", "kingdom", "commonwealth"].includes(word));
  return title < 0 ? undefined : BY_WORDS.get(parts.filter((_, at) => at !== title).join(" "));
}
