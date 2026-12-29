import { describe, expect, it } from "vitest";
import { getPublicBlogArticles } from "../blogArticles.js";
import { buildArticleModel } from "./model.js";
import { breakLongParagraphs, sectionsOf } from "./sections.js";
import { STOCK_HEADINGS } from "./types.js";

const words = (text: string) => text.split(/\s+/).filter(Boolean);
const articles = getPublicBlogArticles();

describe("how an article's own text is shown", () => {
  it("breaks a wall of text at sentence ends without changing a word", () => {
    const wall = Array.from({ length: 12 }, (_, index) => `FINRA fined MCAP LLC. Its programme, run with Acme Inc. Brokers since January 2021, was not tested in year ${index}.`).join(" ");
    const broken = breakLongParagraphs(wall);
    expect(broken.split("\n\n").length).toBeGreaterThan(2);
    expect(words(broken)).toEqual(words(wall));
    expect(broken).not.toMatch(/Inc\.\n/);
  });

  it("leaves lists, tables and short paragraphs alone", () => {
    const text = `Short one.\n\n- ${"word ".repeat(150)}\n\n| a | b |\n| - | - |\n| ${"word ".repeat(150)} | c |`;
    expect(breakLongParagraphs(text)).toBe(text);
  });

  it("keeps every word of every live article", () => {
    for (const { slug, content, title, structuredArticle } of articles) {
      if (structuredArticle) continue;
      for (const section of sectionsOf(content, title)) expect(words(breakLongParagraphs(section.text)), slug).toEqual(words(section.text));
    }
  });

  it("shows what each stock section found, never its stock heading, on engine articles", () => {
    const engine = articles.filter((article) => article.content.includes(`## ${STOCK_HEADINGS.actions}`));
    expect(engine.length).toBeGreaterThanOrEqual(10);
    for (const article of engine) {
      const model = buildArticleModel(article);
      const headings = [...model.evidence, ...model.why, ...model.consider].map((section) => section.heading);
      for (const stock of Object.values(STOCK_HEADINGS)) expect(headings, article.slug).not.toContain(stock);
      expect(new Set(headings).size, article.slug).toBe(headings.length);
    }
  });

  it("gives engine articles a search title that is not cut off", () => {
    for (const article of articles.filter((item) => item.content.includes(`## ${STOCK_HEADINGS.actions}`))) {
      expect(article.seoTitle.replace(" | RegActions", "").length, article.slug).toBeLessThanOrEqual(58);
    }
  });
});
