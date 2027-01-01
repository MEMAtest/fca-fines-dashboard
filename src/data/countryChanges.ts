/**
 * Country-risk changes surface — a deterministic "what changed" builder.
 *
 * This module assembles dated change events strictly from data the repository
 * already tracks. It fabricates nothing: every event is derived from an
 * existing, cited source module (FATF plenary cycles, the promoted sanctions
 * snapshot, the EU tax list, the FIU/Egmont and BO-register review dates, and
 * the forward score-snapshot history). No external feeds are read here.
 *
 * Shape: a flat, reverse-chronological list of `ChangeEvent`s that both the
 * `/countries/changes` page and the `changes.xml` RSS feed render.
 */

import { FATF_ASSESSMENT_SUPPLEMENT, FATF_RERATINGS } from "./fatfAssessmentSupplement.js";
import {
  getCountryByIso2,
  countrySlug,
  type Country,
} from "./countries.js";
import {
  FATF_CHANGE_LOG,
  fatfLabel,
  type FatfChange,
} from "./fatfStatus.js";
import {
  SANCTIONS_APPROVED_SNAPSHOT,
} from "./sanctionsApprovedData.js";
import {
  EU_TAX_LIST,
  EU_TAX_LIST_CHANGES,
  EU_TAX_LIST_REVIEWED,
  EU_TAX_LIST_SOURCE_URL,
} from "./euTaxList.js";
import {
  EGMONT_REVIEWED,
  EGMONT_SOURCE_URL,
} from "./egmontMembership.js";
import {
  BO_REGISTERS_REVIEWED,
  BO_REGISTERS_SOURCE_URL,
} from "./boRegisters.js";
import {
  COMPARABLE_METHODOLOGY_VERSIONS,
  CURRENT_COUNTRY_RISK_METHODOLOGY_VERSION,
  isScoreRuleChange,
  SCORE_RULE_CHANGE,
  COUNTRY_METHOD_WHAT_CHANGED,
} from "./countryRiskMethodology.js";
import { bandLabel } from "./countryRiskScore.js";
import { METHOD_RELEASES } from "./methodMoves.js";
import scoreSnapshotsRaw from "./scoreSnapshots.json" with { type: "json" };
import { amendment } from "./countryEvidence.js";

/** The kinds of change event this surface tracks (all derived, none invented). */
export type ChangeKind =
  | "eu-aml"
  | "fatf"
  | "evaluation"
  | "sanctions"
  | "eu-tax-list"
  | "score"
  | "fiu"
  | "bo-register";

export interface ChangeEvent {
  /** ISO date the change took effect (YYYY-MM-DD). */
  date: string;
  /** ISO2 of the country affected, or undefined for a global/list-wide event. */
  iso2?: string;
  /** Whether this event is about a single country or a global list. */
  scope: "country" | "global";
  kind: ChangeKind;
  /** Short headline, e.g. "Iraq added to the FATF grey list". */
  title: string;
  /** One-sentence detail with context. */
  detail: string;
  /** Where the change should link to (country page or source). */
  href: string;
  /** Present on score events so consumers can reject stale/rebased methodologies. */
  methodologyVersion?: string;
}

interface ScoreSnapshot {
  date: string;
  scores: Record<string, number>;
  /** Snapshots without this marker are historical and never enter the current feed. */
  methodologyVersion?: string;
}

/** Human label for a change kind (filter chips + RSS categories). */
export const CHANGE_KIND_LABELS: Record<ChangeKind, string> = {
  "eu-aml": "EU anti-money laundering",
  fatf: "FATF listing",
  evaluation: "FATF evaluation",
  sanctions: "Sanctions",
  "eu-tax-list": "EU tax list",
  score: "Risk score",
  fiu: "FIU membership",
  "bo-register": "Ownership register",
};

function countryName(iso2: string): string {
  return getCountryByIso2(iso2)?.name ?? iso2;
}

/** Country page href, or the /countries index if the code does not resolve. */
function countryHref(iso2: string): string {
  const country = getCountryByIso2(iso2);
  return country ? `/countries/${countrySlug(country)}` : "/countries";
}

// ── FATF plenary changes ─────────────────────────────────────────────────────

/** One event per FATF addition/removal in the multi-cycle change-log. */
function fatfEvents(): ChangeEvent[] {
  return FATF_CHANGE_LOG.map((change: FatfChange): ChangeEvent => {
    const name = countryName(change.iso2);
    const list = fatfLabel(change.listing).toLowerCase();
    const verb = change.change === "added" ? "added to" : "removed from";
    return {
      date: change.date,
      iso2: change.iso2,
      scope: "country",
      kind: "fatf",
      title: `${name} ${verb} the FATF ${list}`,
      detail:
        change.change === "added"
          ? `${name} was placed on the FATF ${list} at the plenary that ended on ${dateInWords(change.date)}.`
          : `${name} was removed from the FATF ${list} at the plenary that ended on ${dateInWords(change.date)}, having addressed its action plan.`,
      href: countryHref(change.iso2),
    };
  });
}

const dateInWords = (date: string) => new Date(`${date}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
const monthName = (date: string) => new Date(`${date.slice(0, 7)}-01T00:00:00Z`).toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });

/** New FATF evaluations we picked up from the report before FATF updated its workbook. */
function evaluationEvents(): ChangeEvent[] {
  const reratings = FATF_RERATINGS.map((entry): ChangeEvent => {
    const name = countryName(entry.iso2);
    const recommendations = Object.keys(entry.reratings).map((key) => key.slice(1));
    return {
      date: entry.addedAt,
      iso2: entry.iso2,
      scope: "country",
      kind: "evaluation",
      title: `${name}: improved FATF ratings now used in our score`,
      detail: `A follow-up report published in ${monthName(entry.publishedAt)} raised its ratings on Recommendations ${new Intl.ListFormat("en-GB").format(recommendations)}.`,
      href: countryHref(entry.iso2),
    };
  });
  return FATF_ASSESSMENT_SUPPLEMENT.map(({ record, publishedAt, addedAt }): ChangeEvent => {
    const name = countryName(record.iso2);
    const published = new Date(`${publishedAt}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
    const ratings = Object.values(record.effectiveness);
    const good = ratings.filter((rating) => rating === "HE" || rating === "SE").length;
    const low = ratings.filter((rating) => rating === "LE").length;
    return {
      // When our scores changed, so the weekly email does not skip it as old news.
      date: addedAt,
      iso2: record.iso2,
      scope: "country",
      kind: "evaluation",
      title: `${name}: new FATF evaluation now used in our score`,
      detail: `In the report published on ${published}, assessors rated ${good} of 11 effectiveness outcomes high or substantial and ${low} low.`,
      href: countryHref(record.iso2),
    };
  }).concat(reratings);
}

// ── Sanctions snapshot promotion ─────────────────────────────────────────────

/**
 * The sanctions snapshot promotion is one dated global event, plus per-country
 * events only for real dated legal changes (SANCTIONS_LEGAL_EVENTS).
 */
/** Real dated sanctions-programme events, each cited to the official notice. */
const SANCTIONS_LEGAL_EVENTS: ReadonlyArray<{
  date: string;
  iso2: string;
  title: string;
  detail: string;
  sourceUrl: string;
}> = [
  {
    date: "2026-09-18",
    iso2: "ET",
    title: "Ethiopia-Related Sanctions programme expired (OFAC)",
    detail:
      "The national emergency declared in E.O. 14046 expired on 18 September 2026; OFAC moved the Ethiopia-Related Sanctions programme to inactive and removed it from its active programmes list.",
    sourceUrl: "https://ofac.treasury.gov/recent-actions/20260918",
  },
];

function sanctionsEvents(): ChangeEvent[] {
  const effectiveAt = SANCTIONS_APPROVED_SNAPSHOT.effectiveAt;
  if (!effectiveAt) return [];
  const events: ChangeEvent[] = [
    {
      date: effectiveAt,
      scope: "global",
      kind: "sanctions",
      title: `Sanctions information updated (${SANCTIONS_APPROVED_SNAPSHOT.countryCount} countries)`,
      detail: `We rechecked country sanctions against the official US (OFAC), UK, EU and UN lists. They cover ${SANCTIONS_APPROVED_SNAPSHOT.countryCount} countries and ${SANCTIONS_APPROVED_SNAPSHOT.approvedCount} programmes.`,
      href: "/countries/methodology",
    },
  ];

  // Per-country events are limited to real, dated legal events. The snapshot
  // promotion date is a RegActions re-promotion, not a listing change, so it
  // must never be presented per country (it feeds the Movers panel).
  for (const event of SANCTIONS_LEGAL_EVENTS) {
    if (!getCountryByIso2(event.iso2)) continue;
    events.push({
      date: event.date,
      iso2: event.iso2,
      scope: "country",
      kind: "sanctions",
      title: event.title,
      detail: event.detail,
      href: event.sourceUrl,
    });
  }
  return events;
}

// ── EU tax list ──────────────────────────────────────────────────────────────

/**
 * The EU tax-list update is one dated global event, plus a per-country event
 * for each currently listed jurisdiction (dated to the same Council update).
 */
function euTaxListEvents(): ChangeEvent[] {
  if (!EU_TAX_LIST_REVIEWED) return [];
  const listed = [...EU_TAX_LIST]
    .filter((entry) => Boolean(getCountryByIso2(entry.iso2)))
    .sort((a, b) => a.name.localeCompare(b.name));
  const names = listed.map((entry) => entry.name).join(", ");
  const events: ChangeEvent[] = [
    {
      date: EU_TAX_LIST_REVIEWED,
      scope: "global",
      kind: "eu-tax-list",
      title: `EU tax blacklist updated (${listed.length} jurisdictions listed)`,
      detail: `The Council of the EU updated its list of non-cooperative jurisdictions for tax purposes (Annex I). Currently listed: ${names}.`,
      href: EU_TAX_LIST_SOURCE_URL,
    },
  ];
  // Per-country events ONLY for genuine deltas: a long-listed jurisdiction
  // re-confirmed by the Council did not change and must not appear as a dated
  // change (review finding: 8 of 10 listed countries were listed years ago).
  for (const entry of EU_TAX_LIST_CHANGES.added) {
    events.push({
      date: EU_TAX_LIST_CHANGES.date,
      iso2: entry.iso2,
      scope: "country",
      kind: "eu-tax-list",
      title: `${entry.name} added to the EU tax blacklist`,
      detail: `The Council of the EU added ${entry.name} to its list of non-cooperative jurisdictions for tax purposes (Annex I).`,
      href: countryHref(entry.iso2),
    });
  }
  for (const entry of EU_TAX_LIST_CHANGES.removed) {
    events.push({
      date: EU_TAX_LIST_CHANGES.date,
      iso2: entry.iso2,
      scope: "country",
      kind: "eu-tax-list",
      title: `${entry.name} removed from the EU tax blacklist`,
      detail: `The Council of the EU removed ${entry.name} from its list of non-cooperative jurisdictions for tax purposes (Annex I).`,
      href: countryHref(entry.iso2),
    });
  }
  return events;
}

// ── Score-snapshot deltas ────────────────────────────────────────────────────

/**
 * Per-country score-move events, derived by comparing consecutive dated score
 * snapshots. With a single snapshot there is no delta and this returns nothing;
 * a real trend only accrues once a second snapshot is recorded. Small moves are
 * suppressed so noise does not swamp the feed.
 *
 * Exposed with an optional `snapshots` arg so the zero-delta path can be tested
 * deterministically against a fixture.
 */
export function scoreDeltaEvents(
  snapshots: ScoreSnapshot[] = scoreSnapshotsRaw as unknown as ScoreSnapshot[],
  minDelta = 0.5,
  methodologyVersion?: string,
): ChangeEvent[] {
  // A methodology migration/rebaseline must not look like a country-level
  // move. Only compare snapshots carrying the same current methodology marker;
  // old unmarked v1/v2 history is intentionally excluded from notifications.
  const versions = methodologyVersion === undefined ? COMPARABLE_METHODOLOGY_VERSIONS : [methodologyVersion];
  const compatible = snapshots.filter((snapshot) => snapshot.methodologyVersion !== undefined && versions.includes(snapshot.methodologyVersion));
  if (compatible.length < 2) return [];
  const ordered = [...compatible].sort((a, b) => a.date.localeCompare(b.date));
  const events: ChangeEvent[] = [];
  for (let i = 1; i < ordered.length; i++) {
    const prev = ordered[i - 1];
    const curr = ordered[i];
    for (const iso2 of Object.keys(curr.scores)) {
      const before = prev.scores[iso2];
      const after = curr.scores[iso2];
      if (before === undefined || after === undefined) continue;
      // Announced once, with its reason, by scoreRuleEvents().
      if (isScoreRuleChange(iso2, prev.methodologyVersion, curr.methodologyVersion)) continue;
      const delta = Math.round((after - before) * 10) / 10;
      if (Math.abs(delta) < minDelta) continue;
      const country = getCountryByIso2(iso2);
      if (!country) continue;
      const direction = delta > 0 ? "rose" : "fell";
      events.push({
        date: curr.date,
        iso2,
        scope: "country",
        kind: "score",
        title: `${country.name} risk score ${direction} ${before.toFixed(1)} to ${after.toFixed(1)}`,
        detail: `The RegActions composite country-risk score for ${country.name} ${direction} from ${before.toFixed(1)} to ${after.toFixed(1)} out of 10 between ${dateInWords(prev.date)} and ${dateInWords(curr.date)}.`,
        href: countryHref(iso2),
        methodologyVersion: methodologyVersion ?? CURRENT_COUNTRY_RISK_METHODOLOGY_VERSION,
      });
    }
  }
  return events;
}

/** Published scores that moved because our scoring rule changed, said plainly as our change. */
function scoreRuleEvents(): ChangeEvent[] {
  return SCORE_RULE_CHANGE.moved.map((item): ChangeEvent => {
    const name = countryName(item.iso2);
    return {
      date: SCORE_RULE_CHANGE.date,
      iso2: item.iso2,
      scope: "country",
      kind: "score",
      title: `${name} risk score raised from ${item.before.toFixed(1)} to ${item.after.toFixed(1)} under our new minimum-score rule`,
      detail: `We changed how we score, so this is not a new event in ${name}. It now has a minimum score because it is ${item.reason}.`,
      href: countryHref(item.iso2),
      methodologyVersion: SCORE_RULE_CHANGE.version,
    };
  });
}

/** A change of method is one site-wide entry, never a string of country moves. */
function methodEvents(): ChangeEvent[] {
  return [{
    date: COUNTRY_METHOD_WHAT_CHANGED.date,
    scope: "global",
    kind: "score",
    title: "We changed how we rate country risk (method 4.3.0)",
    detail: COUNTRY_METHOD_WHAT_CHANGED.summary,
    href: "/countries/methodology",
    methodologyVersion: COUNTRY_METHOD_WHAT_CHANGED.version,
  }];
}

// ── Coarse review-date events (FIU / BO register) ────────────────────────────

/**
 * The Egmont FIU membership and BO-register datasets carry a single review
 * date each. These are coarse, list-wide "reviewed" events (not per-country
 * changes) so the surface honestly records when the framework data was last
 * refreshed, without asserting any per-country movement.
 */
function reviewedEvents(): ChangeEvent[] {
  const events: ChangeEvent[] = [];
  if (EGMONT_REVIEWED) {
    events.push({
      date: EGMONT_REVIEWED,
      scope: "global",
      kind: "fiu",
      title: "Egmont Group FIU membership reviewed",
      detail: `RegActions reviewed Egmont Group financial-intelligence-unit membership against the published members list on ${EGMONT_REVIEWED}.`,
      href: EGMONT_SOURCE_URL,
    });
  }
  if (BO_REGISTERS_REVIEWED) {
    events.push({
      date: BO_REGISTERS_REVIEWED,
      scope: "global",
      kind: "bo-register",
      title: "Beneficial-ownership register availability reviewed",
      detail: `RegActions refreshed beneficial-ownership register availability from the Open Ownership map on ${BO_REGISTERS_REVIEWED}.`,
      href: BO_REGISTERS_SOURCE_URL,
    });
  }
  return events;
}

// ── Assembly ─────────────────────────────────────────────────────────────────

/**
 * Every derived change event, newest-first. Ties on date are broken by kind
 * then title so the ordering is deterministic across builds.
 */
export function buildCountryChanges(): ChangeEvent[] {
  const announcements: ChangeEvent[] = [...amendment.additions, ...amendment.removals].map(iso2 => {
    const addition = amendment.additions.includes(iso2);
    return {
      date: amendment.date, iso2, kind: "eu-aml", scope: "country", href: amendment.source,
      title: countryName(iso2) + (addition ? " · EU addition announced" : " · EU removal announced"),
      detail: (addition
        ? "Outside the EU high-risk list → addition announced. Review customers with links to this jurisdiction before the change applies."
        : "On the EU high-risk list → removal announced. Do not lift checks on the announcement alone.") +
        " The Commission reassessed financial crime risks. Check the effective date in the Official Journal. No automatic score change.",
    };
  });
  const all = [
    ...announcements,
    ...fatfEvents(),
    ...evaluationEvents(),
    ...sanctionsEvents(),
    ...euTaxListEvents(),
    ...scoreDeltaEvents(),
    ...scoreRuleEvents(),
    ...methodEvents(),
    // Coarse dataset-"reviewed" events are deliberately excluded: they assert
    // no per-country movement, yet would headline the feed, the sitemap
    // lastmod and the weekly digest every time a review date is bumped.
  ];
  return all.sort((a, b) => {
    if (a.date !== b.date) return a.date < b.date ? 1 : -1;
    if (a.kind !== b.kind) return a.kind.localeCompare(b.kind);
    return a.title.localeCompare(b.title);
  });
}

/**
 * Digest safety gate: score events from an older/rebased methodology are not
 * subscriber changes. Non-score events are unaffected and continue through.
 */
export function currentMethodologyChangeEvents(
  events: ChangeEvent[] = buildCountryChanges(),
): ChangeEvent[] {
  return events.filter((event) =>
    event.kind !== "score" || event.methodologyVersion === CURRENT_COUNTRY_RISK_METHODOLOGY_VERSION,
  );
}

/** The distinct kinds present in the assembled feed, in stable label order. */
export function changeKindsPresent(events: ChangeEvent[] = buildCountryChanges()): ChangeKind[] {
  const present = new Set(events.map((event) => event.kind));
  return (Object.keys(CHANGE_KIND_LABELS) as ChangeKind[]).filter((kind) =>
    present.has(kind),
  );
}

const longDate = (date: string) =>
  new Date(`${date}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

/**
 * What a change of method did to one country: its rating moved, or it was rated
 * for the first time. Shown on that country's own record only. The site-wide feed
 * keeps a single entry for the method, so a method change never reads there as a
 * string of country moves.
 */
export function methodMoveEvents(iso2: string): ChangeEvent[] {
  const code = iso2.toUpperCase();
  const country = getCountryByIso2(code);
  if (!country) return [];
  const events: ChangeEvent[] = [];
  for (const release of METHOD_RELEASES) {
    const changed = `We changed how we rate country risk on ${longDate(release.date)} (method ${release.version}).`;
    const base = { date: release.date, iso2: code, scope: "country", kind: "score", href: "/countries/methodology", methodologyVersion: release.version } as const;
    const move = release.moves.find((item) => item.iso2 === code);
    if (move) {
      const bands = move.fromBand === move.toBand
        ? `Still ${bandLabel(move.toBand)} risk.`
        : `${bandLabel(move.fromBand)} risk to ${bandLabel(move.toBand)} risk.`;
      events.push({ ...base, title: `Rating moved from ${move.from.toFixed(1)} to ${move.to.toFixed(1)} under our new method`, detail: `${bands} ${changed}` });
    }
    const first = release.firstRated.find((item) => item.iso2 === code);
    if (first) {
      events.push({ ...base, title: `First rated: ${first.to.toFixed(1)}, ${bandLabel(first.toBand)} risk`, detail: `We began rating ${country.name} on ${longDate(release.date)} (method ${release.version}).` });
    }
  }
  return events;
}

/**
 * The most recent developments for one country (per-country card). Global
 * events are excluded so the card only shows changes attributable to that
 * jurisdiction. Returns an empty array when there are none, so the caller can
 * honestly omit the card entirely.
 */
export function recentChangesForCountry(
  iso2: string,
  limit = 3,
  events: ChangeEvent[] = buildCountryChanges(),
): ChangeEvent[] {
  const code = iso2.toUpperCase();
  const own = events.filter((event) => event.scope === "country" && event.iso2 === code);
  // A stable sort keeps the feed's own order within a day and puts the method note first on its day.
  return [...methodMoveEvents(code), ...own]
    .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0))
    .slice(0, limit);
}

/** Group the feed by ISO date, newest-first, for the grouped page list. */
export interface ChangeDateGroup {
  date: string;
  events: ChangeEvent[];
}

export function changesByDate(
  events: ChangeEvent[] = buildCountryChanges(),
): ChangeDateGroup[] {
  const byDate = new Map<string, ChangeEvent[]>();
  for (const event of events) {
    const arr = byDate.get(event.date) ?? [];
    arr.push(event);
    byDate.set(event.date, arr);
  }
  return [...byDate.entries()]
    .sort((a, b) => (a[0] < b[0] ? 1 : -1))
    .map(([date, group]) => ({ date, events: group }));
}

export type { ScoreSnapshot, Country };
