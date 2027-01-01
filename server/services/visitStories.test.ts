import { describe, expect, it } from "vitest";
import type { PageView } from "./visitorSplit.js";
import { describeEvent, loadVisitEvents, tellStories, type VisitEvent } from "./visitStories.js";

const START = Date.parse("2027-01-04T10:00:00Z"), MINUTE = 60_000;
const view = (visitor: string, path: string, minute: number, extra: Partial<PageView> = {}): PageView => ({ browser: "b", path, at: START + minute * MINUTE, visitor, country: "GR", city: "Athens", device: "phone", ...extra });
const event = (visitor: string, minute: number, extra: Partial<VisitEvent> = {}): VisitEvent => ({ visitor, event: "site_action", kind: "button", label: "Map", page: "/countries", country: "GR", at: START + minute * MINUTE, ...extra });
const tell = (views: PageView[], events: VisitEvent[] = [], also: string[] = []) => tellStories(views, new Set([...views.map((item) => item.visitor!), ...also]), events);

describe("the story of a visit", () => {
  it("puts pages and presses in order, with each press under its own page", () => {
    const [story] = tell([view("a", "/countries", 2), view("a", "/", 0, { source: "google.com" }), view("a", "/fines", 5)], [
      event("a", 3), event("a", 3.5), event("a", 4, { label: "Close" }), event("a", 5.01, { label: "Ratings" }),
      event("a", 6, { event: "file_downloaded", format: "csv", page: "/fines", kind: null, label: null }),
    ]).visits;
    expect(story).toMatchObject({ country: "GR", source: "Google", device: "phone", minutes: 6, sittings: 1, pages: 3, used: true, checked: true, more: 0 });
    expect(story.steps.map((step) => [step.page, step.did])).toEqual([["/", []], ["/countries", ["Pressed \u201cMap\u201d, 2 times", "Pressed \u201cRatings\u201d"]], ["/fines", ["Downloaded a file (CSV)"]]]);
  });

  it("starts a new sitting after half an hour and does not count the gap as time on the site", () => {
    const [story] = tell([view("a", "/", 0), view("a", "/", 1), view("a", "/", 200), view("a", "/fines", 203)]).visits;
    expect(story).toMatchObject({ sittings: 2, minutes: 4, pages: 2 });
    expect(story.steps.map((step) => [step.page, step.back ?? false])).toEqual([["/", false], ["/", true], ["/fines", false]]);
  });

  it("names a town only when somebody else came from it that day", () => {
    expect(tell([view("a", "/", 0)]).visits[0].town).toBeNull();
    expect(JSON.stringify(tell([view("a", "/", 0), view("b", "/", 0, { city: "Patras" })]))).not.toMatch(/Athens|Patras/);
    expect(tell([view("a", "/", 0), view("b", "/", 1)]).visits.map((story) => story.town)).toEqual(["Athens", "Athens"]);
  });

  it("leaves out what a robot or one of us pressed", () => {
    expect(tell([view("a", "/", 0)], [event("ours", 1), event("ours", 2), event("ours", 3)], ["ours"]).visits).toHaveLength(1);
  });

  it("builds older visits from presses alone and says they were not checked", () => {
    const old = [event("old", 0, { kind: "link", label: "/countries", page: "/" }), event("old", 1), event("old", 2, { kind: "link", label: "/fines" })];
    const [story] = tell([], old).visits;
    expect(story).toMatchObject({ checked: false, source: null, device: null, town: null, country: "GR" });
    expect(story.steps.map((step) => [step.page, step.did])).toEqual([["/", []], ["/countries", ["Pressed \u201cMap\u201d"]], ["/fines", []]]);
    expect(tell([], old.slice(0, 2)).visits).toEqual([]);
  });

  it("keeps the newest visits and says how many were left out", () => {
    const report = tell(Array.from({ length: 130 }, (_, i) => view(`v${i}`, "/", i)));
    expect(report.visits).toHaveLength(100);
    expect(report.left).toBe(30);
    expect(report.visits[0].at).toBe(START + 129 * MINUTE);
  });

  it("shortens a very long visit", () => {
    const [story] = tell(Array.from({ length: 70 }, (_, i) => view("a", `/countries/c${i}`, i))).visits;
    expect(story.steps).toHaveLength(60);
    expect(story).toMatchObject({ more: 10, pages: 70 });
  });
});

describe("saying what somebody did", () => {
  const say = (extra: Partial<VisitEvent>) => describeEvent(event("a", 0, extra));
  it.each<[Partial<VisitEvent>, string | null]>([
    [{ label: "button" }, "Pressed a button"], [{ label: null }, "Pressed a button"], [{ label: "x".repeat(80) }, `Pressed \u201c${"x".repeat(59)}\u2026\u201d`],
    [{ kind: "link", label: "/fines" }, null], [{ kind: "outbound", label: "www.fca.org.uk" }, "Followed a link to www.fca.org.uk"],
    [{ kind: "contact", label: "blob" }, null], [{ kind: "contact", label: "mailto" }, "Pressed our email address"],
    [{ event: "file_downloaded", format: "print" }, "Printed the page"], [{ event: "workspace_filter_changed", filter: "breach_type", filterAction: "applied" }, "Filtered by breach type"],
    [{ event: "workspace_filter_changed", filter: "year", filterAction: "cleared" }, "Cleared the year filter"], [{ event: "evidence_opened" }, "Opened the evidence on a case"], [{ event: "evidence_export_completed" }, null],
  ])("%j", (extra, words) => expect(say(extra)).toBe(words));
});

it("reads events that carry a code, and not the ones that repeat a page view", async () => {
  let asked: { text: string; values: unknown[] } | undefined;
  const sql = (async (text: string, values: unknown[]) => { asked = { text, values }; return [{ visitor: "a", event: "site_action", at: String(START) }]; }) as never;
  expect(await loadVisitEvents(sql, new Date(START))).toEqual([{ visitor: "a", event: "site_action", at: START }]);
  expect(asked!.text).toContain("visitor_day IS NOT NULL");
  expect(asked!.values[1]).toEqual(["fines_workspace_opened", "regulator_workspace_opened", "comparison_mode_entered"]);
});
