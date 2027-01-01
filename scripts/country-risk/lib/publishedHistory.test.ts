import { describe, expect, it } from "vitest";
import type { ClientBase } from "pg";
import { historyPayload, recordHistory } from "./publishedHistory.js";

describe("4.3 immutable publication ledger", () => {
  it("reproduces all headline ratings from unrounded contributions then applies minimums", () => {
    const data = historyPayload();
    expect(data.hash).toMatch(/^[a-f0-9]{64}$/);
    expect(historyPayload().hash).toBe(data.hash);
    expect(data.scores).toHaveLength(218);
    expect(data.evidence).toHaveLength(654);
    for (const score of data.scores) {
      const links = data.evidence.filter(x => x.iso2 === score.iso2);
      expect(links.map(x => x.pillar)).toEqual(["aml", "governance", "sanctions"]);
      const total = links.reduce((sum, e) => sum + (e.contribution ?? 0), 0);
      const weighted = Math.round((total + 1e-9) * 10) / 10;
      expect(links[2].evidence.underlyingScore, score.iso2).toBe(weighted);
      expect(Math.max(weighted, score.floors[0]?.value ?? 0)).toBe(score.score);
      if (!links[1].evidence.dimensions && links[1].evidence.governance?.coverageStatus !== "estimated") {
        expect(links[1].evidence.source).toMatchObject({ state: "unavailable", effectiveAt: null });
      }
    }
  });

  it("rolls back a conflicting existing day without changing or deleting any record", async () => {
    const calls: string[] = [];
    const db = { query: async (sql: string) => {
      calls.push(sql);
      return { rows: [{ run_hash: "different" }] };
    } } as unknown as ClientBase;
    await expect(recordHistory(db, "a".repeat(40), "apply")).rejects.toThrow(/Conflicting/);
    expect(calls[calls.length - 1]).toBe("ROLLBACK");
    expect(calls.join(" ")).not.toMatch(/INSERT|UPDATE|DELETE|COMMIT/);
  });
});
