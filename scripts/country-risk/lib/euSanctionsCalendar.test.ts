import { describe, expect, it } from "vitest";
import { euInventoryExpiry, euSanctionsDay } from "./euSanctionsCalendar.js";

describe("EU Sanctions Map inventory calendar", () => {
  it.each([
    ["2026-10-30T23:00:00.000Z", "2026-10-31"], // Burundi
    ["2026-12-11T23:00:00.000Z", "2026-12-12"], // DR Congo
    ["2026-10-26T23:00:00.000Z", "2026-10-27"], // Guinea
    ["2026-10-23T22:00:00.000Z", "2026-10-24"], // Niger
    ["2026-10-09T22:00:00.000Z", "2026-10-10"], // Sudan
    ["2026-03-28T22:59:59Z", "2026-03-28"],
    ["2026-03-29T22:00:00Z", "2026-03-30"],
    ["2026-10-24T22:00:00Z", "2026-10-25"],
    ["2026-10-25T22:59:59Z", "2026-10-25"],
    ["2026-12-31T18:00:00-05:00", "2027-01-01"],
    ["2028-02-29", "2028-02-29"],
  ])("maps %s to %s without extending the source date", (input, day) => {
    expect(euSanctionsDay(input)).toBe(day);
  });

  it("watches from the Brussels day boundary, not a server-local or UTC midnight", () => {
    const day = "2026-10-10";
    expect(euInventoryExpiry(day, "2026-10-09T21:59:59Z").expirationReviewRequired).toBe(false);
    expect(euInventoryExpiry(day, "2026-10-09T22:00:00Z")).toEqual({ legalEffectiveTo: day, expirationReviewRequired: true });
    expect(euInventoryExpiry("2026-10-09T22:00:00Z", "2027-01-01")).toEqual({ legalEffectiveTo: day, expirationReviewRequired: true });
    expect(euInventoryExpiry(null, day)).toEqual({ legalEffectiveTo: null, expirationReviewRequired: false });
  });

  it.each(["", "not a date", "2026-02-29", "2026-13-01", "2026-04-31T22:00:00Z",
    "2026-07-01T22:00:00", "2026-07-01T24:00:00Z", "2026-07-01T12:00:00+25:00",
  ])("rejects malformed or ambiguous %s instead of dropping the watch", input => {
    expect(() => euInventoryExpiry(input, "2027-01-01")).toThrow(/Invalid EU/);
    expect(() => euInventoryExpiry(null, input)).toThrow(/Invalid EU/);
  });
});
