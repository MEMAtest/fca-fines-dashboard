import { describe, expect, it } from "vitest";
import { planRetirement, statedFine, type AssessedRow } from "../../corrections/retireFinraAssessments.js";

const row = (over: Partial<AssessedRow>): AssessedRow => ({
  id: "1", evidence: "a", party: "A", stored: null, assessed: null, reported: null, ...over,
});

describe("switching off old FINRA amount assessments", () => {
  it("switches off a blank that hides the fine in FINRA's report", () => {
    expect(planRetirement([row({ stored: 7500, reported: 7500 })]).retire).toHaveLength(1);
  });

  it("takes the sum a summary quotes from FINRA's report", () => {
    expect(statedFine("AWC. A; B. Fines in this case total USD 25,000, as stated in the monthly disciplinary report for March 2024.")).toBe(25_000);
    expect(statedFine("A was fined USD 1,250.50, as stated in the monthly disciplinary report for March 2024.")).toBe(1250.5);
    expect(statedFine("A was fined USD 5,000.")).toBeNull();
  });

  it("switches off an old sum on a case whose summary now says it was set aside", () => {
    expect(planRetirement([row({ assessed: 5_000_000, settled: true })]).retire).toHaveLength(1);
    expect(planRetirement([row({ assessed: 5_000_000 })]).retire).toHaveLength(0);
  });

  it("keeps one that hides a repayment stored as a fine", () => {
    const plan = planRetirement([row({ stored: 11_000_000 })]);
    expect(plan.retire).toHaveLength(0);
    expect(plan.keep).toHaveLength(1);
  });

  it("keeps a shared notice while any party's sum is unproven", () => {
    const plan = planRetirement([
      row({ id: "1", stored: 5000, assessed: 5000, reported: 5000 }),
      row({ id: "2", party: "B", stored: 168_680, assessed: 5000 }),
    ]);
    expect(plan.retire).toHaveLength(0);
  });

  it("switches off a shared notice once the other party is known not to be fined", () => {
    const plan = planRetirement([
      row({ id: "1", stored: 5000, assessed: 5000, reported: 5000 }),
      row({ id: "2", party: "B", stored: 168_680, assessed: 5000, notFined: true }),
    ]);
    expect(plan.retire).toHaveLength(1);
  });

  it("leaves alone an assessment that changes nothing, or is the only thing showing a fine", () => {
    expect(planRetirement([row({ stored: 5000, assessed: 5000, reported: 5000 })])).toEqual({ retire: [], keep: [] });
    expect(planRetirement([row({}), row({ id: "2" })])).toEqual({ retire: [], keep: [] });
    const plan = planRetirement([row({ stored: 100, assessed: 900, reported: 100 }), row({ id: "2", assessed: 900 })]);
    expect(plan.retire).toHaveLength(0);
  });
});
