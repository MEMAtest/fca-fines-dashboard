import { beforeEach, describe, expect, it, vi } from "vitest";
import { askQuery } from "./ask.js";
import {
  CREATE_FINE_WORDING_FUNCTION,
  CREATE_FINE_WORDING_INDEX,
  FINE_WORDING_FUNCTION,
  FINE_WORDING_IDS_SQL,
  FINE_WORDING_INDEX,
  FINE_WORDING_SQL,
  fineWordingReady,
  forgetFineWordingCheck,
} from "./fineWordingIndex.js";

describe("the fine wording index", () => {
  beforeEach(forgetFineWordingCheck);

  it("is rebuilt whenever the rule changes", () => {
    // The rule changed? Run `npx tsx scripts/run-ask-fine-index-migration.ts --apply`
    // on the live database, then update this name. Until it is built, Ask is correct but slow.
    expect(FINE_WORDING_INDEX).toBe("idx_canonical_ask_fine_c7875ae97b");
  });

  it("holds the same rule Ask reads directly, and is never replaced in place", () => {
    expect(CREATE_FINE_WORDING_FUNCTION).toContain(FINE_WORDING_SQL);
    expect(CREATE_FINE_WORDING_FUNCTION).not.toMatch(/OR REPLACE/i);
    expect(CREATE_FINE_WORDING_INDEX.split(" WHERE ")[1]).toBe(FINE_WORDING_IDS_SQL.split(" WHERE ")[1].slice(0, -1));
    expect(FINE_WORDING_FUNCTION.length).toBeLessThan(64);
    expect(FINE_WORDING_INDEX.length).toBeLessThan(64);
  });

  it("is used only for broad fines questions, and only when it is in place", () => {
    const text = (ask: string, ready: boolean) => askQuery({ ask }, undefined, ready)!.text;
    expect(text("US fines", true)).toContain(FINE_WORDING_IDS_SQL);
    expect(text("US fines", true)).not.toContain(FINE_WORDING_SQL);
    expect(text("US fines", false)).toContain(FINE_WORDING_SQL);
    expect(text("US fines", false)).not.toContain(FINE_WORDING_FUNCTION);
    expect(text('"Monzo Bank Limited" fines', true)).not.toContain(FINE_WORDING_FUNCTION);
    expect(text("US actions", true)).not.toContain(FINE_WORDING_FUNCTION);
  });

  it("asks the database for it, remembers the answer, and falls back on any problem", async () => {
    const run = vi.fn().mockResolvedValue([{ n: 1 }]);
    expect(await fineWordingReady(run, 0)).toBe(true);
    expect(await fineWordingReady(run, 60_000)).toBe(true);
    expect(run).toHaveBeenCalledTimes(1);
    run.mockResolvedValue([{ n: 0 }]);
    expect(await fineWordingReady(run, 6 * 60_000)).toBe(false);
    run.mockRejectedValue(new Error("offline"));
    expect(await fineWordingReady(run, 8 * 60_000)).toBe(false);
    run.mockResolvedValue([{ n: 1 }]);
    expect(await fineWordingReady(run, 10 * 60_000)).toBe(true);
  });
});
