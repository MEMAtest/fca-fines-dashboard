import { describe, expect, it, vi } from "vitest";
import type { Sql } from "postgres";
import { hideRulingsTakenDown } from "../scrapeFinma.js";

const listed = Array.from({ length: 19 }, (_, index) => `https://www.finma.ch/ruling-${index}/`);

function database(stored: Array<{ id: string; url: string }>) {
  const writes: unknown[][] = [];
  const sql = ((strings: TemplateStringsArray, ...values: unknown[]) => {
    if (strings.join("").includes("INSERT INTO regulatory_case_suppressions")) { writes.push(values); return Promise.resolve([]); }
    const current = values[0] as string[];
    return Promise.resolve(stored.filter((row) => !current.includes(row.url)));
  }) as unknown as Sql;
  return { sql, writes };
}

describe("FINMA rulings taken down", () => {
  const stored = [{ id: "still-listed", url: listed[0] }, { id: "gone", url: "https://www.finma.ch/gone/" }, { id: "still-opens", url: "https://www.finma.ch/opens/" }];

  it("hides a record only when it has left the list and its page is gone", async () => {
    const { sql, writes } = database(stored);
    expect(await hideRulingsTakenDown(sql, listed, async (url) => url.endsWith("/gone/"))).toBe(1);
    expect(writes).toEqual([["gone"]]);
  });

  it("hides nothing when the page could not be checked", async () => {
    const { sql, writes } = database(stored);
    expect(await hideRulingsTakenDown(sql, listed, async () => { throw new Error("timeout"); })).toBe(0);
    expect(writes).toEqual([]);
  });

  it("ignores a list too short to be the whole one", async () => {
    const { sql, writes } = database(stored);
    const isGone = vi.fn(async () => true);
    expect(await hideRulingsTakenDown(sql, listed.slice(0, 3), isGone)).toBe(0);
    expect(isGone).not.toHaveBeenCalled();
    expect(writes).toEqual([]);
  });
});
