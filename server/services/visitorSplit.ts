import { createHash } from "node:crypto";
import type { SqlClient } from "../db.js";
import { loadVisitActions, summariseOrigins, type OriginReport } from "./visitOrigins.js";

/**
 * Splits page views into our own testing, likely robots and views that could be people.
 * Older views hold only the page, the time and a scrambled browser name, so they are judged by browser type.
 * Since 31 December 2026 a view also holds a code that changes daily, so each visitor is judged by what they did.
 * Robots that behave like readers still get through, so "could be people" is the most it can say.
 */
export type ViewKind = "people" | "robots" | "ours";
export interface PageView {
  browser: string; path: string; at: number;
  visitor?: string | null; country?: string | null; city?: string | null; source?: string | null; campaign?: string | null; device?: string | null;
  /** Opened by someone signed in to the operations page. */
  team?: boolean;
}
export interface VisitorDay { day: string; people: number; robots: number; ours: number }
export interface VisitorReport { days: number; totals: Record<ViewKind, number>; daily: VisitorDay[]; pages: Array<{ path: string; views: number }>; origins?: OriginReport }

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
/** `version` is Chrome's or Edge's. Safari and Firefox have none here: they are known only so a busy day is not held against them. */
interface KnownBrowser { version: number | null; scripted: boolean; system: keyof typeof SYSTEMS | "Apple" | "Firefox" }

/** Browser names are stored scrambled, so scramble the standard names and compare. */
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
  const add = (name: string, system: KnownBrowser["system"]) => known.set(shortHash(name), { version: null, scripted: false, system });
  for (let version = 115; version <= 260; version += 1) {
    for (const system of ["Windows NT 10.0; Win64; x64", "Macintosh; Intel Mac OS X 10.15"]) add(`Mozilla/5.0 (${system}; rv:${version}.0) Gecko/20100101 Firefox/${version}.0`, "Firefox");
  }
  for (let major = 15; major <= 30; major += 1) {
    for (let minor = 0; minor <= 9; minor += 1) {
      const safari = "AppleWebKit/605.1.15 (KHTML, like Gecko)", version = `${major}.${minor}`;
      add(`Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) ${safari} Version/${version} Safari/605.1.15`, "Apple");
      // Since iOS 26 the phone's own version stays at 18 in the name while Safari's moves on.
      const systems = [`${major}_${minor}`, ...[1, 2, 3, 4, 5].map((patch) => `${major}_${minor}_${patch}`), ...(major >= 26 ? [5, 6, 7].map((frozen) => `18_${frozen}`) : [])];
      for (const system of systems) {
        for (const device of ["iPhone; CPU iPhone OS", "iPad; CPU OS"]) add(`Mozilla/5.0 (${device} ${system} like Mac OS X) ${safari} Version/${version} Mobile/15E148 Safari/604.1`, "Apple");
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

/** The newest Chrome seen on three days and on two kinds of device, so one false name cannot make everyone else look old. */
function newestVersion(views: PageView[], known: Map<string, KnownBrowser>): number {
  const seen = new Map<number, { days: Set<string>; systems: Set<string> }>();
  for (const view of views) {
    const browser = known.get(view.browser);
    if (!browser?.version || browser.scripted) continue;
    const found = seen.get(browser.version) ?? { days: new Set<string>(), systems: new Set<string>() };
    found.days.add(dayOf(view.at));
    found.systems.add(browser.system);
    seen.set(browser.version, found);
  }
  return Math.max(0, ...[...seen].filter(([, { days, systems }]) => days.size >= 3 && systems.size >= 2).map(([version]) => version));
}

const pagesIn = (day: PageView[]) => new Set(day.map((view) => view.path));
/** Page after page with hardly any repeats. Readers keep coming back to the same few. */
const crawls = (day: PageView[]) => day.length >= 20 && pagesIn(day).size / day.length >= 0.85;

/** Days on which a common browser, shared by many people, was used to crawl: many pages at once, and far more than it ever has. */
function crawlDays(days: Map<string, PageView[]>): Set<string> {
  const usual = middle([...days.values()].map((day) => day.length));
  return new Set([...days].filter(([, day]) => days.size >= 5 && day.length >= usual * 5 && crawls(day)).map(([name]) => name));
}

/** Days on which a rare browser behaved like a program. So few people have one that its views can be judged together. */
function programDays(days: Map<string, PageView[]>): Set<string> {
  const listOf = (day: PageView[]) => [...pagesIn(day)].sort().join(" ");
  const lists = groupBy([...days].filter(([, day]) => pagesIn(day).size >= 5), ([, day]) => listOf(day));
  return new Set([...days].filter(([, day]) =>
    crawls(day)
    || (day.length >= 10 && pagesIn(day).size === 1) // only ever checks one page
    || new Set(day.map((view) => new Date(view.at).getUTCHours())).size >= 12 // awake all day and night
    || (lists.get(listOf(day))?.length ?? 0) >= 3, // opens the same list of pages on three days
  ).map(([name]) => name));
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

/** One visitor's day that no reader has: pages in a burst, forty different pages, or awake all day and night. */
const isProgram = (day: PageView[]) =>
  sittings(day).some(tooFast) || (day.length >= 40 && crawls(day)) || new Set(day.map((view) => new Date(view.at).getUTCHours())).size >= 12;

/** Few readers here use Linux, so it is judged like a rare browser. */
const shared = (browser: KnownBrowser | undefined) => Boolean(browser && browser.system !== "Linux");

/** What one browser type is, or the days on which it was a robot. */
function judgeType(days: Map<string, PageView[]>, name: string, browser: KnownBrowser | undefined, newest: number): { kind: ViewKind | null; robotDays: Set<string> } {
  const none = new Set<string>();
  if (name === RELEASE_CHECK || (browser?.scripted && browser.system === "Mac")) return { kind: "ours", robotDays: none };
  if (browser?.scripted || (browser?.version && browser.version <= newest - VERSIONS_BEHIND)) return { kind: "robots", robotDays: none };
  if (shared(browser)) return { kind: null, robotDays: crawlDays(days) };
  const robotDays = programDays(days);
  const all = [...days.values()].flat(), caught = all.filter((view) => robotDays.has(dayOf(view.at))).length;
  const always = (robotDays.size >= 3 && caught * 2 >= all.length) || (all.length >= 20 && days.size >= 3 && pagesIn(all).size === 1);
  return { kind: always ? "robots" : null, robotDays };
}

export function splitViews(views: PageView[]): Judged[] {
  const known = knownBrowsers(), newest = newestVersion(views, known), out: Judged[] = [];
  for (const [name, seen] of groupBy([...views].sort((a, b) => a.at - b.at), (view) => view.browser)) {
    // With a visitor code nobody on a common browser needs judging by what others on it did.
    const together = shared(known.get(name)) ? seen.filter((view) => !view.visitor) : seen;
    const { kind, robotDays } = judgeType(groupBy(together, (view) => dayOf(view.at)), name, known.get(name), newest);
    for (const views of groupBy(seen.filter((view) => view.visitor), (view) => view.visitor!).values()) {
      const verdict = kind ?? ((!shared(known.get(name)) && robotDays.has(dayOf(views[0].at))) || isProgram(views) ? "robots" : "people");
      for (const view of views) out.push({ ...view, kind: verdict });
    }
    for (const [day, dayViews] of groupBy(seen.filter((view) => !view.visitor), (view) => dayOf(view.at))) {
      const whole = kind ?? (robotDays.has(day) ? "robots" : null);
      for (const sitting of whole ? [dayViews] : sittings(dayViews)) {
        const verdict = whole ?? (tooFast(sitting) ? "robots" : "people");
        for (const view of sitting) out.push({ ...view, kind: verdict });
      }
    }
  }
  return withoutSwarms(withTeam(out));
}

type Judged = PageView & { kind: ViewKind };
/** Whoever opened the operations page is one of us, for the whole of that day. */
function withTeam(views: Judged[]): Judged[] {
  const team = new Set(views.filter((view) => view.team && view.visitor).map((view) => view.visitor));
  return views.map((view) => (view.team || team.has(view.visitor ?? "") ? { ...view, kind: "ours" } : view));
}

/**
 * A swarm: one country, or one browser within it, sending visitor after visitor who opens a single page, says nothing
 * about where they came from and never returns. That is one robot changing its address, not a crowd of readers.
 */
function withoutSwarms(views: Judged[]): Judged[] {
  const visits = [...groupBy(views.filter((view) => view.kind === "people" && view.visitor && view.country), (view) => view.visitor!).values()];
  const quiet = (visit: Judged[]) => visit.length === 1 && !visit[0].source && !visit[0].campaign;
  const swarm = new Set<string>();
  for (const key of [(visit: Judged[]) => visit[0].country!, (visit: Judged[]) => `${visit[0].country} ${visit[0].browser}`]) {
    const groups = new Map<string, Judged[][]>();
    for (const visit of visits) groups.set(key(visit), [...(groups.get(key(visit)) ?? []), visit]);
    for (const group of groups.values()) {
      const alone = group.filter(quiet);
      if (group.length >= 20 && alone.length / group.length >= 0.9) for (const visit of alone) swarm.add(visit[0].visitor!);
    }
  }
  return views.map((view) => (view.kind === "people" && swarm.has(view.visitor ?? "") ? { ...view, kind: "robots" } : view));
}

const DAY = 24 * 60 * MINUTE;
/** The first moment of the period: midnight, `days` days ago with today counted. */
const startOf = (days: number, now: Date) => Date.parse(dayOf(now.getTime())) - (days - 1) * DAY;

async function loadViews(sql: SqlClient, since: number): Promise<PageView[]> {
  const rows = await sql(
    `SELECT left(user_agent_hash, 10) AS browser, path, (extract(epoch FROM created_at) * 1000)::float8 AS at,
            visitor_day AS visitor, country_code AS country, city, source_host AS source, campaign, device, team
     FROM public.fca_pageviews WHERE created_at >= $1::timestamptz ORDER BY created_at`,
    [new Date(since).toISOString()],
  );
  return rows.map((row) => ({ ...row, browser: String(row.browser ?? ""), path: String(row.path), at: Number(row.at) }));
}

export async function loadVisitorReport(sql: SqlClient, days: number, now = new Date()): Promise<VisitorReport> {
  const since = startOf(days, now);
  const [views, actions] = await Promise.all([loadViews(sql, since), loadVisitActions(sql, new Date(since))]);
  const split = splitViews(views);
  return { ...summarise(split, days, now), origins: summariseOrigins(split.filter((view) => view.kind === "people"), actions) };
}

/** Views since a moment, judged against the last 30 days because one day alone shows too little of a robot's habits. */
export async function loadRecentViews(sql: SqlClient, since: Date, now = new Date()) {
  return splitViews(await loadViews(sql, Math.min(startOf(30, now), since.getTime()))).filter((view) => view.at >= since.getTime());
}

export function summarise(split: Judged[], days: number, now: Date): VisitorReport {
  const totals: Record<ViewKind, number> = { people: 0, robots: 0, ours: 0 }, pages = new Map<string, number>();
  const daily = Array.from({ length: days }, (_, i): VisitorDay => ({ day: dayOf(now.getTime() - (days - 1 - i) * DAY), people: 0, robots: 0, ours: 0 }));
  const byDay = new Map(daily.map((day) => [day.day, day]));
  for (const view of split) {
    const day = byDay.get(dayOf(view.at));
    if (!day) continue;
    day[view.kind] += 1;
    totals[view.kind] += 1;
    if (view.kind === "people") pages.set(view.path, (pages.get(view.path) ?? 0) + 1);
  }
  return { days, totals, daily, pages: [...pages].map(([path, count]) => ({ path, views: count })).sort((a, b) => b.views - a.views || a.path.localeCompare(b.path)).slice(0, 10) };
}
