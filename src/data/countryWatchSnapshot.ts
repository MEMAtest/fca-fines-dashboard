/**
 * The published answers for one country, and the differences between two dates.
 *
 * A watch compares what the page says today with what it said when the visitor
 * was last told, so nothing has to be logged by hand for an email to go out.
 */
import type { Country } from "./countries.js";
import type { WatchTopic } from "./pageWatch.js";
import { buildCountryView } from "./countryView.js";
import { buildSanctionsStatement } from "./countrySanctionsStatement.js";
import { isEuTaxListed } from "./euTaxList.js";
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
}

export interface CountryChange { country: string; topic: WatchTopic; what: string; before: string; after: string }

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
  };
}

const sentence = (value: string) => value.charAt(0).toUpperCase() + value.slice(1);

/** Scores can be compared within one method, or across versions that kept the same weights. */
const sameMethod = (before: CountrySnapshot, after: CountrySnapshot) => before.methodology === after.methodology
  || [before.methodology, after.methodology].every((version) => COMPARABLE_METHODOLOGY_VERSIONS.includes(version));

export function snapshotChanges(country: string, before: CountrySnapshot, after: CountrySnapshot, iso2 = ""): CountryChange[] {
  // Say so when it was our scoring rule that moved, not the country.
  const ours = isScoreRuleChange(iso2, before.methodology, after.methodology) ? " (we changed our scoring rule)" : "";
  const changes: CountryChange[] = [];
  const text = (topic: WatchTopic, what: string, from: string | null, to: string | null) => {
    if (from !== null && to !== null && from !== to) changes.push({ country, topic, what, before: sentence(from), after: sentence(to) });
  };
  text("fatf", "FATF status", before.fatf, after.fatf);
  if (before.sanctionsKey !== after.sanctionsKey) text("sanctions", "Sanctions", before.sanctions, after.sanctions);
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

/** What to compare with next time: keep the last known value where today has a gap or a small move. */
export function nextBaseline(before: CountrySnapshot, after: CountrySnapshot): CountrySnapshot {
  const smallMove = sameMethod(before, after) && before.score !== null && after.score !== null
    && Math.abs(after.score - before.score) < SCORE_STEP - 1e-9;
  const known = after.sanctions === null ? { sanctions: before.sanctions, sanctionsKey: before.sanctionsKey, dueDiligence: before.dueDiligence } : {};
  return { ...after, ...known, score: smallMove ? before.score : after.score };
}
