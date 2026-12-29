/**
 * A firm's own country ratings. Each decision is kept for good, with its
 * reason and what the country looked like that day, so a reader can show later
 * why they rated it as they did. The newest decision for a country is the one in force.
 */
import type { RiskBand } from "./countryRiskScore.js";

export const OWN_LEVELS = ["low", "moderate", "high", "very-high", "avoid"] as const;
export type OwnLevel = (typeof OWN_LEVELS)[number];
export const OWN_LEVEL_LABEL: Record<OwnLevel, string> = {
  low: "Low", moderate: "Moderate", high: "High", "very-high": "Very high", avoid: "Do not do business",
};
export const REASON_MIN = 5;
export const REASON_MAX = 600;

/** What RegActions said about a country on the day of a decision. Filled in by the server, never by the page. */
export interface Seen { score: number | null; level: RiskBand | null; lists: string[] }

export interface OwnDecision {
  id: number;
  country: string;
  /** Null means the reader went back to the RegActions rating. */
  level: OwnLevel | null;
  reason: string;
  reviewOn: string | null;
  seen: Seen;
  at: string;
}

/** Today where the reader is, not in London or at the server. */
export const localToday = (now = new Date()) => `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;

/** A review date must be from today to ten years ahead. Null when it is fine. */
export function reviewDateProblem(date: string, today: string): string | null {
  const latest = `${Number(today.slice(0, 4)) + 10}${today.slice(4)}`;
  return /^\d{4}-\d{2}-\d{2}$/.test(date) && date >= today && date <= latest ? null : "Choose a review date from today to ten years ahead.";
}

const newestFirst = (a: OwnDecision, b: OwnDecision) => b.id - a.id;

/** The decision in force for each country, leaving out the ones the reader took back. */
export function inForce(decisions: readonly OwnDecision[]): Map<string, OwnDecision> {
  const latest = new Map<string, OwnDecision>();
  for (const item of [...decisions].sort(newestFirst)) if (!latest.has(item.country)) latest.set(item.country, item);
  return new Map([...latest].filter(([, item]) => item.level !== null));
}

export const historyFor = (decisions: readonly OwnDecision[], iso2: string): OwnDecision[] =>
  decisions.filter((item) => item.country === iso2).sort(newestFirst);

const words = (level: RiskBand | null) => (level ? OWN_LEVEL_LABEL[level].toLowerCase() : "not scored");

/** Why a decision deserves another look today. Empty when nothing has moved. */
export function reasonsToLook(decision: OwnDecision, now: Seen, today: string): string[] {
  const { seen } = decision;
  const added = now.lists.filter((name) => !seen.lists.includes(name));
  const gone = seen.lists.filter((name) => !now.lists.includes(name));
  return [
    ...(decision.reviewOn && decision.reviewOn <= today ? ["Your review date has passed"] : []),
    ...(seen.level !== now.level ? [`Our rating went from ${words(seen.level)} to ${words(now.level)}`] : []),
    ...added.map((name) => `Now on the ${name}`),
    ...gone.map((name) => `No longer on the ${name}`),
  ];
}
