import { describe, expect, it } from "vitest";
import { loadRecentViews, shortHash, splitViews, summarise, type PageView } from "./visitorSplit.js";

const chrome = (system: string, version: number, scripted = false) =>
  shortHash(`Mozilla/5.0 (${system}) AppleWebKit/537.36 (KHTML, like Gecko) ${scripted ? "Headless" : ""}Chrome/${version}.0.0.0 Safari/537.36`);
const WINDOWS = "Windows NT 10.0; Win64; x64", MAC = "Macintosh; Intel Mac OS X 10_15_7", LINUX = "X11; Linux x86_64";
const at = (day: number, time = "10:00:00") => Date.parse(`2026-12-${String(day).padStart(2, "0")}T${time}Z`);
const view = (browser: string, day: number, time?: string, path = "/fines"): PageView => ({ browser, path, at: at(day, time) });
/** A reader on the newest Chrome, three days running, so the newest version is known. */
const reader = [1, 2, 3].map((day) => view(chrome(day === 2 ? MAC : WINDOWS, 159), day));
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
    expect(splitViews([...reader, ...[1, 2, 3, 4].map((day) => view(chrome(WINDOWS, 250), day))]).filter((item) => item.kind === "robots")).toEqual([]);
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

  const SAFARI = shortHash("Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.2 Mobile/15E148 Safari/604.1");
  it("does not hold a busy day against a browser many people share", () => {
    const hour = (i: number) => `${String(Math.floor(i / 2)).padStart(2, "0")}:${i % 2 ? "31" : "00"}:00`;
    for (const browser of [chrome(WINDOWS, 159), SAFARI]) {
      const allDay = Array.from({ length: 48 }, (_, i) => view(browser, 2, hour(i), i % 2 ? "/" : "/fines"));
      const differentPages = Array.from({ length: 48 }, (_, i) => view(browser, 2, hour(i), `/case-${i}`));
      const sharedLink = Array.from({ length: 48 }, (_, i) => view(browser, 2, hour(i), "/"));
      const regular = [1, 2, 3].flatMap((day) => [0, 1, 2, 3, 4].map((i) => view(browser, day, `10:0${i}:00`, `/page-${i}`)));
      for (const views of [allDay, differentPages, sharedLink, regular]) expect(kinds(views, browser)).toEqual(["people"]);
    }
  });

  it("marks only the day a common browser was used to crawl", () => {
    const browser = chrome(WINDOWS, 159);
    const usual = Array.from({ length: 20 }, (_, i) => [8, 13, 18].map((hour) => view(browser, i + 1, `${String(hour).padStart(2, "0")}:00:00`))).flat();
    const crawl = Array.from({ length: 120 }, (_, i) => view(browser, 25, `${String(8 + Math.floor(i / 12)).padStart(2, "0")}:${String((i % 12) * 5).padStart(2, "0")}:00`, `/case-${i}`));
    const split = splitViews([...usual, ...crawl, view(chrome(MAC, 159), 2)]);
    expect(split.filter((item) => item.kind === "robots")).toHaveLength(120);
    expect(split.filter((item) => item.kind === "people")).toHaveLength(61);
  });

  it("keeps a rare browser's ordinary days when it misbehaves on one", () => {
    const pinged = Array.from({ length: 10 }, (_, i) => view("rare", 2, `10:${10 + i * 4}:00`, "/"));
    const split = splitViews([...reader, ...pinged, view("rare", 5), view("rare", 6)]).filter((item) => item.browser === "rare");
    expect(split.filter((item) => item.kind === "people").map((item) => item.at)).toEqual([at(5), at(6)]);
  });
});

describe("views that hold a visitor code", () => {
  const NEW = chrome(WINDOWS, 159);
  const visit = (visitor: string, paths: string[], extra: Partial<PageView> = {}, gap = 40, day = 2, browser = NEW): PageView[] =>
    paths.map((path, i) => ({ browser, path, at: at(day) + i * gap * 1000, visitor, country: "GB", ...extra }));
  const kindOf = (views: PageView[], visitor: string) => [...new Set(splitViews([...reader, ...views]).filter((item) => item.visitor === visitor).map((item) => item.kind))];

  it("judges each visitor by what they did, not by others on the same browser", () => {
    const pages = Array.from({ length: 45 }, (_, i) => `/case-${i}`);
    const views = [...visit("crawler", pages, {}, 5), ...visit("burst", pages.slice(0, 8), {}, 1), ...visit("reader", ["/", "/fines", "/fines", "/countries"])];
    expect(kindOf(views, "crawler")).toEqual(["robots"]);
    expect(kindOf(views, "burst")).toEqual(["robots"]);
    expect(kindOf(views, "reader")).toEqual(["people"]);
  });

  it("keeps two people apart when they read at the same moment", () => {
    const views = ["a", "b", "c", "d", "e", "f"].flatMap((name, i) => visit(name, ["/"], {}).map((item) => ({ ...item, at: item.at + i * 300 })));
    for (const name of ["a", "f"]) expect(kindOf(views, name)).toEqual(["people"]);
  });

  it("judges people on a browser it does not know by what each of them did", () => {
    const strangers = Array.from({ length: 14 }, (_, i) => visit(`p${i}`, ["/fines"], { source: "google.com" }, 40, 2, "samsung").map((item) => ({ ...item, at: at(2, `${String(7 + i).padStart(2, "0")}:00:00`) }))).flat();
    expect(kindOf(strangers, "p3")).toEqual(["people"]);
  });

  it("does not call an office that shares one network a burst", () => {
    expect(kindOf(visit("office", ["/", "/fines", "/countries", "/search", "/blog", "/about"], {}, 1), "office")).toEqual(["people"]);
  });

  const swarm = Array.from({ length: 30 }, (_, i) => visit(`swarm-${i}`, [`/case-${i}`], { country: "SG" }, 40, 2)).flat();
  it("finds a robot that changes its address, and leaves real readers from the same country alone", () => {
    const readers = [...visit("from-google", ["/fines"], { country: "SG", source: "google.com" }), ...visit("reads-on", ["/", "/fines"], { country: "SG" })];
    expect(kindOf([...swarm, ...readers], "swarm-3")).toEqual(["robots"]);
    expect(kindOf([...swarm, ...readers], "from-google")).toEqual(["people"]);
    expect(kindOf([...swarm, ...readers], "reads-on")).toEqual(["people"]);
    expect(kindOf(swarm.slice(0, 11), "swarm-3")).toEqual(["people"]);
    expect(splitViews([...reader, ...swarm], new Set(["swarm-3"])).find((item) => item.visitor === "swarm-3")?.kind).toBe("people");
  });

  it("finds a large swarm that returns to the same pages", () => {
    // 90 visitors over 30 pages, a quarter of them on one page.
    const large = Array.from({ length: 90 }, (_, i) => visit(`large-${i}`, [i % 4 ? `/case-${i % 29}` : "/countries"], { country: "SG" }, 40, 2)).flat();
    expect(kindOf(large, "large-4")).toEqual(["robots"]);
    expect(splitViews([...reader, ...large], new Set(["large-4"])).find((item) => item.visitor === "large-4")?.kind).toBe("people");
  });

  it("does not let a few active readers shield a swarm", () => {
    const small = Array.from({ length: 14 }, (_, i) => visit(`few-${i}`, [`/case-${i}`], { country: "SG" }, 40, 2)).flat();
    const marked = splitViews([...reader, ...small], new Set(["few-1", "few-2"]));
    expect(marked.find((item) => item.visitor === "few-5")?.kind).toBe("robots");
    expect(marked.find((item) => item.visitor === "few-1")?.kind).toBe("people");
  });

  it("does not call readers of a few shared links a swarm, or a crowd mostly on one page", () => {
    const links = Array.from({ length: 60 }, (_, i) => visit(`link-${i}`, [`/blog/${i % 5}`], { country: "GB" }, 40, 2)).flat();
    const popular = Array.from({ length: 60 }, (_, i) => visit(`pop-${i}`, [i % 3 ? "/blog/news" : `/case-${i}`], { country: "GB" }, 40, 2)).flat();
    expect(kindOf(links, "link-4")).toEqual(["people"]);
    expect(kindOf(popular, "pop-4")).toEqual(["people"]);
  });

  it("does not call a daily bookmark, or one link shared with many people, a swarm", () => {
    const bookmark = Array.from({ length: 25 }, (_, i) => visit(`daily-${i}`, ["/fines"], { country: "IE" }, 40, i + 1)).flat();
    const shared = Array.from({ length: 30 }, (_, i) => visit(`shared-${i}`, ["/countries/iran"], { country: "GB" }, 40, 2)).flat();
    expect(kindOf(bookmark, "daily-4")).toEqual(["people"]);
    expect(kindOf(shared, "shared-4")).toEqual(["people"]);
  });

  it("does not turn an old busy day into a crawl because few later views come without a code", () => {
    const busy = Array.from({ length: 25 }, (_, i) => ({ browser: NEW, path: `/case-${i}`, at: at(4) + i * 600_000 }));
    const later = Array.from({ length: 8 }, (_, d) => [{ browser: NEW, path: "/", at: at(10 + d) }, ...Array.from({ length: 24 }, (_, i) => visit(`v${d}-${i}`, ["/", "/fines"], {}, 40, 10 + d)).flat()]).flat();
    expect(splitViews([...busy, ...later]).filter((item) => item.at < at(5)).every((item) => item.kind === "people")).toBe(true);
  });

  it("copes with a very large crowd quickly", () => {
    const crowd = Array.from({ length: 50_000 }, (_, i) => ({ ...swarm[0], visitor: `c${i}`, at: at(2) + i }));
    const start = performance.now();
    splitViews(crowd);
    expect(performance.now() - start).toBeLessThan(3_000);
  });

  it("counts whoever opened the operations page as us for that day", () => {
    const views = [...visit("me", ["/", "/fines"]), ...visit("me", ["/ops"], { team: true }), ...visit("other", ["/"])];
    expect(kindOf(views, "me")).toEqual(["ours"]);
    expect(kindOf(views, "other")).toEqual(["people"]);
  });
});

describe("the visitor report", () => {
  it("counts every view once and lists only pages that could have been opened by people", () => {
    const views = [...reader, view(chrome(MAC, 159, true), 3, "11:00:00", "/ops-test"), view(chrome(WINDOWS, 120), 3, "11:00:00", "/robot-page")];
    const report = summarise(splitViews(views), 3, new Date("2026-12-03T20:00:00Z"));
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
    const sql = Object.assign(async (text: string, values: unknown[]) => { since = String(values[0]); return text.includes("product_funnel_events") ? [] : reader.map((row) => ({ ...row, at: String(row.at) })); }, {});
    const recent = await loadRecentViews(sql as never, new Date("2026-12-03T00:00:00Z"), new Date("2026-12-03T20:00:00Z"));
    expect(since).toBe("2026-11-04T00:00:00.000Z");
    expect(recent.map((item) => item.at)).toEqual([at(3)]);
  });
});
