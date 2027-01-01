/**
 * The monthly score update: every country score that moved in a calendar month,
 * with the reason. Built only from recorded snapshots and dated events, so a
 * month with no snapshot has no page and a move with no recorded cause says so.
 */
import scoreSnapshotsRaw from "./scoreSnapshots.json" with { type: "json" };
import { countrySlug, getCountryByIso2 } from "./countries.js";
import { buildCountryChanges, type ChangeEvent } from "./countryChanges.js";
import { bandFor, type RiskBand } from "./countryRiskScore.js";
import { currentBandFor } from "./countryRiskV3.js";
import { isScoreRuleChange, SCORE_RULE_CHANGE } from "./countryRiskMethodology.js";
import { comparableSnapshots, type MoverSnapshot } from "./scoreMovers.js";
import { movedPartsSentence, type ScorePart } from "./scoreCauses.js";

export const SCORE_UPDATES_PATH = "/countries/score-updates";

type Snapshot = MoverSnapshot & { causes?: Record<string, ScorePart[]>; bands?: Record<string, RiskBand> };

function recordedBand(snapshot: Snapshot, iso2: string, score: number) {
  // Preserve the actual band, including provisional exceptions. Older releases used a different cutoff.
  return snapshot.bands?.[iso2] ?? (["4.2.0", "4.3.0"].includes(snapshot.methodologyVersion ?? "") ? currentBandFor(score) : bandFor(score));
}

export interface ScoreMove {
  iso2: string;
  name: string;
  href: string;
  before: number;
  after: number;
  delta: number;
  bandBefore: RiskBand;
  bandAfter: RiskBand;
  /** Plain reason, one or two sentences. */
  reason: string;
  /** True when we changed how we score, so nothing happened in the country. */
  ourChange: boolean;
}

export interface ScoreUpdate {
  /** "2026-12" */
  month: string;
  slug: string;
  /** "December 2026" */
  title: string;
  path: string;
  from: string;
  to: string;
  moves: ScoreMove[];
  /** FATF, sanctions and EU list events dated in the same weeks. */
  listings: ChangeEvent[];
  /** New evaluations that left the published score where it was. */
  evaluationsWithoutMove: ChangeEvent[];
  scored: number;
}

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const monthTitle = (month: string) => `${MONTHS[Number(month.slice(5)) - 1]} ${month.slice(0, 4)}`;

function moveReason(iso2: string, causes: ScorePart[], events: ChangeEvent[], ourChange: boolean): string {
  if (ourChange) {
    const rule = SCORE_RULE_CHANGE.moved.find((item) => item.iso2 === iso2);
    return `We changed how we score. This country now has a minimum score because it is ${rule?.reason}.`;
  }
  const sentence = movedPartsSentence(causes);
  // An evaluation is only the reason when it was the FATF ratings that moved.
  const rated = causes.some((part) => part === "effectiveness" || part === "safeguards");
  const evaluation = rated ? events.find((event) => event.iso2 === iso2 && event.kind === "evaluation") : undefined;
  return [sentence, evaluation?.detail].filter(Boolean).join(" ") || "We did not record which part of the score moved.";
}

export function buildScoreUpdates(
  snapshots: Snapshot[] = scoreSnapshotsRaw as unknown as Snapshot[],
  events: ChangeEvent[] = buildCountryChanges(),
): ScoreUpdate[] {
  // V3.1 and V3.2 shared weights; their two rule changes are identified below.
  // Keep their dated reports, not their scores, in the current archive. The
  // first V4 observation is a new baseline, never a move against a V3 score.
  const current = comparableSnapshots(snapshots) as Snapshot[];
  const historical = snapshots
    .filter(s => (s.methodologyVersion === "3.1.0" || s.methodologyVersion === "3.2.0")
      && (!current.length || s.date < current[0].date))
    .sort((a, b) => a.date.localeCompare(b.date));
  const archive = seriesUpdates(historical, events);
  // A transition month already published under the old method keeps its one
  // permanent URL and exact date range, even if another snapshot is added.
  const published = new Set(archive.map(update => update.month));
  return [...seriesUpdates(current, events).filter(update => !published.has(update.month)), ...archive];
}

function seriesUpdates(comparable: Snapshot[], events: ChangeEvent[]): ScoreUpdate[] {
  const months = [...new Set(comparable.map((snapshot) => snapshot.date.slice(0, 7)))];
  return months.flatMap((month): ScoreUpdate[] => {
    const inMonth = comparable.filter((snapshot) => snapshot.date.startsWith(month));
    const base = comparable.filter((snapshot) => snapshot.date < `${month}-01`).slice(-1)[0] ?? inMonth[0];
    const latest = inMonth[inMonth.length - 1];
    if (base === latest) return [];
    const during = events.filter((event) => event.scope === "country" && event.date > base.date && event.date <= latest.date);
    const window = comparable.filter((snapshot) => snapshot.date > base.date && snapshot.date <= latest.date);
    const moves = Object.entries(latest.scores).flatMap(([iso2, after]): ScoreMove[] => {
      const before = base.scores[iso2];
      const country = getCountryByIso2(iso2);
      if (before === undefined || before === after || !country) return [];
      const ourChange = isScoreRuleChange(iso2, base.methodologyVersion, latest.methodologyVersion);
      return [{
        iso2, name: country.name, href: `/countries/${countrySlug(country)}`, before, after,
        delta: Math.round((after - before) * 10) / 10, bandBefore: recordedBand(base, iso2, before), bandAfter: recordedBand(latest, iso2, after), ourChange,
        reason: moveReason(iso2, window.flatMap((snapshot) => snapshot.causes?.[iso2] ?? []), during, ourChange),
      }];
    }).sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta) || a.name.localeCompare(b.name));
    const moved = new Set(moves.map((move) => move.iso2));
    const slug = monthTitle(month).toLowerCase().replace(" ", "-");
    return [{
      month, slug, title: monthTitle(month), path: `${SCORE_UPDATES_PATH}/${slug}`, from: base.date, to: latest.date, moves,
      listings: during.filter((event) => ["fatf", "sanctions", "eu-tax-list", "eu-aml"].includes(event.kind)),
      evaluationsWithoutMove: during.filter((event) => event.kind === "evaluation" && !moved.has(event.iso2 ?? "")),
      scored: Object.keys(latest.scores).length,
    }];
  }).reverse();
}

/** The newest month that has finished on the given day. A month still running is never emailed as final. */
export function lastFinishedUpdate(today: string, updates = buildScoreUpdates()): ScoreUpdate | null {
  return updates.find((update) => update.month < today.slice(0, 7)) ?? null;
}

/** One sentence that is true for any month, including a quiet one. */
export function scoreUpdateSummary(update: ScoreUpdate): string {
  if (!update.moves.length) return `None of the ${update.scored} country scores moved.`;
  const own = update.moves.filter((move) => !move.ourChange);
  const up = own.filter((move) => move.delta > 0).length;
  const ours = update.moves.length - own.length;
  const parts = [up && `${up} rose`, own.length - up && `${own.length - up} fell`, ours && `${ours} moved because we changed our method`].filter(Boolean) as string[];
  return `${update.moves.length} of ${update.scored} country scores moved: ${parts.length > 1 ? `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}` : parts[0]}.`;
}
