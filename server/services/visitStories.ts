import type { SqlClient } from "../db.js";
import { groupBy } from "./groupBy.js";
import { nameSource, sharedTowns, townKey } from "./visitOrigins.js";
import type { PageView } from "./visitorSplit.js";

/** Something a visitor did, as recorded: a press, a download, a filter. Shares the visitor's daily code with their page views. */
export interface VisitEvent {
  visitor: string; event: string; at: number;
  country?: string | null; page?: string | null; kind?: string | null; label?: string | null; format?: string | null; filter?: string | null; filterAction?: string | null;
}
/** One page in a visit and what was done on it. `back` means they returned to the site after half an hour or more. */
export interface StoryStep { at: number; page: string; did: string[]; back?: boolean }
export interface VisitStory {
  at: number; country: string | null;
  /** Named only when somebody else came from the same town that day. */
  town: string | null;
  /** Null when how they arrived was not being recorded yet. */
  source: string | null;
  device: string | null;
  /** Time between first and last thing in each sitting. Time spent reading the last page is not known. */
  minutes: number; sittings: number; pages: number;
  steps: StoryStep[];
  /** Steps left out of a very long visit. */
  more: number;
  used: boolean;
  /** False when we hold presses but no page views, so it could not be checked for robots or for our own testing. */
  checked: boolean;
}
export interface StoryReport { visits: VisitStory[]; /** Visits not sent because the list is long. */ left: number }

const SITTING = 30 * 60_000, MOST_STEPS = 60, MOST_ACTIONS = 15;
/** The newest visits sent to the page: those that went past one page, and those that did not. */
const MOST = { longer: 200, short: 100 };
/** Presses that only tidy the screen say nothing about what somebody wanted. */
const TIDYING = /^(close|cancel|open menu|show fewer)\b/i;

/** Sent when a page opens, so they repeat the page view. */
const OPENINGS = ["fines_workspace_opened", "regulator_workspace_opened"];

export async function loadVisitEvents(sql: SqlClient, since: Date): Promise<VisitEvent[]> {
  const rows = await sql(
    `SELECT visitor_day AS visitor, event_name AS event, (extract(epoch FROM created_at) * 1000)::float8 AS at, country_code AS country,
            page_path AS page, action_kind AS kind, action_label AS label, export_format AS format, filter_dimension AS filter, filter_action AS "filterAction"
     FROM public.product_funnel_events
     WHERE created_at >= $1::timestamptz AND visitor_day IS NOT NULL AND event_name <> ALL($2::text[])
     ORDER BY created_at`,
    [since.toISOString(), OPENINGS],
  );
  return rows.map((row) => ({ ...row, visitor: String(row.visitor), event: String(row.event), at: Number(row.at) }));
}

const PHRASES: Record<string, string> = {
  evidence_opened: "Opened the evidence on a case", evidence_drawer_opened: "Opened the details of a case", official_source_opened: "Opened the official source",
  evidence_basket_added: "Saved a case to a list", comparison_mode_entered: "Started a comparison", comparison_selection_changed: "Changed what to compare",
  comparison_data_opened: "Opened the figures behind a comparison", comparison_link_copied: "Copied a link to a comparison",
  regulator_comparator_changed: "Changed what to compare", regulator_year_changed: "Changed the year", board_pack_started: "Started a Board Pack",
  board_pack_downloaded: "Downloaded a Board Pack", board_pack_advisory_opened: "Opened the offer of advice", board_pack_advisory_requested: "Asked for advice",
  monitor_submitted: "Asked for alerts", monitor_verified: "Confirmed their alerts", briefing_generated: "Made a briefing",
};

/** What one event was, in words. Null when it says nothing new: links open a page, which is already in the story. */
export function describeEvent(event: VisitEvent): string | null {
  const label = event.label?.trim() ?? "";
  if (event.event === "site_action") {
    if (event.kind === "outbound") return label ? `Followed a link to ${label}` : "Followed a link to another site";
    if (event.kind === "contact") return label === "mailto" ? "Pressed our email address" : null;
    if (event.kind !== "button" || TIDYING.test(label)) return null;
    return label && label !== "button" ? `Pressed \u201c${label.length > 60 ? `${label.slice(0, 59).trim()}\u2026` : label}\u201d` : "Pressed a button";
  }
  if (event.event === "file_downloaded") return event.format === "print" ? "Printed the page" : `Downloaded a file${event.format ? ` (${event.format.toUpperCase()})` : ""}`;
  if (event.event === "workspace_filter_changed") {
    const by = event.filter?.replace(/_/g, " ");
    return event.filterAction === "cleared" ? `Cleared the ${by ? `${by} filter` : "filters"}` : by ? `Filtered by ${by}` : "Used a filter";
  }
  return PHRASES[event.event] ?? null;
}

const USED_KINDS = new Set(["file_downloaded", "evidence_export_completed", "board_pack_downloaded", "monitor_submitted", "evidence_opened", "evidence_drawer_opened", "official_source_opened"]);

type Moment = { at: number; page: string | null; did: string | null; opened: boolean };

function stepsOf(moments: Moment[]): { steps: StoryStep[]; sittings: number; minutes: number } {
  const steps: StoryStep[] = [];
  let last: number | null = null, sittings = 0, active = 0, from = 0;
  for (const { at, page, did, opened } of moments) {
    const back = last !== null && at - last >= SITTING;
    if (last === null || back) { sittings += 1; from = steps.length; } else active += at - last;
    last = at;
    const current = back ? undefined : steps[steps.length - 1];
    if (!page && !current && !did) continue;
    // A press can be saved a moment after the next page opens, so look for its own page earlier in the same sitting.
    let step = !page || current?.page === page ? current : opened ? undefined : steps.slice(from).reverse().find((found) => found.page === page);
    if (!step) {
      step = { at, page: page ?? "", did: [], ...(back ? { back: true } : {}) };
      steps.push(step);
    }
    if (did) step.did.push(did);
  }
  return { steps, sittings, minutes: Math.round(active / 60_000) };
}

/** The same thing done many times in a row reads as one line. */
function inShort(did: string[]): string[] {
  const runs: Array<{ text: string; times: number }> = [];
  for (const text of did) {
    const run = runs[runs.length - 1];
    if (run?.text === text) run.times += 1;
    else runs.push({ text, times: 1 });
  }
  const lines = runs.map(({ text, times }) => (times > 1 ? `${text}, ${times} times` : text));
  return lines.length > MOST_ACTIONS ? [...lines.slice(0, MOST_ACTIONS), `And ${lines.length - MOST_ACTIONS} more`] : lines;
}

/**
 * What each visitor did on one day, newest first. `people` are the views that could be people; `seen` holds the code of
 * every view, so what a robot or one of us pressed is left out.
 */
export function tellStories(people: PageView[], seen: ReadonlySet<string>, events: VisitEvent[]): StoryReport {
  const byVisitor = groupBy(people.filter((view) => view.visitor), (view) => view.visitor!), eventsOf = groupBy(events, (event) => event.visitor);
  const towns = sharedTowns([...byVisitor.values()].map(([view]) => view));
  // Before 31 December 2026 page views had no code. Presses did, and three or more make a visit worth showing.
  const unchecked = [...eventsOf].filter(([code, list]) => !seen.has(code) && list.length >= 3).map(([code]) => code);
  const stories = [...byVisitor.keys(), ...unchecked].map((code): VisitStory => {
    const views = byVisitor.get(code) ?? [], done = eventsOf.get(code) ?? [], checked = views.length > 0;
    const moments: Moment[] = [
      ...views.map((view) => ({ at: view.at, page: view.path, did: null, opened: true })),
      ...done.flatMap((event): Moment[] => {
        const own: Moment = { at: event.at, page: event.page ?? null, did: describeEvent(event), opened: false };
        // Without page views, the link somebody pressed is the only record of the next page.
        const next = !checked && event.kind === "link" && event.label?.startsWith("/") ? [{ at: event.at + 1, page: event.label, did: null, opened: true }] : [];
        return [own, ...next];
      }),
    ].sort((a, b) => a.at - b.at);
    const { steps, sittings, minutes } = stepsOf(moments);
    const first = [...views].sort((a, b) => a.at - b.at)[0], arrival = views.find((view) => view.source || view.campaign);
    return {
      at: moments[0].at, country: first?.country ?? done[0]?.country ?? null,
      town: first?.city && towns.has(townKey(first)) ? first.city : null,
      source: checked ? nameSource(arrival?.source, arrival?.campaign).name : null, device: first?.device ?? null,
      minutes, sittings, pages: new Set(steps.map((step) => step.page)).size,
      steps: steps.slice(0, MOST_STEPS).map((step) => ({ ...step, did: inShort(step.did) })), more: Math.max(0, steps.length - MOST_STEPS),
      used: done.some((event) => USED_KINDS.has(event.event)), checked,
    };
  }).sort((a, b) => b.at - a.at);
  const longer = stories.filter((story) => !isShort(story)), short = stories.filter(isShort);
  const visits = [...longer.slice(0, MOST.longer), ...short.slice(0, MOST.short)].sort((a, b) => b.at - a.at);
  return { visits, left: stories.length - visits.length };
}

/** Opened one page and did nothing on it. */
const isShort = (story: VisitStory) => story.steps.length <= 1 && !story.steps.some((step) => step.did.length);
