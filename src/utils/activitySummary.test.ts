import { describe, expect, it } from "vitest";
import type { UnifiedActivityResponse } from "../api.js";
import { activityColumns, activityTotals, describeChange, groupTotals, inPeriod, sectorRanking, shareOf, yearsBetween } from "./activitySummary.js";

const data: UnifiedActivityResponse = {
  period: { from: "2025-11-01", to: "2026-02-10", previous: null, grain: "month" },
  buckets: [
    { key: "2025-11", group: "financial_crime", count: 2, priced: 1, amount: 500 },
    { key: "2025-11", group: "other", count: 3, priced: 0, amount: 0 },
    { key: "2026-02", group: "markets", count: 1, priced: 1, amount: 100 },
  ],
  themes: [], regulators: 2, previous: null, largestActions: [],
  sectors: [
    { label: "Banking", count: 2, amount: 100 },
    { label: "Payments", count: 1, amount: 400 },
    { label: "Sector not recorded", count: 3, amount: 100 },
  ],
};

describe("activity summary", () => {
  it("keeps quiet months in the chart and marks the month still running", () => {
    const columns = activityColumns(data, "amount");
    expect(columns.map((column) => column.label)).toEqual(["Nov 25", "Dec", "Jan 26", "Feb"]);
    expect(columns[1].values).toEqual({});
    expect(columns.map((column) => column.partial)).toEqual([false, false, false, true]);
    expect(columns[0].detail).toBe("5 actions");
  });
  it("adds up to the same total however it is split", () => {
    expect(activityTotals(data)).toEqual({ count: 6, priced: 2, amount: 600 });
    expect(groupTotals(data).reduce((sum, group) => sum + group.amount, 0)).toBe(600);
  });
  it("ranks named sectors and counts the rest apart", () => {
    const ranking = sectorRanking(data, "amount");
    expect(ranking.items.map((item) => item.label)).toEqual(["Payments", "Banking"]);
    expect(ranking).toMatchObject({ total: 600, unnamed: 100 });
  });
  it("describes change in words and never compares with nothing", () => {
    expect(describeChange(114, 100)).toEqual({ text: "14% more", direction: "up" });
    expect(describeChange(50, 100)).toEqual({ text: "50% less", direction: "down" });
    expect(describeChange(450, 100)).toEqual({ text: "4.5 times as much", direction: "up" });
    expect(describeChange(100, 100)).toEqual({ text: "About the same", direction: "flat" });
    expect(describeChange(100, 0)).toBeNull();
  });
  it("does not round a small share down to nothing", () => {
    expect(shareOf(1, 1000)).toBe("<1%");
    expect(shareOf(0, 1000)).toBe("0%");
  });
});

describe("the exported period", () => {
  const period = { from: "2025-12-28", to: "2026-12-27" };
  it("asks for every year it touches", () => {
    expect(yearsBetween(period.from, period.to)).toEqual([2025, 2026]);
    expect(yearsBetween("2024-01-01", "2024-12-31")).toEqual([2024]);
  });
  it("keeps both end days and nothing outside them", () => {
    const dates = ["2025-12-27", "2025-12-28T00:00:00.000Z", "2026-12-27T23:00:00.000Z", "2026-12-28"];
    expect(dates.filter((date) => inPeriod(date, period))).toEqual([dates[1], dates[2]]);
  });
});
