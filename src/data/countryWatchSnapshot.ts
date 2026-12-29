/**
 * The published answers for one country, and the differences between two dates.
 *
 * A watch compares what the page says today with what it said when the visitor
 * was last told, so nothing has to be logged by hand for an email to go out.
 */
import type { Country } from "./countries.js";
import { WATCH_TOPICS, type WatchTopic } from "./pageWatch.js";
import { buildCountryView } from "./countryView.js";
import { buildSanctionsStatement } from "./countrySanctionsStatement.js";
import { isEuTaxListed } from "./euTaxList.js";
import { EU_HIGH_RISK_LIST, isEuHighRiskListed } from "./euHighRiskList.js";
import { buildCountryChanges, type ChangeKind } from "./countryChanges.js";
import { movedParts, movedPartsSentence, scoreParts, type ScoreParts } from "./scoreCauses.js";
import {
  COMPARABLE_METHODOLOGY_VERSIONS,
  CURRENT_COUNTRY_RISK_METHODOLOGY_VERSION,
  isScoreRuleChange,
} from "./countryRiskMethodology.js";

export interface CountrySnapshot {
  fatf: string;
  /** Null when our own check was incomplete: that is a gap, not a change. */
  sanctions: string | null;
  /** Who imposes what, so rewording our own sentence never looks like a change. */
  sanctionsKey: string;
  euTaxList: string;
  dueDiligence: string;
  score: number | null;
  methodology: string;
  /** Added 29 December 2026. A baseline saved before then has neither, which is a gap and not a change. */
  euHighRisk?: string;
  parts?: ScoreParts;
}

export interface CountryChange { country: string; topic: WatchTopic; what: string; before: string; after: string; why?: string }

/** A smaller move than this is source noise, not news. */
const SCORE_STEP = 0.5;

export function countrySnapshot(country: Country): CountrySnapshot {
  const view = buildCountryView(country);
  const sanctions = buildSanctionsStatement({
    name: country.name, iso2: country.iso2, sanctions: view.sanctions,
    coverageComplete: view.sanctionsCoverageComplete,
  });
  return {
    fatf: view.statusHeading,
    // Better wording about a region is not a change in the sanctions, so watchers are not told it is.
    sanctions: sanctions.state === "incomplete" ? null : sanctions.regional ? "not under UN, UK, EU or US country sanctions" : sanctions.predicate,
    sanctionsKey: [...new Set((view.sanctions?.programs ?? []).map((item) => `${item.imposer}:${item.tier}`))].sort().join(","),
    euTaxList: isEuTaxListed(country.iso2) ? "On the EU tax list" : "Not on the EU tax list",
    dueDiligence: view.decision.treatmentHeadline,
    score: view.riskV3.score,
    methodology: CURRENT_COUNTRY_RISK_METHODOLOGY_VERSION,
    euHighRisk: isEuHighRiskListed(country.iso2) ? "On the EU high-risk list" : "Not on the EU high-risk list",
    parts: scoreParts(view.riskV3),
  };
}

const sentence = (value: string) => value.charAt(0).toUpperCase() + value.slice(1);

/** Scores can be compared within one method, or across versions that kept the same weights. */
const sameMethod = (before: CountrySnapshot, after: CountrySnapshot) => before.methodology === after.methodology
  || [before.methodology, after.methodology].every((version) => COMPARABLE_METHODOLOGY_VERSIONS.includes(version));

export function snapshotChanges(country: string, before: CountrySnapshot, after: CountrySnapshot, iso2 = ""): CountryChange[] {
  // Say so when it was our scoring rule that moved, not the country.
  const ours = !sameMethod(before, after) || isScoreRuleChange(iso2, before.methodology, after.methodology) ? " (we changed our scoring rule)" : "";
  const changes: CountryChange[] = [];
  const text = (topic: WatchTopic, what: string, from: string | null | undefined, to: string | null | undefined) => {
    if (from != null && to != null && from !== to) changes.push({ country, topic, what, before: sentence(from), after: sentence(to) });
  };
  text("fatf", "FATF status", before.fatf, after.fatf);
  if (before.sanctionsKey !== after.sanctionsKey) text("sanctions", "Sanctions", before.sanctions, after.sanctions);
  text("eu-high-risk", "EU high-risk list", before.euHighRisk, after.euHighRisk);
  text("eu-tax", "EU tax list", before.euTaxList, after.euTaxList);
  // The advice is worked out from the sanctions check, so a gap there is not advice changing.
  if (after.sanctions !== null && before.sanctions !== null) text("due-diligence", `Recommended due diligence${ours}`, before.dueDiligence, after.dueDiligence);
  // A new scoring method moves every country at once; that is our change, not theirs.
  if (sameMethod(before, after) && before.score !== after.score) {
    const moved = before.score === null || after.score === null || Math.abs(after.score - before.score) >= SCORE_STEP - 1e-9;
    const label = (score: number | null) => score === null ? "Not scored" : `${score.toFixed(1)} out of 10`;
    if (moved) changes.push({ country, topic: "score", what: `Risk score${ours}`, before: label(before.score), after: label(after.score) });
  }
  return changes;
}

const IMPOSER: Record<string, string> = { OFAC: "the US", UK: "the UK", EU: "the EU", UN: "the UN" };
const listed = (items: string[]) => items.length > 1 ? `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}` : items[0] ?? "";

function sanctionsWhy(before: CountrySnapshot, after: CountrySnapshot): string {
  const tiers = (key: string) => new Set(key.split(",").filter(Boolean));
  const [was, is] = [tiers(before.sanctionsKey), tiers(after.sanctionsKey)];
  const who = (from: Set<string>, without: Set<string>) =>
    [...new Set([...from].filter((item) => !without.has(item)).map((item) => item.split(":")[0]))];
  const [started, ended] = [who(is, was), who(was, is)];
  const names = (codes: string[]) => listed(codes.map((code) => IMPOSER[code] ?? code));
  const changed = started.filter((code) => ended.includes(code));
  return [
    [names(started.filter((code) => !changed.includes(code))), "New country measures from"],
    [names(ended.filter((code) => !changed.includes(code))), "No country measures any more from"],
    [names(changed), "Different measures from"],
  ].filter(([who]) => who).map(([who, lead]) => `${lead} ${who}.`).join(" ");
}

/** An older entry than this explains an older change, not today's. */
const RECENT_DAYS = 120;
const inWords = (date: string) => new Date(`${date}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

/**
 * Adds the reason to each change. Everything here is read from the record: the
 * parts of the score that moved, who imposes what, or the latest dated entry on
 * the list concerned. With nothing on record, no reason is given.
 */
export function explainChanges(changes: CountryChange[], iso2: string, before: CountrySnapshot, after: CountrySnapshot, today = new Date()): CountryChange[] {
  const since = new Date(today.getTime() - RECENT_DAYS * 86_400_000).toISOString().slice(0, 10);
  const recorded = (kind: ChangeKind) => buildCountryChanges().find((event) => event.iso2 === iso2 && event.kind === kind && event.date >= since)?.detail ?? "";
  const causes = changes.filter((change) => change.topic !== "due-diligence")
    .map((change) => WATCH_TOPICS.find((topic) => topic.id === change.topic)!.words);
  const reason: Record<WatchTopic, () => string> = {
    score: () => movedPartsSentence(movedParts(before.parts, after.parts)),
    sanctions: () => sanctionsWhy(before, after),
    fatf: () => recorded("fatf"),
    "eu-tax": () => recorded("eu-tax-list"),
    "eu-high-risk": () => EU_HIGH_RISK_LIST[iso2] ? `The listing took effect on ${inWords(EU_HIGH_RISK_LIST[iso2])}.` : "",
    "due-diligence": () => causes.length ? `This follows the change in its ${listed(causes)}.` : "",
  };
  return changes.map((change) => {
    const why = reason[change.topic]();
    return why ? { ...change, why } : change;
  });
}

/** What to compare with next time: keep the last known value where today has a gap or a small move. */
export function nextBaseline(before: CountrySnapshot, after: CountrySnapshot): CountrySnapshot {
  const smallMove = sameMethod(before, after) && before.score !== null && after.score !== null
    && Math.abs(after.score - before.score) < SCORE_STEP - 1e-9;
  const known = after.sanctions === null ? { sanctions: before.sanctions, sanctionsKey: before.sanctionsKey, dueDiligence: before.dueDiligence } : {};
  // The parts stay with the score they explain.
  return { ...after, ...known, score: smallMove ? before.score : after.score, parts: smallMove ? before.parts ?? after.parts : after.parts };
}
