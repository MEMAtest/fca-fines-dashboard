import { describe, expect, it } from "vitest";
import { clearOldVisitDetails, loadVisitActions, nameSource, summariseOrigins } from "./visitOrigins.js";
import type { PageView } from "./visitorSplit.js";

const START = Date.parse("2026-12-31T10:00:00Z");
const visit = (visitor: string, paths: string[], extra: Partial<PageView> = {}): PageView[] =>
  paths.map((path, i) => ({ browser: "b", path, at: START + i * 120_000, visitor, country: "GB", city: "London", device: "computer", ...(i ? { ...extra, source: null } : extra) }));

describe("naming where a visit came from", () => {
  it.each([
    ["google.com", null, "Google", "Search"], ["google.co.uk", null, "Google", "Search"], ["cn.bing.com", null, "Bing", "Search"],
    ["gemini.google.com", null, "Gemini", "AI assistant"], [null, "chatgpt.com", "ChatGPT", "AI assistant"], ["mail.google.com", null, "Gmail", "Email"],
    ["com.google.android.gm", null, "Gmail", "Email"], ["uk.search.yahoo.com", null, "Yahoo", "Search"], ["teams.public.onecdn.static.microsoft", null, "Microsoft Teams", "Work chat"],
    ["intranet.bank.com", null, "intranet.bank.com", "Another site"], ["google.com", "email", "Our emails", "Email"], [null, "mailchimp", "Link marked \u201cmailchimp\u201d", "Another site"], [null, "partner", "Link marked \u201cpartner\u201d", "Another site"],
    ["notgoogle.com", null, "notgoogle.com", "Another site"], [null, null, "Typed in, bookmarked or not shared", "Unknown"],
  ])("%s, %s", (host, campaign, name, kind) => expect(nameSource(host, campaign)).toEqual({ name, kind }));
});

describe("the report of where people come from", () => {
  const people = [
    ...visit("a", ["/", "/fines", "/"], { source: "google.com" }), ...visit("b", ["/fines"]),
    ...visit("c", ["/countries/angola"], { country: "AO", city: "Luanda", device: "phone" }),
    { browser: "b", path: "/", at: START + 5 }, { browser: "b", path: "/", at: START - 5 },
  ];
  const report = summariseOrigins(people, new Map([["a", ["downloaded a file"]]]));

  it("counts one visitor once and leaves out views without details, saying how many since it started", () => {
    expect(report).toMatchObject({ since: "2026-12-31", visits: 3, views: 5, used: 1, hidden: 1 });
    expect(report.countries.map(({ code, visits, views, used }) => [code, visits, views, used])).toEqual([["GB", 2, 4, 1], ["AO", 1, 1, 0]]);
    expect(report.first).toEqual([{ name: "/fines", visits: 1 }, { name: "/", visits: 1 }, { name: "/countries/angola", visits: 1 }].sort((x, y) => x.name.localeCompare(y.name)));
    expect(report.devices).toEqual([{ name: "computer", visits: 2 }, { name: "phone", visits: 1 }]);
  });

  it("names a town only when two visits came from it", () => {
    expect(report.countries[0].places).toEqual([{ name: "London", visits: 2 }]);
    expect(report.countries[1].places).toEqual([]);
    expect(JSON.stringify(report)).not.toContain("Luanda");
  });

  it("does not name a town for one person who came on two days", () => {
    const twice = summariseOrigins([...visit("x", ["/"], { city: "Oban" }), ...visit("y", ["/"], { city: "Oban" }).map((view) => ({ ...view, at: view.at + 86_400_000 }))], new Map());
    expect(twice.countries[0].places).toEqual([]);
  });

  it("keeps the source from the first page and shows the journey in order", () => {
    expect(report.sources[0]).toEqual({ name: "Typed in, bookmarked or not shared", kind: "Unknown", visits: 2, used: 0 });
    expect(report.longest).toEqual([{ day: "2026-12-31", country: "GB", source: "Google", device: "computer", minutes: 4, views: 3, pages: ["/", "/fines"], did: ["downloaded a file"] }]);
  });

  it("says nothing was recorded, rather than none, before the first detailed view", () => {
    expect(summariseOrigins([{ browser: "b", path: "/", at: START }], new Map())).toMatchObject({ since: null, visits: 0, hidden: 0, countries: [] });
  });

  it("reads actions by the same daily code, and clears codes and towns after 13 months", async () => {
    const calls: string[] = [];
    const sql = (async (text: string) => { calls.push(text); return [{ visitor: "a", events: ["evidence_opened", "evidence_drawer_opened", "file_downloaded"] }]; }) as never;
    expect((await loadVisitActions(sql, new Date(START))).get("a")).toEqual(["opened the evidence", "downloaded a file"]);
    calls.length = 0;
    await clearOldVisitDetails(sql);
    expect(calls).toHaveLength(2);
    for (const text of calls) { expect(text).toContain("13 months"); expect(text).toMatch(/^UPDATE/); }
  });
});
