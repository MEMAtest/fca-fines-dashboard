import { describe, expect, it } from "vitest";
import { COVERAGE_EXTENSIONS, REGIONAL_COVERAGE, UPCOMING_COVERAGE } from "./regionalCoverage.js";
import { LIVE_REGULATOR_NAV_ITEMS, PIPELINE_REGULATOR_NAV_ITEMS } from "./regulatorCoverage.js";

describe("regional coverage", () => {
  it("accounts for every live regulator exactly once", () => {
    expect(REGIONAL_COVERAGE.reduce((sum, item) => sum + item.live, 0)).toBe(LIVE_REGULATOR_NAV_ITEMS.length);
  });

  it("lists every planned regulator, and none that is already live", () => {
    const names = UPCOMING_COVERAGE.map((item) => item.regulator);
    for (const item of PIPELINE_REGULATOR_NAV_ITEMS) expect(names).toContain(item.fullName);
    for (const item of LIVE_REGULATOR_NAV_ITEMS) {
      expect(UPCOMING_COVERAGE).not.toContainEqual({ regulator: item.fullName, country: item.country });
    }
  });

  it("only names live regulators as having further records planned", () => {
    const live = LIVE_REGULATOR_NAV_ITEMS.map((item) => item.code);
    for (const item of COVERAGE_EXTENSIONS) expect(live).toContain(item.regulator);
  });
});
