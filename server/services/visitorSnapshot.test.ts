import { describe, expect, it, vi } from "vitest";
import type { SqlClient } from "../db.js";
import { saveVisitorSnapshot, type VisitorSnapshot } from "./visitorSnapshot.js";
import { loadMonths, YEAR_VERSION, type MonthViews } from "./visitorYear.js";
import { shortHash, splitViews, type PageView } from "./visitorSplit.js";

const NOW = new Date("2027-01-15T12:00:00Z");
const row = (at: string, path: string, extra: object = {}) => ({ browser: "person-one", path, at: Date.parse(at), ...extra });
/** A database holding `views`, which answers the questions the report asks. */
function database(views: ReturnType<typeof row>[], saved: unknown = undefined) {
  const written: VisitorSnapshot[] = [], months: string[] = [];
  const sql = vi.fn(async (text: string, values: string[] = []) => {
    if (text.includes("FROM public.fca_pageviews")) {
      if (values[1] !== "9999-01-01T00:00:00.000Z") months.push(new Date(Date.parse(values[1]) - 1).toISOString().slice(0, 7));
      return views.filter((view) => view.at >= Date.parse(values[0]) && view.at < Date.parse(values[1]));
    }
    if (text.startsWith("SELECT report")) return saved ? [saved] : [];
    if (text.startsWith("INSERT")) written.push(JSON.parse(values[2]));
    return [];
  }) as unknown as SqlClient;
  return { sql, written, months };
}

describe("the visitor report RUNway reads", () => {
  it("holds this month and the twelve before it, with names for its pages", async () => {
    const { sql, written } = database([row("2026-03-04T10:00:00Z", "/fines?compare=2025"), row("2027-01-10T10:00:00Z", "/regulators/fca", { visitor: "a", country: "GB", network: "HSBC Bank plc", networkKind: "firm" })]);
    expect(await saveVisitorSnapshot(sql, NOW)).toEqual({ visits: 1, months: 13 });
    const [snapshot] = written;
    expect(snapshot.months.map((month) => month.month)).toEqual(["2026-01", "2026-02", "2026-03", "2026-04", "2026-05", "2026-06", "2026-07", "2026-08", "2026-09", "2026-10", "2026-11", "2026-12", "2027-01"]);
    expect(snapshot.months[2]).toMatchObject({ people: 1, pages: [{ path: "/fines", views: 1 }], final: true });
    expect(snapshot.months[12].final).toBe(false);
    expect(snapshot.names).toMatchObject({ "/fines": "Fines", "/regulators/fca": "FCA" });
    expect(snapshot.report.origins?.networks).toEqual([{ name: "HSBC Bank plc", kind: "firm", visits: 1, used: 0 }]);
    expect(snapshot.report.stories?.visits[0].network).toBe("HSBC Bank plc");
  });

  it("counts a finished month once, and the present one every time", async () => {
    const kept = (month: string, final = true): MonthViews => ({ month, people: 7, robots: 0, ours: 0, pages: [], final });
    const { sql, months } = database([]);
    const result = await loadMonths(sql, NOW, [kept("2026-11"), kept("2026-12", false)]);
    expect(result.find((month) => month.month === "2026-11")?.people).toBe(7);
    expect(months).not.toContain("2026-11");
    expect(months).toEqual(expect.arrayContaining(["2026-12", "2027-01"])); // December was saved before it ended
  });

  it("counts every month again when the rules for robots change", async () => {
    const saved = (version: number) => ({ version: String(version), months: [{ month: "2026-11", people: 7, robots: 0, ours: 0, pages: [], final: true }] });
    const same = database([], saved(YEAR_VERSION)), changed = database([], saved(YEAR_VERSION - 1));
    await saveVisitorSnapshot(same.sql, NOW);
    await saveVisitorSnapshot(changed.sql, NOW);
    expect(same.months).not.toContain("2026-11");
    expect(changed.months).toContain("2026-11");
  });
});

describe("a month that has only just begun", () => {
  it("still knows an old browser from the weeks before it", async () => {
    const chrome = (version: number, system: string) => shortHash(`Mozilla/5.0 (${system}) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${version}.0.0.0 Safari/537.36`);
    const mac = "Macintosh; Intel Mac OS X 10_15_7", windows = "Windows NT 10.0; Win64; x64";
    const december = [10, 11, 12].flatMap((day) => [mac, windows].map((system) => ({ ...row(`2026-12-${day}T10:00:00Z`, "/"), browser: chrome(150, system) })));
    const { sql } = database([...december, { ...row("2027-01-01T09:00:00Z", "/"), browser: chrome(120, mac) }, { ...row("2027-01-01T10:00:00Z", "/"), browser: chrome(150, mac) }]);
    const months = await loadMonths(sql, new Date("2027-01-01T12:00:00Z"));
    expect(months[12]).toMatchObject({ month: "2027-01", people: 1, robots: 1 });
    expect(months[11]).toMatchObject({ month: "2026-12", people: 6, robots: 0 });
  });
});

describe("visits from a data centre", () => {
  const view = (visitor: string, networkKind: string | null): PageView => ({ browser: shortHash("someone"), path: "/fines", at: Date.parse("2027-01-10T10:00:00Z"), visitor, country: "US", networkKind });
  it("are robots, unless something was pressed", () => {
    const kinds = Object.fromEntries(splitViews([view("quiet", "hosting"), view("pressed", "hosting"), view("bank", "firm"), view("home", null)], new Set(["pressed"])).map(({ visitor, kind }) => [visitor, kind]));
    expect(kinds).toEqual({ quiet: "robots", pressed: "people", bank: "people", home: "people" });
  });
});
