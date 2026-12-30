import { createHash } from "node:crypto";
import type { SqlClient } from "../db.js";

/**
 * Splits page views into our own testing, likely robots and views that could be people.
 * It reads only what each view already holds: the page, the time and a scrambled browser name.
 * Nothing says which visitor made a view, so "could be people" is the most it can say.
 */
export type ViewKind = "people" | "robots" | "ours";
export interface PageView { browser: string; path: string; at: number }
export interface VisitorDay { day: string; people: number; robots: number; ours: number }
export interface VisitorReport { days: number; totals: Record<ViewKind, number>; daily: VisitorDay[]; pages: Array<{ path: string; views: number }> }

/** The release check, up to 23 December 2026. Since then our checks give their name and are not counted. */
const RELEASE_CHECK = "cc3036d78a";
/**
 * Chrome and Edge update themselves every two weeks. In our own record (August to December 2026) real browsers had
 * left a version after about ten weeks, while robots kept the same one for months.
 */
const VERSIONS_BEHIND = 5;
const MINUTE = 60_000;

const SYSTEMS = {
  Mac: "Macintosh; Intel Mac OS X 10_15_7",
  Windows: "Windows NT 10.0; Win64; x64",
  Linux: "X11; Linux x86_64",
  Android: "Linux; Android 10; K",
} as const;
interface KnownBrowser { version: number; scripted: boolean; system: keyof typeof SYSTEMS }

/** Browser names are stored scrambled, so scramble the standard Chrome and Edge names and compare. */
export function knownBrowsers(): Map<string, KnownBrowser> {
  const known = new Map<string, KnownBrowser>();
  for (const system of Object.keys(SYSTEMS) as Array<keyof typeof SYSTEMS>) {
    for (let version = 80; version <= 260; version += 1) {
      for (const scripted of [false, true]) {
        for (const phone of ["", "Mobile "]) {
          const name = `Mozilla/5.0 (${SYSTEMS[system]}) AppleWebKit/537.36 (KHTML, like Gecko) ${scripted ? "Headless" : ""}Chrome/${version}.0.0.0 ${phone}Safari/537.36`;
          for (const full of [name, `${name} Edg/${version}.0.0.0`]) known.set(shortHash(full), { version, scripted, system });
        }
      }
    }
  }
  return known;
}
export const shortHash = (name: string) => createHash("sha256").update(name).digest("hex").slice(0, 10);

const dayOf = (at: number) => new Date(at).toISOString().slice(0, 10);
function groupBy<T>(items: T[], key: (item: T) => string): Map<string, T[]> {
  const groups = new Map<string, T[]>();
  for (const item of items) {
    const found = groups.get(key(item));
    if (found) found.push(item);
    else groups.set(key(item), [item]);
  }
  return groups;
}
const middle = (values: number[]) => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)];

/** The newest Chrome seen on at least three days, so one false name cannot move it. */
function newestVersion(views: PageView[], known: Map<string, KnownBrowser>): number {
  const days = new Map<number, Set<string>>();
  for (const view of views) {
    const browser = known.get(view.browser);
    if (browser && !browser.scripted) days.set(browser.version, (days.get(browser.version) ?? new Set()).add(dayOf(view.at)));
  }
  return Math.max(0, ...[...days].filter(([, seen]) => seen.size >= 3).map(([version]) => version));
}

/** One browser type's views on one day, judged together. */
function looksAutomatic(day: PageView[], common: boolean): boolean {
  const pages = new Set(day.map((view) => view.path)).size;
  if (day.length >= 10 && pages === 1) return true; // only ever checks one page
  if (day.length >= 20 && pages / day.length >= 0.85) return true; // works through the site page by page
  return !common && new Set(day.map((view) => new Date(view.at).getUTCHours())).size >= 12; // awake all day and night
}

/** Views less than 30 minutes apart are one sitting. Nobody reads five pages at under two seconds each. */
function sittings(day: PageView[]): PageView[][] {
  const found: PageView[][] = [];
  for (const view of day) {
    const last = found[found.length - 1];
    if (last && view.at - last[last.length - 1].at < 30 * MINUTE) last.push(view);
    else found.push([view]);
  }
  return found;
}
const tooFast = (sitting: PageView[]) =>
  sitting.length >= 5 && middle(sitting.slice(1).map((view, i) => view.at - sitting[i].at)) < 2_000;

/** The same five or more pages, no more and no fewer, on three days: a script with a list. */
function followsList(views: PageView[]): boolean {
  const lists = new Map<string, number>();
  for (const day of groupBy(views, (view) => dayOf(view.at)).values()) {
    const pages = [...new Set(day.map((view) => view.path))].sort();
    if (pages.length >= 5) lists.set(pages.join(" "), (lists.get(pages.join(" ")) ?? 0) + 1);
  }
  return Math.max(0, ...lists.values()) >= 3;
}

/** What one browser type is, when its name or its habits over the whole period give it away. */
function judgeType(views: PageView[], browser: KnownBrowser | undefined, newest: number): { kind: ViewKind | null; robotDays: Set<string> } {
  const robotDays = new Set<string>();
  if (views[0].browser === RELEASE_CHECK || (browser?.scripted && browser.system === "Mac")) return { kind: "ours", robotDays };
  if (browser?.scripted || (browser && browser.version <= newest - VERSIONS_BEHIND)) return { kind: "robots", robotDays };
  if (views.length >= 20 && new Set(views.map((view) => view.path)).size === 1) return { kind: "robots", robotDays };
  if (followsList(views)) return { kind: "robots", robotDays };
  // Many people share a common browser, so being seen all day proves nothing about it. Few people here use Linux.
  const common = Boolean(browser) && browser!.system !== "Linux";
  let caught = 0;
  for (const [day, seen] of groupBy(views, (view) => dayOf(view.at))) {
    if (looksAutomatic(seen, common)) { robotDays.add(day); caught += seen.length; }
  }
  return { kind: caught * 2 >= views.length ? "robots" : null, robotDays };
}

export function splitViews(views: PageView[]): Array<PageView & { kind: ViewKind }> {
  const known = knownBrowsers(), newest = newestVersion(views, known), out: Array<PageView & { kind: ViewKind }> = [];
  for (const [name, seen] of groupBy([...views].sort((a, b) => a.at - b.at), (view) => view.browser)) {
    const { kind, robotDays } = judgeType(seen, known.get(name), newest);
    for (const [day, dayViews] of groupBy(seen, (view) => dayOf(view.at))) {
      const whole = kind ?? (robotDays.has(day) ? "robots" : null);
      for (const sitting of whole ? [dayViews] : sittings(dayViews)) {
        const verdict = whole ?? (tooFast(sitting) ? "robots" : "people");
        for (const view of sitting) out.push({ ...view, kind: verdict });
      }
    }
  }
  return out;
}

const DAY = 24 * 60 * MINUTE;
/** The first moment of the period: midnight, `days` days ago with today counted. */
const startOf = (days: number, now: Date) => Date.parse(dayOf(now.getTime())) - (days - 1) * DAY;

async function loadViews(sql: SqlClient, since: number): Promise<PageView[]> {
  const rows = await sql(
    `SELECT left(user_agent_hash, 10) AS browser, path, (extract(epoch FROM created_at) * 1000)::float8 AS at
     FROM public.fca_pageviews WHERE created_at >= $1::timestamptz ORDER BY created_at`,
    [new Date(since).toISOString()],
  );
  return rows.map((row) => ({ browser: String(row.browser ?? ""), path: String(row.path), at: Number(row.at) }));
}

export async function loadVisitorReport(sql: SqlClient, days: number, now = new Date()): Promise<VisitorReport> {
  return summarise(await loadViews(sql, startOf(days, now)), days, now);
}

/** Views since a moment, judged against the last 30 days because one day alone shows too little of a robot's habits. */
export async function loadRecentViews(sql: SqlClient, since: Date, now = new Date()) {
  return splitViews(await loadViews(sql, Math.min(startOf(30, now), since.getTime()))).filter((view) => view.at >= since.getTime());
}

export function summarise(views: PageView[], days: number, now: Date): VisitorReport {
  const totals: Record<ViewKind, number> = { people: 0, robots: 0, ours: 0 }, pages = new Map<string, number>();
  const daily = Array.from({ length: days }, (_, i): VisitorDay => ({ day: dayOf(now.getTime() - (days - 1 - i) * DAY), people: 0, robots: 0, ours: 0 }));
  const byDay = new Map(daily.map((day) => [day.day, day]));
  for (const view of splitViews(views)) {
    const day = byDay.get(dayOf(view.at));
    if (!day) continue;
    day[view.kind] += 1;
    totals[view.kind] += 1;
    if (view.kind === "people") pages.set(view.path, (pages.get(view.path) ?? 0) + 1);
  }
  return { days, totals, daily, pages: [...pages].map(([path, count]) => ({ path, views: count })).sort((a, b) => b.views - a.views || a.path.localeCompare(b.path)).slice(0, 10) };
}
