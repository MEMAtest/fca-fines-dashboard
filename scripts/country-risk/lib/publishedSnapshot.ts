import assert from "node:assert/strict";
import history from "../../../src/data/scoreSnapshots.json" with { type: "json" };
import recordedParts from "../../data/scoreParts.json" with { type: "json" };
import { pageCountries } from "../../../src/data/countryView.js";
import { computeCountryRiskCurrent, CURRENT_COUNTRY_RISK_METHODOLOGY_VERSION } from "../../../src/data/countryRiskMethodology.js";
import type { CountryRiskV3Result } from "../../../src/data/countryRiskV3.js";
import { scoreParts } from "../../../src/data/scoreCauses.js";

const version = "4.3.0";
const countryCount = 218;
const validScore = (score: unknown): score is number =>
  typeof score === "number" && score >= 0 && score <= 10 && Number.isInteger(score * 10);

function checkPublication(row: CountryRiskV3Result) {
  const { iso2, score, pillars, status, resultKind } = row;
  assert(validScore(score) && validScore(row.underlyingScore), `${iso2}: invalid published score`);
  const { effectiveness, safeguards, governance, stability, icrg } = pillars;
  const assessed = effectiveness.score !== null && safeguards.score !== null;
  const unassessed = effectiveness.score === null && safeguards.score === null;
  const governed = governance.score !== null;
  // Provisional: assessment alone, governance plus a FATF listing, governance alone,
  // or assessment with governance and stability both estimated.
  const estimatedPillars = [governance, stability].filter(p => p.coverageStatus === "estimated").length;
  const estimated = estimatedPillars === 2 && assessed && governed && stability.score !== null && icrg.score === null;
  assert(estimatedPillars === 0 || estimated, `${iso2}: unsupported estimate`);
  const complete = !estimated && assessed && governed && stability.score !== null && icrg.score === null;
  const partial = stability.score === null && (
    (assessed && !governed && icrg.score === null) || (unassessed && governed)
  );
  assert(complete || estimated || partial, `${iso2}: unsupported pillar combination`);
  assert.equal(status, complete ? "complete" : "provisional", `${iso2}: publication status mismatch`);
  const proxy = unassessed && icrg.score === null;
  assert.equal(resultKind, proxy ? "indicative-governance-proxy" : status, `${iso2}: result kind mismatch`);
  // Independently check the published thresholds; provisional profiles are never Lower.
  const expected = score >= 7 ? "very-high" : score >= 5 ? "high" : !complete || score > 3.7 ? "moderate" : "low";
  assert.equal(row.band, expected, `${iso2}: band mismatch`);
  if (complete || estimated) {
    const units = [effectiveness, safeguards, governance, stability].map(p => Math.round(p.score! * 10));
    const rounded = Math.floor((7 * units[0] + 6 * units[1] + 5 * units[2] + 2 * units[3] + 10) / 20) / 10;
    assert.equal(row.underlyingScore, rounded, `${iso2}: weighted calculation mismatch`);
    assert.equal(score, Math.max(rounded, row.minimumScore?.value ?? 0), `${iso2}: minimum mismatch`);
  }
  assert(["low", "medium", "high"].includes(row.confidence), `${iso2}: invalid confidence`);
}

/** Reproduce the newest tracked release. Never fall back to a prior release or to today's calculation. */
export function publishedSnapshot(): { date: string; version: string; rows: CountryRiskV3Result[] } {
  assert.equal(CURRENT_COUNTRY_RISK_METHODOLOGY_VERSION, version, "Unsupported current methodology");
  assert(Array.isArray(history) && history.length > 0, "No published score snapshot");
  let previous = "";
  for (const { date } of history) {
    assert(typeof date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(date) &&
      Number.isFinite(Date.parse(date)) && new Date(date).toISOString().slice(0, 10) === date &&
      date > previous, "Invalid or unordered snapshot date");
    previous = date;
  }
  const snapshot = history[history.length - 1];
  const { date } = snapshot;
  assert(date <= new Date().toISOString().slice(0, 10), "Future snapshot date");
  assert.equal(snapshot.methodologyVersion, version, "Latest snapshot methodology mismatch");
  assert.equal(recordedParts.date, date, "Snapshot and score parts dates differ");

  const codes = pageCountries().map(country => country.iso2).sort();
  assert(codes.length === countryCount && new Set(codes).size === countryCount &&
    codes.every(iso => /^[A-Z]{2}$/.test(iso)), "Expected 218 unique country codes");
  const scores: Record<string, number | undefined> = snapshot.scores;
  const bands: Record<string, string | undefined> = snapshot.bands ?? {};
  assert.deepEqual(Object.keys(bands).sort(), codes, "Published band country set mismatch");
  const parts: Record<string, Array<number | null>> = recordedParts.parts;
  assert.deepEqual(Object.keys(scores).sort(), codes, "Published score country set mismatch");
  assert.deepEqual(Object.keys(parts).sort(), codes, "Published parts country set mismatch");

  const asOf = new Date(`${date}T12:00:00.000Z`);
  const rows = codes.map(iso2 => {
    const result = computeCountryRiskCurrent(iso2, { asOf });
    assert.equal(result.iso2, iso2, `${iso2}: wrong country`);
    assert.equal(result.methodologyVersion, version, `${iso2}: methodology mismatch`);
    assert.equal(result.asOf, asOf.toISOString(), `${iso2}: wrong calculation date`);
    checkPublication(result);
    assert.equal(result.band, bands[iso2], `${iso2}: published band mismatch`);
    assert.equal(result.score, scores[iso2], `${iso2}: published score mismatch`);
    const inputs = scoreParts(result);
    assert(inputs.every(x => x === null || validScore(x)), `${iso2}: invalid score part`);
    assert.deepEqual(inputs, parts[iso2], `${iso2}: published parts mismatch`);
    return result;
  });
  return { date, version, rows };
}
