import { describe, expect, it } from "vitest";
import { THEME_GROUPS, themeGroupOf } from "./themeGroups.js";

describe("theme groups", () => {
  it("puts each category in one group only", () => {
    const all = THEME_GROUPS.flatMap((group) => group.categories);
    expect(new Set(all).size).toBe(all.length);
  });
  it("counts a case once, in the first group that matches", () => {
    expect(themeGroupOf(["SYSTEMS_AND_CONTROLS", "AML"])).toBe("financial_crime");
    expect(themeGroupOf(["Market abuse"])).toBe("markets");
  });
  it("says so when only the type of action is recorded", () => {
    expect(themeGroupOf(["SUPERVISORY_SANCTION", "MONETARY_PENALTY"])).toBe("other");
    expect(themeGroupOf(null)).toBe("other");
  });
});
