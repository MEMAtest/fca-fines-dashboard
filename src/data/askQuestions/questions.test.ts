import { describe, expect, it } from "vitest";
import { parseAsk } from "../ask.js";
import { describe as write } from "../askDialogue.js";
import { NameIndex } from "../askNames.js";
import { understand } from "../askUnderstanding.js";
import { judge, type Item } from "./judge.js";
import recorded from "./names.json" with { type: "json" };
import questions from "./questions.json" with { type: "json" };

/**
 * About 1,000 questions and conversations written by people who had not seen how
 * Ask works: customers, reporters, compliance staff, dictation, typing slips.
 * `known` marks the ones Ask still reads differently. If one starts to pass,
 * the test asks for the mark to be removed, so the list only ever shrinks.
 */
const items = questions as (Item & { known?: string })[];
const rows = new Map<string, { raw: string; name: string; n: number }>();
for (const [name, n] of recorded as [string, number][]) {
  const raw = name.toLowerCase();
  const row = rows.get(raw);
  if (row) row.n += n;
  else rows.set(raw, { raw, name, n });
}
const names = new NameIndex(rows.values());
const title = (item: Item) => item.turns.map((turn) => turn.q).join(" → ");

describe("ordinary questions", () => {
  it("covers hundreds of questions, with few known gaps", () => {
    expect(items.length).toBeGreaterThan(900);
    expect(items.filter((item) => item.turns.length > 1).length).toBeGreaterThan(200);
    expect(items.filter((item) => item.known).length).toBeLessThanOrEqual(35);
  });
  it.each(items.filter((item) => !item.known).map((item) => [title(item), item] as const))("%s", (_, item) => {
    expect(judge(item, names)).toBe("");
  });
  it.each(items.filter((item) => item.known).map((item) => [title(item), item] as const))("known gap: %s", (_, item) => {
    expect(judge(item, names), "This now works. Remove its “known” mark in questions.json.").not.toBe("");
  });
  it("always writes an address that is read back as the same question", () => {
    for (const item of items) {
      let params = new URLSearchParams();
      for (const { q } of item.turns) {
        const read = understand(q, params, names, 2026, 12);
        for (const next of [read.next, ...(read.choices ?? []).map((choice) => choice.next)]) {
          if (!next) continue;
          const asked = new URLSearchParams(next).get("q")!;
          expect(write(parseAsk(asked, 2026))).toBe(asked);
        }
        if (read.next) params = new URLSearchParams(read.next);
      }
    }
  });
  it("never picks a misspelt company without asking", () => {
    for (const [typed, meant] of [["goldmn sachs fines", "Goldman Sachs"], ["was barclyas fined", "Barclays"], ["revoult penalties", "Revolut"], ["coinbsae", "Coinbase"], ["bank of amerika", "Bank of America"]]) {
      const read = understand(typed, new URLSearchParams(), names, 2026);
      expect(read.next, typed).toBeUndefined();
      expect(read.choices?.some((choice) => choice.label.includes(meant)), typed + ": " + JSON.stringify(read)).toBe(true);
    }
  });
  it("never answers for a similar company, or for everyone, when the one named is not on record", () => {
    for (const typed of ["Has Smith & Wesson been fined?", "has zebra fintel been fined", "why was Close Brothers fined", "how many times has Direct Line been fined"]) {
      const read = understand(typed, new URLSearchParams(), names, 2026, 12);
      expect(read.next, typed).toBeUndefined();
      expect(read.error, typed).toMatch(/can’t find|start with|Did you mean/);
    }
  });
  it("carries what was left out into the suggested answers", () => {
    const read = understand("goldmn sachs fines in March 2020", new URLSearchParams(), names, 2026, 12);
    expect(read.choices?.[0].notes?.join()).toContain("whole years");
  });
  it("does not answer “yes” to a question it cannot judge, and says when a reason was not recognised", () => {
    const safe = understand("is revolut safe", new URLSearchParams(), names, 2026, 12);
    expect(new URLSearchParams(safe.next).get("want")).toBeNull();
    expect(safe.notes?.join()).toContain("can’t judge");
    expect(understand("was barclays fined over a leaky roof", new URLSearchParams(), names, 2026, 12).notes?.join()).toMatch(/leaky|roof/);
  });
  it("keeps asking who was fined most while the filters change", () => {
    const first = understand("whos been fined the most by the fca", new URLSearchParams(), names, 2026, 12);
    const then = understand("last year", new URLSearchParams(first.next), names, 2026, 12);
    expect(new URLSearchParams(first.next).get("want")).toBe("firms");
    expect(new URLSearchParams(then.next).get("want")).toBe("firms");
  });
  it("reads any question quickly", () => {
    const start = performance.now();
    for (const item of items) understand(item.turns[0].q, new URLSearchParams(), names, 2026);
    expect((performance.now() - start) / items.length).toBeLessThan(50);
  });
});
