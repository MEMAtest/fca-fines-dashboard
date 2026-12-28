import { describe, expect, it } from "vitest";
import { getPublicBlogArticles } from "./blogArticles.js";
import { CASE_STUDY_SLUGS, caseStudyFor } from "./articleTemplates.js";
import { faqItems } from "./faqData.js";

describe("links to our own articles", () => {
  const published = new Set(getPublicBlogArticles().map((article) => article.slug));

  it("never sends an FAQ reader to an article that is held back", () => {
    expect(faqItems.map((item) => item.relatedArticle).filter((slug) => slug && !published.has(slug))).toEqual([]);
  });

  it("finds the case study for the action it is about, and no other", () => {
    const monzo = { regulator: "FCA", date_issued: "2025-07-08T00:00:00.000Z", firm_individual: "Monzo Bank Limited" };
    expect(CASE_STUDY_SLUGS).toContain(caseStudyFor(monzo));
    expect(published.has(caseStudyFor(monzo)!)).toBe(true);
    expect(caseStudyFor({ ...monzo, regulator: "CNBV" })).toBeNull();
  });
});
