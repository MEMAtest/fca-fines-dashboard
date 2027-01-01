import { describe, expect, it } from "vitest";
import { rankLabel } from "./shared.js";

describe("rankLabel", () => {
  it("names the first and last places", () => {
    expect(rankLabel(1, 205)).toBe("Highest risk of 205 ranked");
    expect(rankLabel(205, 205)).toBe("Lowest risk of 205 ranked");
  });
  it("counts from the nearer end with an even total", () => {
    expect(rankLabel(5, 10)).toBe("5th highest risk of 10 ranked");
    expect(rankLabel(6, 10)).toBe("5th lowest risk of 10 ranked");
  });
  it("counts from the nearer end with an odd total", () => {
    expect(rankLabel(102, 205)).toBe("102nd highest risk of 205 ranked");
    expect(rankLabel(103, 205)).toBe("103rd lowest risk of 205 ranked");
    expect(rankLabel(203, 205)).toBe("3rd lowest risk of 205 ranked");
  });
  it("says when a country is not ranked", () => {
    expect(rankLabel(null, 205)).toBe("Not ranked");
  });
});
