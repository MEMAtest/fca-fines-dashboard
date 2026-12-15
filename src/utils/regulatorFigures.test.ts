import { describe, expect, it } from "vitest";
import type { UnifiedOverviewResponse } from "../api.js";
import type { FineRecord } from "../types.js";
import { fineLabel, rankedBreakdown, regulatorFigures } from "./regulatorFigures.js";

function row(amount: number, fields: Partial<FineRecord> = {}) {
  return { amount, ...fields } as FineRecord;
}

describe("regulator figures", () => {
  it("never assigns an arbitrary largest firm when there are actions but no fines to price", () => {
    const overview = {
      metrics: { count: 184, total: 0, median: 0, largest: 0, largestFirm: "Example", disclosedAmountCount: 184 },
      distribution: [{key: "unknown", count: 184}],
    } as UnifiedOverviewResponse;
    expect(regulatorFigures([row(0)], overview)).toMatchObject({
      count: 184, priced: 0, hasAmounts: false, largest: null, top: [],
    });
    expect(fineLabel(0, 184)).toBe("Not available");
    expect(fineLabel(0, 0)).toBe("—");
  });
  it("retains all actions but only ranks disclosed, positive amounts", () => {
    const data = regulatorFigures([
      row(0), row(100), row(300), row(500, { requires_amount_review: true }),
      row(800, { monetary_penalty_status: "unknown" }), row(900, { amount_disclosed: false }),
    ]);
    expect(data).toMatchObject({count: 6, total: 400, priced: 2, median: 200, largest: {amount: 300}});
    expect(data.top.map(r => r.amount)).toEqual([300,100]);
  });
  it("uses the full scope instead of the first page when aggregating", () => {
    const overview = {
      metrics: { count: 6000, total: 600, median: 200, largest: 400, largestFirm: "Example", disclosedAmountCount: 2 },
      distribution: [{key: "unknown", count: 5998}],
    } as UnifiedOverviewResponse;
    expect(regulatorFigures([row(0)], overview)).toMatchObject({
      count: 6000, priced: 2, hasAmounts: true, largest: { amount: 400 }, median: 200,
    });
  });
  it("ranks counts and scales bars by number of actions when no value is confirmed", () => {
    const groups = [{label:"A", count:2, amount:0, share:0}, {label:"B", count:8, amount:0, share:0}];
    expect(rankedBreakdown(groups,false).map(r=>[r.label,r.share])).toEqual([["B",100],["A",25]]);
    expect(rankedBreakdown(groups,true)).toEqual([]);
  });
});
