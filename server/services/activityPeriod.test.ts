import { describe, expect, it } from "vitest";
import { activityPeriod } from "./activityPeriod.js";

const today = new Date("2026-12-27T22:00:00Z");

describe("activityPeriod", () => {
  it("covers the last 12 calendar months to today and the same stretch a year earlier", () => {
    expect(activityPeriod([], today)).toEqual({
      from: "2026-01-01", to: "2026-12-27", previous: { from: "2025-01-01", to: "2025-12-27" }, grain: "month",
    });
    expect(activityPeriod([], new Date("2026-03-10T00:00:00Z")).from).toBe("2025-04-01");
  });
  it("compares a finished year with the whole year before, and this year only up to today", () => {
    expect(activityPeriod([2024], today)).toMatchObject({ from: "2024-01-01", to: "2024-12-31", previous: { from: "2023-01-01", to: "2023-12-31" } });
    expect(activityPeriod([2026], today).previous).toEqual({ from: "2025-01-01", to: "2025-12-27" });
  });
  it("handles 29 February", () => {
    expect(activityPeriod([], new Date("2028-02-29T00:00:00Z")).previous?.to).toBe("2027-02-28");
  });
  it("shows years, with no comparison, when several are chosen", () => {
    expect(activityPeriod([2024, 2022], today)).toEqual({ from: "2022-01-01", to: "2024-12-31", previous: null, grain: "year" });
  });
});
