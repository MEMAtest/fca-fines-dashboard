/**
 * What an "email me when this changes" request covers, worked out from the page
 * address. Shared by the form, the sign-up endpoint and the daily check, so the
 * promise on the page and the email that follows cannot drift apart.
 */
import { countrySlug, getCountryBySlug, type Country } from "./countries.js";
import { PUBLIC_REGULATOR_CODES } from "./regulatorCoverage.js";

export interface PageWatch {
  kind: "country" | "comparison" | "regulator";
  /** The one address this watch is stored under. */
  path: string;
  /** "Lebanon", "Afghanistan and North Korea", "FCA enforcement". */
  label: string;
  countries: Country[];
  regulator?: string;
  frequency: "daily" | "weekly";
  /** What triggers an email, in the words the visitor sees. */
  promise: string;
}

const COUNTRY_FACTS = "FATF status, sanctions, EU tax list status, recommended due diligence or risk score";

const possessive = (name: string) => (name.endsWith("s") ? `${name}'` : `${name}'s`);

export function resolvePageWatch(rawPath: string): PageWatch | null {
  const path = rawPath.split(/[?#]/)[0].replace(/\/+$/, "");
  const regulator = path.match(/^\/regulators\/([a-z0-9-]+)$/i)?.[1];
  if (regulator) {
    const code = PUBLIC_REGULATOR_CODES.find((item) => item.toLowerCase() === regulator.toLowerCase());
    if (!code) return null;
    return {
      kind: "regulator", path: `/regulators/${code.toLowerCase()}`, label: `${code} enforcement`, countries: [], regulator: code,
      frequency: "weekly",
      promise: `One email a week, only when RegActions records new ${code} enforcement actions.`,
    };
  }
  const pair = path.match(/^\/countries\/compare\/([a-z0-9-]+)$/i)?.[1]?.toLowerCase();
  const slugs = pair ? splitPair(pair) : path.match(/^\/countries\/([a-z0-9-]+)$/i)?.slice(1, 2).map((slug) => slug.toLowerCase());
  const countries = (slugs ?? []).map((slug) => getCountryBySlug(slug)).filter((item): item is Country => Boolean(item));
  if (!slugs || countries.length !== slugs.length || !countries.length) return null;
  if (countries.length === 1) {
    return {
      kind: "country", path: `/countries/${countrySlug(countries[0])}`, label: countries[0].name, countries, frequency: "daily",
      promise: `We check every day and email you only when ${possessive(countries[0].name)} ${COUNTRY_FACTS} changes.`,
    };
  }
  return {
    kind: "comparison", path: `/countries/compare/${pair}`, label: `${countries[0].name} and ${countries[1].name}`, countries, frequency: "daily",
    promise: `We check every day and email you only when either country's ${COUNTRY_FACTS} changes.`,
  };
}

/** "-vs-" can only be split where both halves are countries we publish. */
function splitPair(pair: string): string[] | null {
  for (let index = pair.indexOf("-vs-"); index > 0; index = pair.indexOf("-vs-", index + 1)) {
    const halves = [pair.slice(0, index), pair.slice(index + 4)];
    if (halves[0] !== halves[1] && halves.every((slug) => getCountryBySlug(slug))) return halves;
  }
  return null;
}
