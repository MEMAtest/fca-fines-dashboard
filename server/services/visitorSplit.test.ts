import { describe, expect, it } from "vitest";
import { loadRecentViews, shortHash, splitViews, summarise, type PageView } from "./visitorSplit.js";

const chrome = (system: string, version: number, scripted = false) =>
  shortHash(`Mozilla/5.0 (${system}) AppleWebKit/537.36 (KHTML, like Gecko) ${scripted ? "Headless" : ""}Chrome/${version}.0.0.0 Safari/537.36`);
const WINDOWS = "Windows NT 10.0; Win64; x64", MAC = "Macintosh; Intel Mac OS X 10_15_7", LINUX = "X11; Linux x86_64";
const at = (day: number, time = "10:00:00") => Date.parse(`2026-12-${String(day).padStart(2, "0")}T${time}Z`);
const view = (browser: string, day: number, time?: string, path = "/fines"): PageView => ({ browser, path, at: at(day, time) });
/** A reader on the newest Chrome, three days running, so the newest version is known. */
const reader = [1, 2, 3].map((day) => view(chrome(WINDOWS, 159), day));
const kinds = (views: PageView[], browser: string) => [...new Set(splitViews([...reader, ...views]).filter((item) => item.browser === browser).map((item) => item.kind))];

describe("splitting page views", () => {
  it("leaves ordinary reading as people", () => {
    expect(splitViews(reader).map((item) => item.kind)).toEqual(["people", "people", "people"]);
    const slow = ["10:00:00", "10:00:40", "10:02:00", "10:03:10", "10:06:00", "10:09:00"].map((time, i) => view("iphone", 2, time, `/page-${i}`));
    expect(kinds(slow, "iphone")).toEqual(["people"]);
  });

  it("knows a test browser on a Mac as ours, and one elsewhere as a robot", () => {
    expect(kinds([view(chrome(MAC, 159, true), 2)], chrome(MAC, 159, true))).toEqual(["ours"]);
    expect(kinds([view(chrome(LINUX, 159, true), 2)], chrome(LINUX, 159, true))).toEqual(["robots"]);
  });

  it("treats a browser five versions behind as a robot, and four as a person", () => {
    expect(kinds([view(chrome(MAC, 154), 2)], chrome(MAC, 154))).toEqual(["robots"]);
    expect(kinds([view(chrome(MAC, 155), 2)], chrome(MAC, 155))).toEqual(["people"]);
  });

  it("does not let one false version make everyone else look old", () => {
    expect(splitViews([...reader, view(chrome(WINDOWS, 250), 2)]).filter((item) => item.kind === "robots")).toEqual([]);
  });

  it("catches five pages in a few seconds, but only that sitting", () => {
    const fast = [0, 1, 2, 3, 4].map((second) => view("phone", 2, `10:00:0${second}`, `/page-${second}`));
    const later = view("phone", 2, "15:00:00");
    const split = splitViews([...fast, later]);
    expect(split.filter((item) => item.kind === "robots")).toHaveLength(5);
    expect(split.find((item) => item.at === later.at)?.kind).toBe("people");
  });

  it("catches a crawler that works through the site, one that never sleeps, and one that only checks the home page", () => {
    const crawler = Array.from({ length: 24 }, (_, i) => view("crawler", 2, `${String(9 + Math.floor(i / 6)).padStart(2, "0")}:${String((i % 6) * 9).padStart(2, "0")}:00`, `/case-${i}`));
    const sleepless = Array.from({ length: 12 }, (_, i) => view("sleepless", 2, `${String(i * 2).padStart(2, "0")}:00:00`, i % 2 ? "/" : "/fines"));
    const pinger = Array.from({ length: 10 }, (_, i) => view("pinger", 2, `10:${10 + i * 4}:00`, "/"));
    for (const [name, views] of Object.entries({ crawler, sleepless, pinger })) expect(kinds(views, name), name).toEqual(["robots"]);
  });

  it("catches a script that opens the same list of pages on three days", () => {
    const list = (days: number[]) => days.flatMap((day) => [0, 1, 2, 3, 4].map((i) => view("script", day, `10:0${i}:00`, `/page-${i}`)));
    expect(kinds(list([1, 2, 3]), "script")).toEqual(["robots"]);
    expect(kinds(list([1, 2]), "script")).toEqual(["people"]);
  });

  it("does not call a common browser a robot for being seen all day", () => {
    const crowd = Array.from({ length: 14 }, (_, i) => view(chrome(WINDOWS, 159), 2, `${String(i + 6).padStart(2, "0")}:00:00`, i % 2 ? "/" : "/fines"));
    expect(kinds(crowd, chrome(WINDOWS, 159))).toEqual(["people"]);
  });
});

describe("the visitor report", () => {
  it("counts every view once and lists only pages that could have been opened by people", () => {
    const views = [...reader, view(chrome(MAC, 159, true), 3, "11:00:00", "/ops-test"), view(chrome(WINDOWS, 120), 3, "11:00:00", "/robot-page")];
    const report = summarise(views, 3, new Date("2026-12-03T20:00:00Z"));
    expect(report.totals).toEqual({ people: 3, robots: 1, ours: 1 });
    expect(report.daily).toEqual([
      { day: "2026-12-01", people: 1, robots: 0, ours: 0 },
      { day: "2026-12-02", people: 1, robots: 0, ours: 0 },
      { day: "2026-12-03", people: 1, robots: 1, ours: 1 },
    ]);
    expect(report.pages).toEqual([{ path: "/fines", views: 3 }]);
  });

  it("judges the last day against the last 30, and returns only the last day", async () => {
    let since = "";
    const sql = Object.assign(async (_text: string, values: unknown[]) => { since = String(values[0]); return reader.map((row) => ({ ...row, at: String(row.at) })); }, {});
    const recent = await loadRecentViews(sql as never, new Date("2026-12-03T00:00:00Z"), new Date("2026-12-03T20:00:00Z"));
    expect(since).toBe("2026-11-04T00:00:00.000Z");
    expect(recent.map((item) => item.at)).toEqual([at(3)]);
  });
});
