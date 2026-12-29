/**
 * What an "email me when this changes" request covers, worked out from the page
 * address. Shared by the form, the sign-up endpoint and the daily check, so the
 * promise on the page and the email that follows cannot drift apart.
 */
import { countrySlug, getCountryBySlug, type Country } from "./countries.js";
import { countriesFromWatchlistPath, watchlistPath } from "./countryList.js";
import { PUBLIC_REGULATOR_CODES } from "./regulatorCoverage.js";

export interface PageWatch {
  kind: "country" | "comparison" | "list" | "regulator" | "scores";
  /** The one address this watch is stored under. */
  path: string;
  /** "Lebanon", "Afghanistan and North Korea", "FCA enforcement". */
  label: string;
  countries: Country[];
  regulator?: string;
  frequency: "daily" | "weekly" | "monthly";
  /** What triggers an email, in the words the visitor sees. */
  promise: string;
}

/** What a reader can ask to hear about for a country. Each is one line of the daily comparison. */
export const WATCH_TOPICS = [
  { id: "fatf", label: "FATF status", words: "FATF status" },
  { id: "sanctions", label: "Sanctions", words: "sanctions" },
  { id: "eu-high-risk", label: "EU high-risk list", words: "EU high-risk list status" },
  { id: "eu-tax", label: "EU tax list", words: "EU tax list status" },
  { id: "due-diligence", label: "Recommended due diligence", words: "recommended due diligence" },
  { id: "score", label: "Risk score", words: "risk score" },
] as const;
export type WatchTopic = (typeof WATCH_TOPICS)[number]["id"];

/** The chosen topics in a fixed order, or null for all of them. Anything unknown is ignored; choosing none means all. */
export function watchTopics(value: unknown): WatchTopic[] | null {
  if (!Array.isArray(value)) return null;
  const chosen = WATCH_TOPICS.map((topic) => topic.id).filter((id) => value.includes(id));
  return chosen.length && chosen.length < WATCH_TOPICS.length ? chosen : null;
}

function factsFor(topics: WatchTopic[] | null) {
  const words = WATCH_TOPICS.filter((topic) => !topics || topics.includes(topic.id)).map((topic) => topic.words);
  return words.length === 1 ? words[0] : `${words.slice(0, -1).join(", ")} or ${words[words.length - 1]}`;
}

const possessive = (name: string) => (name.endsWith("s") ? `${name}'` : `${name}'s`);

export function resolvePageWatch(rawPath: string, topics: WatchTopic[] | null = null): PageWatch | null {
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
  if (path === "/countries/score-updates") {
    return {
      kind: "scores", path, label: "the monthly score update", countries: [], frequency: "monthly",
      promise: "One email at the start of each month listing every country score that moved, and why.",
    };
  }
  const list = countriesFromWatchlistPath(path);
  if (list) {
    return {
      kind: "list", path: watchlistPath(list), countries: list, frequency: "daily",
      label: `your list of ${list.length} ${list.length === 1 ? "country" : "countries"}`,
      promise: `We check every day and email you only when a country on your list has a change in ${factsFor(topics)}. One email covers the whole list.`,
    };
  }
  const pair = path.match(/^\/countries\/compare\/([a-z0-9-]+)$/i)?.[1]?.toLowerCase();
  const slugs = pair ? splitPair(pair) : path.match(/^\/countries\/([a-z0-9-]+)$/i)?.slice(1, 2).map((slug) => slug.toLowerCase());
  const countries = (slugs ?? []).map((slug) => getCountryBySlug(slug)).filter((item): item is Country => Boolean(item));
  if (!slugs || countries.length !== slugs.length || !countries.length) return null;
  if (countries.length === 1) {
    return {
      kind: "country", path: `/countries/${countrySlug(countries[0])}`, label: countries[0].name, countries, frequency: "daily",
      promise: `We check every day and email you only when ${possessive(countries[0].name)} ${factsFor(topics)} changes.`,
    };
  }
  return {
    kind: "comparison", path: `/countries/compare/${pair}`, label: `${countries[0].name} and ${countries[1].name}`, countries, frequency: "daily",
    promise: `We check every day and email you only when either country's ${factsFor(topics)} changes.`,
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
