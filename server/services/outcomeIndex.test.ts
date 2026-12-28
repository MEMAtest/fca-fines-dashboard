import { beforeEach, describe, expect, it, vi } from "vitest";
import { enforcementOutcomePredicate, outcomeWordingSql } from "./enforcementOutcomeSql.js";
import { CREATE_OUTCOME_FUNCTION, CREATE_OUTCOME_INDEX, OUTCOME_CALL, OUTCOME_FUNCTION, OUTCOME_INDEX, forgetOutcomeCheck, indexedOutcomePredicate, outcomeCondition, outcomeIndexReady } from "./outcomeIndex.js";

describe("the outcome index", () => {
  beforeEach(forgetOutcomeCheck);

  it("is rebuilt whenever the rule changes", () => {
    // The rule changed? Run `npx tsx scripts/run-outcome-index-migration.ts --apply` on the
    // live database, then update this name. Until it is built, the filter is correct but slow.
    expect(OUTCOME_INDEX).toBe("idx_canonical_wording_3e0fdebce1");
  });

  it("holds the same rule the filter reads directly, and is never replaced in place", () => {
    expect(CREATE_OUTCOME_FUNCTION).toContain(outcomeWordingSql());
    expect(CREATE_OUTCOME_FUNCTION).not.toMatch(/OR REPLACE/i);
    expect(CREATE_OUTCOME_INDEX).toContain(OUTCOME_CALL);
    expect(OUTCOME_FUNCTION.length).toBeLessThan(64);
  });

  it("is used only when it is in place, and ignores an outcome it does not know", async () => {
    for (const outcome of ["Monetary", "Non-monetary", "Pending and alerts"]) {
      forgetOutcomeCheck();
      expect(await outcomeCondition(outcome, async () => [{ n: 1 }])).toBe(indexedOutcomePredicate(outcome));
      forgetOutcomeCheck();
      expect(await outcomeCondition(outcome, async () => [{ n: 0 }])).toBe(enforcementOutcomePredicate(outcome));
    }
    const run = vi.fn();
    for (const unknown of [undefined, "", "All", "constructor"]) expect(await outcomeCondition(unknown, run)).toBeNull();
    expect(run).not.toHaveBeenCalled();
  });

  it("remembers the answer and falls back on any problem", async () => {
    const run = vi.fn().mockResolvedValue([{ n: 1 }]);
    expect(await outcomeIndexReady(run, 0)).toBe(true);
    expect(await outcomeIndexReady(run, 60_000)).toBe(true);
    expect(run).toHaveBeenCalledTimes(1);
    run.mockRejectedValue(new Error("offline"));
    expect(await outcomeIndexReady(run, 6 * 60_000)).toBe(false);
  });
});
