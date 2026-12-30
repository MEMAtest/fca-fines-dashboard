import type { SqlClient } from "../db.js";
import type { PageView } from "./visitorSplit.js";

/** Where the visits that could be people came from, how they arrived and what they did. One visit is one visitor on one day. */
export interface Tally { name: string; visits: number }
export interface OriginCountry { code: string; visits: number; views: number; used: number; places: Tally[]; sources: Tally[]; pages: Tally[] }
export interface OriginSource { name: string; kind: SourceKind; visits: number; used: number }
export interface LongVisit { day: string; country: string | null; source: string; device: string | null; minutes: number; views: number; pages: string[]; did: string[] }
export interface OriginReport {
  /** The first day any of this was recorded, or null when nothing has been yet. */
  since: string | null;
  visits: number; views: number; used: number;
  /** Views we hold no details for, because the visitor's browser asks not to be followed. */
  hidden: number;
  countries: OriginCountry[]; sources: OriginSource[]; first: Tally[]; devices: Tally[]; longest: LongVisit[];
}

export type SourceKind = "Search" | "AI assistant" | "Email" | "Work chat" | "Social" | "Another site" | "Unknown";
const UNKNOWN = "Typed in, bookmarked or not shared";
const KNOWN_SOURCES: Array<[RegExp, string, SourceKind]> = [
  [/^(gemini|bard)\.google\.com$/, "Gemini", "AI assistant"],
  [/(^|\.)(chatgpt\.com|openai\.com)$/, "ChatGPT", "AI assistant"],
  [/(^|\.)perplexity\.ai$/, "Perplexity", "AI assistant"],
  [/(^|\.)claude\.ai$/, "Claude", "AI assistant"],
  [/(^|\.)copilot\.(microsoft\.com|cloud\.microsoft)$/, "Copilot", "AI assistant"],
  [/^(mail\.google\.com|com\.google\.android\.gm)$/, "Gmail", "Email"],
  [/(^|\.)outlook\.|^com\.microsoft\.office\.outlook$/, "Outlook", "Email"],
  [/(^|\.)mail\.yahoo\.com$/, "Yahoo Mail", "Email"],
  [/(^|\.)teams\.|^com\.microsoft\.teams$/, "Microsoft Teams", "Work chat"],
  [/(^|\.)slack\.com$|^com\.slack$/, "Slack", "Work chat"],
  [/^google\.[a-z.]+$|^com\.google\.android\.googlequicksearchbox$/, "Google", "Search"],
  [/(^|\.)bing\.com$/, "Bing", "Search"],
  [/(^|\.)yahoo\.(com|co\.[a-z]+)$/, "Yahoo", "Search"],
  [/^duckduckgo\.com$/, "DuckDuckGo", "Search"],
  [/^ecosia\.org$/, "Ecosia", "Search"],
  [/^search\.brave\.com$/, "Brave", "Search"],
  [/(^|\.)baidu\.com$/, "Baidu", "Search"],
  [/^(yandex\.[a-z.]+|ya\.ru)$/, "Yandex", "Search"],
  [/(^|\.)(linkedin\.com|lnkd\.in)$|^com\.linkedin\.android$/, "LinkedIn", "Social"],
  [/^(t\.co|x\.com|twitter\.com)$/, "X", "Social"],
  [/(^|\.)facebook\.com$/, "Facebook", "Social"],
  [/(^|\.)reddit\.com$/, "Reddit", "Social"],
];

export function nameSource(host: string | null | undefined, campaign: string | null | undefined): { name: string; kind: SourceKind } {
  if (campaign && /^e?-?mail|digest|newsletter/.test(campaign)) return { name: "Our emails", kind: "Email" };
  for (const value of [host, campaign]) {
    const found = value && KNOWN_SOURCES.find(([pattern]) => pattern.test(value));
    if (found) return { name: found[1], kind: found[2] };
  }
  if (host) return { name: host, kind: "Another site" };
  return campaign ? { name: `Link marked \u201c${campaign}\u201d`, kind: "Another site" } : { name: UNKNOWN, kind: "Unknown" };
}

/** Events that show someone used the site, and how to say so. Moving around the site is not on the list. */
const USED: Record<string, string> = {
  file_downloaded: "downloaded a file",
  evidence_export_completed: "downloaded a file",
  board_pack_downloaded: "downloaded a board pack",
  monitor_submitted: "asked for alerts",
  evidence_opened: "opened the evidence",
  evidence_drawer_opened: "opened the evidence",
  official_source_opened: "opened an official source",
};

/** What each visitor code did. Page views and events share the same daily code. */
export async function loadVisitActions(sql: SqlClient, since: Date): Promise<Map<string, string[]>> {
  const rows = await sql(
    `SELECT visitor_day AS visitor, array_agg(DISTINCT event_name) AS events
     FROM public.product_funnel_events
     WHERE created_at >= $1::timestamptz AND visitor_day IS NOT NULL AND event_name = ANY($2::text[])
     GROUP BY visitor_day`,
    [since.toISOString(), Object.keys(USED)],
  );
  return new Map(rows.map((row) => [String(row.visitor), [...new Set((row.events as string[]).map((event) => USED[event]))]]));
}

function tally(names: Array<string | null | undefined>, most: number): Tally[] {
  const counts = new Map<string, number>();
  for (const name of names) if (name) counts.set(name, (counts.get(name) ?? 0) + 1);
  return [...counts].map(([name, visits]) => ({ name, visits })).sort((a, b) => b.visits - a.visits || a.name.localeCompare(b.name)).slice(0, most);
}

/** A town is named only when two visits came from it, so the report never points at one person's town. */
function places(cities: Array<string | null | undefined>): Tally[] {
  const all = tally(cities, Infinity), named = all.filter((place) => place.visits >= 2).slice(0, 6);
  const rest = cities.length - named.reduce((sum, place) => sum + place.visits, 0);
  return named.length && rest ? [...named, { name: "Elsewhere", visits: rest }] : named;
}

export function summariseOrigins(people: PageView[], actions: Map<string, string[]>): OriginReport {
  const detailed = people.filter((view) => view.visitor);
  const since = detailed.length ? Math.min(...detailed.map((view) => view.at)) : null;
  const byVisitor = new Map<string, PageView[]>();
  for (const view of [...detailed].sort((a, b) => a.at - b.at)) byVisitor.set(view.visitor!, [...(byVisitor.get(view.visitor!) ?? []), view]);
  const visits = [...byVisitor].map(([code, views]) => {
    const arrival = views.find((view) => view.source || view.campaign);
    return {
      views, did: actions.get(code) ?? [], country: views[0].country ?? null, city: views[0].city, device: views[0].device ?? null,
      source: nameSource(arrival?.source, arrival?.campaign), pages: [...new Set(views.map((view) => view.path))],
    };
  });
  type Visit = (typeof visits)[number];
  const grouped = <K extends string>(key: (visit: Visit) => K) => {
    const groups = new Map<K, Visit[]>();
    for (const visit of visits) groups.set(key(visit), [...(groups.get(key(visit)) ?? []), visit]);
    return [...groups].sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0]));
  };
  const used = (list: Visit[]) => list.filter((visit) => visit.did.length).length;
  return {
    since: since === null ? null : new Date(since).toISOString().slice(0, 10),
    visits: visits.length, views: detailed.length, used: used(visits),
    hidden: since === null ? 0 : people.filter((view) => !view.visitor && view.at >= since).length,
    countries: grouped((visit) => visit.country ?? "").map(([code, list]) => ({
      code, visits: list.length, views: list.reduce((sum, visit) => sum + visit.views.length, 0), used: used(list),
      places: places(list.map((visit) => visit.city)),
      sources: tally(list.map((visit) => visit.source.name), 5),
      pages: tally(list.flatMap((visit) => visit.pages), 5),
    })),
    sources: grouped((visit) => visit.source.name).slice(0, 20).map(([name, list]) => ({ name, kind: list[0].source.kind, visits: list.length, used: used(list) })),
    first: tally(visits.map((visit) => visit.pages[0]), 10),
    devices: tally(visits.map((visit) => visit.device), 3),
    longest: visits.filter((visit) => visit.pages.length >= 3 || visit.did.length)
      .sort((a, b) => b.did.length - a.did.length || b.pages.length - a.pages.length || b.views[0].at - a.views[0].at).slice(0, 12)
      .map((visit) => ({
        day: new Date(visit.views[0].at).toISOString().slice(0, 10), country: visit.country, source: visit.source.name, device: visit.device,
        minutes: Math.round((visit.views[visit.views.length - 1].at - visit.views[0].at) / 60_000), views: visit.views.length, pages: visit.pages.slice(0, 12), did: visit.did,
      })),
  };
}

/** The visitor code and town are cleared after 13 months. The view itself, with its country and source, stays. */
export async function clearOldVisitDetails(sql: SqlClient): Promise<void> {
  await sql("UPDATE public.fca_pageviews SET visitor_day = NULL, city = NULL WHERE created_at < now() - interval '13 months' AND (visitor_day IS NOT NULL OR city IS NOT NULL)");
  await sql("UPDATE public.product_funnel_events SET visitor_day = NULL WHERE created_at < now() - interval '13 months' AND visitor_day IS NOT NULL");
}
