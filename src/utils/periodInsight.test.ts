import { describe, expect, it } from "vitest";
import type { UnifiedOverviewResponse } from "../api.js";
import { explorerPath, monthName, monthsOfYear, subjectThemes, withAmountCount } from "./periodInsight.js";

const monthly = [{ year: 2026, month: 2, count: 3, amount: 50 }] as unknown as UnifiedOverviewResponse["monthly"];

describe("monthsOfYear", () => {
  it("stops at the current month and shows quiet months as zero", () => {
    const points = monthsOfYear(monthly, 2026, new Date("2026-03-15T00:00:00Z"));
    expect(points).toEqual([{ month: 1, count: 0, amount: 0 }, { month: 2, count: 3, amount: 50 }, { month: 3, count: 0, amount: 0 }]);
  });
  it("gives a past year all twelve months", () => {
    expect(monthsOfYear(monthly, 2025, new Date("2026-03-15T00:00:00Z"))).toHaveLength(12);
  });
});

describe("subjectThemes", () => {
  it("keeps subjects, drops kinds of notice, and puts the most common first", () => {
    const themes = [
      { label: "MONETARY_SANCTION", count: 90, amount: 1 },
      { label: "Other", count: 80, amount: 1 },
      { label: "AML", count: 2, amount: 1 },
      { label: "MARKET_ABUSE", count: 5, amount: 1 },
    ] as unknown as UnifiedOverviewResponse["themes"];
    expect(subjectThemes(themes).map((theme) => theme.label)).toEqual(["MARKET_ABUSE", "AML"]);
  });
});

describe("withAmountCount", () => {
  it("leaves out actions with no published amount", () => {
    const overview = { metrics: { count: 10 }, distribution: [{ key: "unknown", count: 7 }] } as unknown as UnifiedOverviewResponse;
    expect(withAmountCount(overview)).toBe(3);
  });
});

describe("explorerPath", () => {
  it("carries the regulator, year and month into the Explorer", () => {
    expect(explorerPath({ regulator: "FCA", year: 2026, month: 3 })).toBe("/search?regulator=FCA&year=2026&month=3&sort=date_issued&order=desc");
    expect(explorerPath({ year: 2026, finesOnly: true })).toContain("minAmount=1&sort=amount_gbp");
  });
  it("names months in full", () => expect(monthName(3)).toBe("March"));
});
