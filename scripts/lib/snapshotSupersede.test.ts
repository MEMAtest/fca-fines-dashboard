import { describe, expect, it } from "vitest";
import { keepsExisting, type Snapshot } from "../snapshot-scores.js";

const entry = (methodologyVersion: string) => [{ date: "2027-01-01", scores: {}, methodologyVersion }] as unknown as Snapshot[];

describe("replacing a same-day snapshot", () => {
  it("replaces only an entry from another method, and only with the flag", () => {
    expect(keepsExisting(entry("4.2.0"), "2027-01-01", true)).toBe(false);
    expect(keepsExisting(entry("4.2.0"), "2027-01-01", false)).toBe(true);
    expect(keepsExisting(entry("4.3.0"), "2027-01-01", true)).toBe(true);
    expect(keepsExisting(entry("4.2.0"), "2027-01-03", false)).toBe(false);
  });
});
