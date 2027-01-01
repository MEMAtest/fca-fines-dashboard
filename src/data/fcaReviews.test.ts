import { describe, expect, it } from "vitest";
import { fcaReviewFor, fcaYearReview, latestFcaMonthReview, worldReviewFor } from "./fcaReviews.js";
import { yearlyArticles } from "./blogArticles.js";

describe("articles that explain a fine", () => {
  it("sends a fine to the article on its month", () => {
    expect(fcaReviewFor("2026-12-17")?.href).toBe("/blog/fca-fines-december-2026");
    expect(fcaReviewFor("2026-01-12T00:00:00.000Z")?.href).toBe("/blog/fca-fines-january-2026");
  });

  it("falls back to the review of the year, and to nothing outside our records", () => {
    expect(fcaReviewFor("2019-06-20")?.href).toBe("/blog/fca-fines-2019-annual-review");
    for (const date of ["2012-06-20", "2027-01-20", "", null, "not a date"]) expect(fcaReviewFor(date)).toBeNull();
  });

  it("sends the regulators in the world review to it", () => {
    expect(worldReviewFor("AUSTRAC")?.href).toBe("/blog/regulatory-roundup-december-2026");
    expect(worldReviewFor("FCA")).toBeNull();
  });

  it("knows the newest month and only years with a review", () => {
    expect(latestFcaMonthReview()?.href).toBe("/blog/fca-fines-december-2026");
    for (let year = 2013; year <= 2026; year += 1) {
      expect(yearlyArticles.some((article) => `/blog/${article.slug}` === fcaYearReview(year)?.href), String(year)).toBe(true);
    }
  });
});
