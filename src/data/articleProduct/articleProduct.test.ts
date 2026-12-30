import { describe, expect, it } from "vitest";
import { ordinaryCase } from "../../../scripts/generate-article-evidence.js";
import { renderResearchArticle } from "../../../scripts/lib/researchArticleHtml.js";
import { analysisSeries } from "../analysisSeries.js";
import { fcaChartData } from "../fcaChartData.js";
import { articleEvidence } from "../articleEvidence.js";
import { CASE_STUDY_SLUGS, COUNTRY_STUDIES } from "../articleTemplates.js";
import { getPublicBlogArticles, getPublicYearlyArticles } from "../blogArticles.js";
import briefs from "./briefs.json" with { type: "json" };
import { guideCode } from "../../components/research/articleSeries.js";
import caseStudies from "./caseStudies.json" with { type: "json" };
import { articleSchema, buildArticleModel, type AnyArticle } from "./model.js";
import type { ArticleBrief } from "./types.js";

const articles: AnyArticle[] = [...getPublicBlogArticles(), ...getPublicYearlyArticles()];
const pages = articles.map((article) => ({ article, ...renderResearchArticle(article) }));
const all = briefs as Record<string, ArticleBrief>;
const wordsOf = (brief: ArticleBrief) => [brief.takeaway, ...brief.points, ...Object.values(brief.why), ...brief.consider, ...Object.values(brief.headings)];

describe("every Research article is a research product", () => {
  it.each(pages.map((page) => [page.article.slug, page] as const))("%s has the five parts in plain HTML", (slug, { html, model }) => {
    expect(html.match(/<h1/g), "one main heading").toHaveLength(1);
    const ids = ["takeaway", "evidence", "why-it-matters", "what-to-consider", "explore"].map((id) => html.indexOf(`id="${id}"`));
    expect(ids.every((at) => at > 0)).toBe(true);
    expect([...ids].sort((a, b) => a - b)).toEqual(ids);
    expect(model.brief.consider.length).toBeGreaterThanOrEqual(3);
    expect(model.explore.length).toBeGreaterThanOrEqual(3);
    expect(model.related.length).toBe(3);
    expect(html, "pictures need a description").not.toMatch(/<img(?![^>]*\balt=)/);
    expect(html.match(/<table/g)?.length ?? 0, "figures as a table").toBeGreaterThan(0);
    expect(html, "raw formatting marks").not.toMatch(/\*\*[^*<]+\*\*|>#{2,} /);
    expect(html).not.toMatch(/\bundefined\b|\bNaN\b|\[object/);
    expect(slug in all).toBe(true);
  });

  it("has a brief for every article and none left over", () => {
    expect(Object.keys(all).sort()).toEqual(articles.map((article) => article.slug).sort());
  });

  it("keeps the briefs plain and short", () => {
    for (const [slug, brief] of Object.entries(all)) {
      expect(brief.takeaway.length, slug).toBeLessThan(330);
      for (const line of wordsOf(brief)) expect(line, slug).not.toMatch(/—|\*\*|\b(?:leverage|robust|landscape|crucial|delve|holistic)\b/i);
    }
  });

  it("only uses figures found in the article, its evidence or the FCA record", () => {
    const scale = (word?: string) => /^(bn|billion)/i.test(word ?? "") ? 1e9 : /^(m|million)\b/i.test(word ?? "") ? 1e6 : /^k/i.test(word ?? "") ? 1e3 : 1;
    const numbers = (text: string) => [...text.matchAll(/(\d[\d,]*(?:\.\d+)?)(?:\s?(bn|billion|m\b|million|k\b))?/gi)]
      .map((match) => ({ text: match[0].trim(), value: Number(match[1].replace(/,/g, "")) * scale(match[2]), places: (match[1].split(".")[1] ?? "").length, unit: scale(match[2]) }));
    const record = numbers(JSON.stringify([fcaChartData, analysisSeries.fcaFines, articleEvidence.fca])).map((item) => item.value);
    const problems: string[] = [];
    for (const { article, html } of pages) {
      const brief = all[article.slug];
      const body = html.replace(/<section id="takeaway"[\s\S]*?<\/section>/, "").replace(/<dl>[\s\S]*?<\/dl>/g, "").replace(/<div class="ap-checks[\s\S]*?<\/ul>/, "").replace(/<[^>]+>/g, " ") + JSON.stringify(article).replace(/\\n/g, " ");
      const known = [...numbers(body).map((item) => item.value), ...(/fca|monzo/.test(article.slug) ? record : [])];
      for (const item of wordsOf(brief).flatMap(numbers)) {
        if (item.unit === 1 && item.value < 13) continue;
        const step = item.unit / 10 ** item.places;
        if (!known.some((value) => value === item.value || (item.unit > 1 && Math.abs(value - item.value) <= step / 2 + 1e-6))) problems.push(`${article.slug}: ${item.text}`);
      }
    }
    expect(problems).toEqual([]);
  });
});

describe("the three templates", () => {
  it("gives monthly reviews a comparison, a regulator ranking and a size spread", () => {
    const monthly = buildArticleModel(articles.find((article) => article.slug === "regulatory-roundup-september-2026")!);
    expect(monthly.template).toBe("monthly");
    expect(monthly.visual.highlight).toHaveLength(1);
    expect(monthly.charts.length).toBe(3);
  });

  it("never counts more cases in a group than the article read", () => {
    const { charts, sources } = pages.map((page) => page.article.slug === "payment-firm-fines" ? buildArticleModel(page.article) : null).find(Boolean)!;
    expect(sources).toHaveLength(15);
    for (const bar of charts[0].bars) expect(bar.value).toBeLessThanOrEqual(sources.length);
    expect(charts[0].note).toContain("more than one line");
  });

  it("plots the drivers behind each country's score, which add up to the score", () => {
    for (const { slug, countries } of COUNTRY_STUDIES) {
      const model = buildArticleModel(articles.find((article) => article.slug === slug)!);
      expect(model.countries).toHaveLength(countries.length);
      for (const country of model.countries) {
        const total = country.drivers.reduce((sum, driver) => sum + (driver.score * driver.weight) / 100, 0);
        if (!country.minimum) expect(Math.abs(total - country.score)).toBeLessThan(0.11);
      }
    }
  });

  it("gives each case study a control journey, a timeline and a chart that ends at the fine", () => {
    expect(Object.keys(caseStudies)).toEqual([...CASE_STUDY_SLUGS]);
    for (const study of Object.values(caseStudies)) {
      expect(study.journey.length).toBeGreaterThanOrEqual(4);
      expect(study.journey.some((step) => step.status === "gap")).toBe(true);
      expect(study.timeline.length).toBeGreaterThanOrEqual(5);
      expect(study.chart.items[study.chart.items.length - 1].value).toBe(study.amount);
      expect(study.noticeUrl).toMatch(/^https:\/\/www\.fca\.org\.uk\//);
    }
  });
});

describe("evidence and structured data", () => {
  it("links every case to an official address and never invents an amount", () => {
    for (const { model } of pages) for (const item of model.cases?.items ?? []) {
      if (item.notice) expect(item.notice, item.name).toMatch(/^https?:\/\//);
      expect(item.penalty, item.name).not.toMatch(/^\D*0(?:\.0+)?$/);
    }
    expect(articleEvidence.updated).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it("gives search engines one Article record with real dates", () => {
    for (const { model } of pages) {
      const schema = articleSchema(model, "https://regactions.com/og-image.png");
      expect(schema["@type"]).toBe("Article");
      expect(Date.parse(schema.dateModified)).toBeGreaterThanOrEqual(Date.parse(schema.datePublished.slice(0, 10)));
      expect(Date.parse(schema.datePublished), model.slug).toBeGreaterThanOrEqual(Date.parse("2026-01-01"));
      expect(schema.abstract).toBe(model.brief.takeaway);
    }
  });

  it("prints registers' capitals in ordinary case but keeps initials", () => {
    expect(ordinaryCase("CREDIT VIBE FINANCE LIMITED")).toBe("Credit Vibe Finance Limited");
    expect(ordinaryCase("AFG SARAFI LTD")).toBe("AFG Sarafi Ltd");
    expect(ordinaryCase("PUNTO CASA DE BOLSA, S.A. DE C.V.")).toBe("Punto Casa de Bolsa, S.A. de C.V.");
    expect(ordinaryCase("UBS AG")).toBe("UBS AG");
  });
});

describe("what an article says matches the record beside it", () => {
  const largest = Object.values(fcaChartData.yearly as Record<string, { year: number; largestFine: { amount: number } }>);

  it("never leaves the largest fine of a year out of its table", () => {
    for (const { year, largestFine } of largest) expect(articleEvidence.fca.years[String(year)][0].gbp, String(year)).toBe(Math.round(largestFine.amount));
    const names = articleEvidence.fca.largest.map((item) => item.name).join(" | ");
    for (const name of ["Bank of New York Mellon", "Lloyds Banking Group", "Lloyds Bank General Insurance"]) expect(names).toContain(name);
  });

  it("counts a regulator's actions once, for the text, the card and the chart", () => {
    for (const article of getPublicBlogArticles()) {
      const code = guideCode(article.slug);
      if (!code) continue;
      const model = buildArticleModel(article);
      const [count, first] = articleEvidence.counts[code];
      const charted = (analysisSeries.regulatorYears as Record<string, number[]>)[code].reduce((sum, value) => sum + value, 0);
      if (first >= 2019) expect(charted, code).toBe(count);
      else expect(charted, code).toBeLessThanOrEqual(count);
      expect(model.brief.takeaway, code).not.toMatch(/[{}]/);
      const card = model.metrics.find((metric) => metric.label === "Actions tracked");
      if (card) expect(card.value, code).toBe(count.toLocaleString("en-GB"));
    }
  });

  it("writes the same count in a guide's text as in the record", () => {
    for (const article of getPublicBlogArticles()) {
      const code = guideCode(article.slug);
      if (!code || !article.structuredArticle) continue;
      const count = articleEvidence.counts[code][0].toLocaleString("en-GB");
      const own = article.structuredArticle;
      for (const [text, written] of JSON.stringify(own).matchAll(/([\d,]+)\+? (?:of its actions|tracked (?:enforcement )?actions|entries across)/g)) expect(written, `${code}: ${text}`).toBe(count);
    }
  });

  it("puts the largest OFAC case we hold first", () => {
    expect(articleEvidence.regulators.OFAC[0]).toMatchObject({ name: "Adani Enterprises Limited", penalty: "$275m" });
  });

  it("links to a case page only where one exists, and lists every FCA action of the month", () => {
    const all = [...articleEvidence.fca.largest, ...Object.values(articleEvidence.months).flatMap((month) => month.fca)];
    for (const { href } of all) if (href.startsWith("/fca-fines/")) expect(href).toMatch(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/);
    expect(articleEvidence.months["2026-11"].fca).toHaveLength(analysisSeries.fcaMonths["2026"][10]);
  });

  it("gives every country study its official sources", () => {
    for (const study of COUNTRY_STUDIES) expect(study.sources.length, study.slug).toBeGreaterThanOrEqual(4);
  });
});
