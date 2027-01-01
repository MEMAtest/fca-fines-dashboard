import { describe, expect, it } from "vitest";
import { fcaFinesPage } from "./fcaFinesPage.js";

const newYear = new Date("2027-01-01T04:00:00Z");

describe("the FCA's yearly fines page", () => {
  it("goes to last year's list until this year has a fine", () => {
    expect(fcaFinesPage(2027, false, newYear)).toEqual({ year: 2026, url: "https://www.fca.org.uk/news/news-stories/2026-fines" });
    expect(fcaFinesPage(2027, true, newYear).year).toBe(2027);
  });
  it("keeps every past year on its own list", () => expect(fcaFinesPage(2016, false, newYear).year).toBe(2016));
});
