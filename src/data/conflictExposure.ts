/**
 * Conflict: people killed in organised violence, shown beside the country-risk
 * score and never part of it.
 *
 * Source: UCDP Country-Year Dataset on Organized Violence within Country
 * Borders, Uppsala University. CC BY 4.0. The bands follow UCDP's own
 * thresholds for an active conflict (25 deaths a year) and a war (1,000).
 */
import { CONFLICT_DEATHS, UCDP_VERSION, UCDP_YEAR } from "./conflictExposureData.js";

export { UCDP_RETRIEVED_AT, UCDP_VERSION, UCDP_YEAR } from "./conflictExposureData.js";
export const UCDP_SOURCE_URL = "https://ucdp.uu.se/downloads/";
export const UCDP_CITATION = `Uppsala Conflict Data Program, version ${UCDP_VERSION} (Sundberg and Melander 2013; Davies, Pettersson and Öberg 2026)`;
const WAR = 1000;
const ACTIVE = 25;

export type ConflictLevel = "high" | "medium" | "minimal" | "not-covered";

export interface ConflictExposure {
  iso2: string;
  level: ConflictLevel;
  label: string;
  basis: string;
  facts: string[];
  deaths: number | null;
  /** Always false: this never changes the country-risk score. */
  scored: false;
}

export const CONFLICT_RULE =
  `High means ${WAR.toLocaleString("en-GB")} or more people were killed in organised violence in ${UCDP_YEAR}. Medium means ${ACTIVE} to ${WAR - 1}. Organised violence means fighting between governments or organised armed groups, including some gangs, and their attacks on civilians.`;
export const CONFLICT_LIMITS =
  "These are best estimates and are not adjusted for population. Deaths are counted where they happened, so soldiers killed abroad count under the country they died in. Some deaths are never reported.";

/** What the dataset's borders mean for a reader of these pages. */
const NOTES: Readonly<Record<string, string>> = {
  IL: "This figure includes deaths in Gaza and the West Bank, which the dataset counts under Israel",
};
const NOT_COVERED: Readonly<Record<string, string>> = {
  PS: "The dataset counts deaths in Gaza and the West Bank under Israel, so there is no separate figure here.",
};
const LABELS: Record<ConflictLevel, string> = {
  high: "High", medium: "Medium", minimal: "Little or none recorded", "not-covered": "Not covered",
};

const people = (count: number) => count === 0 ? "No deaths" : count === 1 ? "1 death" : `${count.toLocaleString("en-GB")} deaths`;

export function getConflictExposure(iso2: string): ConflictExposure {
  const code = iso2.toUpperCase();
  const entry = Object.prototype.hasOwnProperty.call(CONFLICT_DEATHS, code) ? CONFLICT_DEATHS[code] : undefined;
  if (!entry) {
    return {
      iso2: code, level: "not-covered", label: LABELS["not-covered"], facts: [], deaths: null, scored: false,
      basis: NOT_COVERED[code] ?? "The dataset covers independent states only. That does not mean there is no conflict here.",
    };
  }
  const [before, latest] = entry;
  const level: ConflictLevel = latest >= WAR ? "high" : latest >= ACTIVE ? "medium" : "minimal";
  const facts = [`${people(latest)} in organised violence recorded in ${UCDP_YEAR}`, `${people(before)} recorded in ${UCDP_YEAR - 1}`];
  if (NOTES[code]) facts.push(NOTES[code]);
  return {
    iso2: code, level, label: LABELS[level], facts, deaths: latest, scored: false,
    basis: level === "high"
      ? `${WAR.toLocaleString("en-GB")} or more people were killed in organised violence in ${UCDP_YEAR}.`
      : level === "medium"
        ? `Between ${ACTIVE} and ${WAR - 1} people were killed in organised violence in ${UCDP_YEAR}.`
        : `Fewer than ${ACTIVE} people were killed in organised violence in ${UCDP_YEAR}.`,
  };
}
