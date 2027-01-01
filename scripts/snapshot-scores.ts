#!/usr/bin/env npx tsx
/**
 * Record a dated snapshot of every country's composite risk score into
 * src/data/scoreSnapshots.json (idempotent per date). This starts the forward
 * history that a future score-trend chart will read — there is no back-data, so
 * a real trend only accrues from the first run onward.
 *
 * Run on each data refresh (WGI/CPI/FATF/sanctions update) or on a weekly cron:
 *   npx tsx scripts/snapshot-scores.ts
 */
import { readFileSync, writeFileSync, existsSync } from "fs";
import { join, dirname } from "path";
import { fileURLToPath } from "url";
import { pageCountries } from "../src/data/countryView.js";
import type { RiskBand } from "../src/data/countryRiskScore.js";
import { movedParts, scoreParts, type ScorePart, type ScoreParts } from "../src/data/scoreCauses.js";
import { computeCountryRiskCurrent, CURRENT_COUNTRY_RISK_METHODOLOGY_VERSION } from "../src/data/countryRiskMethodology.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
const OUT = join(__dirname, "..", "src", "data", "scoreSnapshots.json");
/** The parts behind the latest snapshot only, so the next one can say which part moved. Never shipped to the browser. */
const PARTS = join(__dirname, "data", "scoreParts.json");
const date =
  process.argv.find((a) => a.startsWith("--date="))?.split("=")[1] ??
  new Date().toISOString().slice(0, 10);

export interface Snapshot {
  date: string;
  scores: Record<string, number>;
  bands?: Record<string, RiskBand>;
  methodologyVersion?: typeof CURRENT_COUNTRY_RISK_METHODOLOGY_VERSION;
  /** For each score that moved since the snapshot before: which parts moved it. */
  causes?: Record<string, ScorePart[]>;
}

interface PartsFile { date: string; parts: Record<string, ScoreParts> }

/** Only when the parts on file belong to the snapshot before, otherwise the comparison spans the wrong dates. */
export function snapshotCauses(previous: Snapshot | undefined, before: PartsFile | null, scores: Record<string, number>, parts: Record<string, ScoreParts>) {
  if (!previous || previous.methodologyVersion !== CURRENT_COUNTRY_RISK_METHODOLOGY_VERSION || before?.date !== previous.date) return {};
  return Object.fromEntries(Object.keys(scores)
    .filter((iso2) => previous.scores[iso2] !== undefined && previous.scores[iso2] !== scores[iso2])
    .map((iso2) => [iso2, movedParts(before.parts[iso2], parts[iso2])] as const)
    .filter(([, moved]) => moved.length));
}

export function upsertSnapshot(
  snapshots: Snapshot[],
  date: string,
  scores: Record<string, number>,
  causes: Record<string, ScorePart[]> = {},
  bands?: Record<string, RiskBand>,
) {
  return [
    ...snapshots.filter((snapshot) => snapshot.date !== date),
    { date, scores, methodologyVersion: CURRENT_COUNTRY_RISK_METHODOLOGY_VERSION, ...(bands ? { bands } : {}), ...(Object.keys(causes).length ? { causes } : {}) },
  ].sort((left, right) => left.date.localeCompare(right.date));
}

/**
 * An existing entry for a date is final, except that a release which changes the
 * method on the same day may replace it, and only when asked to.
 */
export function keepsExisting(snapshots: Snapshot[], date: string, supersedeSameDay: boolean): boolean {
  const existing = snapshots.find((snapshot) => snapshot.date === date);
  return existing !== undefined
    && !(supersedeSameDay && (existing.methodologyVersion as string | undefined) !== CURRENT_COUNTRY_RISK_METHODOLOGY_VERSION);
}

function main() {
  const scores: Record<string, number> = {};
  const bands: Record<string, RiskBand> = {};
  const parts: Record<string, ScoreParts> = {};
  for (const c of pageCountries()) {
    const result = computeCountryRiskCurrent(c.iso2);
    if (result.score === null) continue;
    scores[c.iso2] = result.score;
    if (result.band === null) throw new Error(`No band for ${c.iso2}`);
    bands[c.iso2] = result.band;
    parts[c.iso2] = scoreParts(result);
  }

  // Never fall back to an empty history: an unreadable or malformed file must
  // fail the run rather than silently overwrite the accumulated snapshots.
  if (!existsSync(OUT)) throw new Error(`Snapshot history not found at ${OUT}; refusing to start a new history.`);
  let snapshots: Snapshot[];
  try {
    const parsed: unknown = JSON.parse(readFileSync(OUT, "utf8"));
    if (!Array.isArray(parsed)) throw new Error("not a JSON array");
    snapshots = parsed as Snapshot[];
  } catch (error) {
    throw new Error(`Snapshot history at ${OUT} could not be parsed (${error instanceof Error ? error.message : error}); refusing to overwrite it.`);
  }
  if (keepsExisting(snapshots, date, process.argv.includes("--supersede-same-day"))) {
    console.log(`Snapshot for ${date} already recorded; leaving history unchanged.`);
    return;
  }
  const before = existsSync(PARTS) ? JSON.parse(readFileSync(PARTS, "utf8")) as PartsFile : null;
  const previous = snapshots.filter((snapshot) => snapshot.date < date).slice(-1)[0];
  snapshots = upsertSnapshot(snapshots, date, scores, snapshotCauses(previous, before, scores, parts), bands);
  writeFileSync(OUT, JSON.stringify(snapshots));
  writeFileSync(PARTS, JSON.stringify({ date, parts } satisfies PartsFile));
  console.log(
    `Recorded snapshot ${date}: ${Object.keys(scores).length} countries. Total snapshots: ${snapshots.length}.`,
  );
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  try {
    main();
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  }
}
