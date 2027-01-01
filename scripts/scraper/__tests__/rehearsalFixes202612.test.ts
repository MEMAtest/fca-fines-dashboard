import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { planFcaDuplicateNotices, sameParty } from "../lib/fcaDuplicateNotices.js";
import { breachCategoriesFor } from "../lib/fcaBreachKeywords.js";
import { looksLikeCmvmParty } from "../scrapeCmvm.js";
import { parseFtnoDetailHtml, parseFtnoListingHtml } from "../scrapeFtno.js";
import { extractAmounts } from "../../lib/articleQuality.js";
import { deriveAssessmentDecision, hashSourceContent } from "../../check-regulatory-source-evidence.js";
import { BLOG_ARTICLE_INDEX as blogArticleIndex } from "../../../src/data/blogArticleIndex.js";
import { topicClusters } from "../../../src/data/topicClusters.js";
import { yearlyArticleData } from "../../../src/data/yearlyArticleData.js";
import { fcaChartData } from "../../../src/data/fcaChartData.js";
import { dropRepeatedSentences } from "../../lib/editorialSections.js";

const row = (id: string, firm: string, amount: number, date: string) => ({ id, firm, amount, date });

describe("FCA fines published in two places", () => {
  const table = [
    row("t1", "Starling Bank Limited", 28_959_426, "2024-09-27"),
    row("t2", "TSB Bank plc", 10_910_500, "2024-10-09"),
    row("t3", "Neil Dwane", 100_281, "2025-10-13"),
    row("t4", "Jorge Lopez Gonzalez", 100_000, "2025-10-05"),
    row("t5", "HSBC Bank Plc", 216_363_000, "2014-11-11"),
  ];

  it("matches a rounded press release to the exact table row", () => {
    expect(planFcaDuplicateNotices([
      row("n1", "Starling Bank", 29_000_000, "2024-10-02"),
      row("n2", "TSB", 10_900_000, "2024-10-10"),
      row("n3", "Neil Sedgwick Dwane", 100_281, "2025-10-23"),
    ], table).map(({ id, keep }) => [id, keep])).toEqual([["n1", "t1"], ["n2", "t2"], ["n3", "t3"]]);
  });

  it("keeps different firms, different amounts and separate later cases", () => {
    expect(planFcaDuplicateNotices([
      row("n1", "The Royal Bank of Scotland Plc", 217_000_000, "2014-11-11"),
      row("n2", "Starling Bank", 12_000_000, "2024-10-02"),
      row("n3", "Starling Bank", 29_000_000, "2026-10-02"),
      row("n4", "Starling Bank", 0, "2024-10-02"),
    ], table)).toEqual([]);
  });

  it("leaves copies the view already merges, so their page address does not change", () => {
    const page = (id: string) => ({ ...row(id, "TSB Bank plc", 10_910_500, "2024-10-09"), url: "https://www.fca.org.uk/tsb" });
    expect(planFcaDuplicateNotices([page("n")], [page("t")])).toEqual([]);
  });

  it("leaves an unclear match alone", () => {
    const twice = [row("a", "Smith Limited", 100, "2024-01-01"), row("b", "Smith plc", 100, "2024-01-05")];
    expect(planFcaDuplicateNotices([row("n", "Smith", 100, "2024-01-02")], twice)).toEqual([]);
  });

  it("never treats legal words alone as a shared name", () => {
    expect(sameParty("The Company Limited", "Barclays Bank plc")).toBe(false);
  });
});

describe("FCA themes", () => {
  it("tags financial crime cases that only cite the rule or the notice", () => {
    expect(breachCategoriesFor("breaches of Principle 3, and associated breaches of SYSC rules 6.1.1R and 6.3.1R pursuant to section 206", null)).toContain("AML");
    expect(breachCategoriesFor("breaches of PRIN 3 and s.55L", "https://www.fca.org.uk/publication/final-notices/monzo-bank-limited.pdf")).toContain("AML");
    expect(breachCategoriesFor("breached Principle 3 and SYSC 6.1.1R", null)).not.toContain("AML");
  });

  it("saves themes as a real list, not as text", () => {
    const source = readFileSync("scripts/scraper/scrapeFcaFines.ts", "utf8");
    expect(source).toContain("sql.json(record.breachCategories)");
    expect(source).not.toContain("JSON.stringify(record.breachCategories)");
  });
});

describe("source page changes", () => {
  const page = (nonce: string, words: string) =>
    hashSourceContent(Buffer.from(`<html><head><script type="${nonce}">x</script></head><body><main><p>${words}</p><script>${nonce}</script></main></body></html>`), "text/html; charset=UTF-8")!;
  const candidate = (hash: string) => ({ last_successful_content_hash: hash, last_verified_at: null, consecutive_failures: 0, first_failure_at: null, review_status: "clear" as const });
  const result = (contentHash: string) => ({ status: "verified_detail" as const, resolvedUrl: "https://www.fca.org.uk/x", httpStatus: 200, officialDomainMatch: true, contentHash, errorMessage: null });

  it("ignores page code that changes on every load, and still notices new words", () => {
    expect(page("aaa", "Fined £1m")).toBe(page("bbb", "Fined £1m"));
    expect(deriveAssessmentDecision(candidate(page("a", "Fined £1m")), result(page("b", "Fined £1m"))).reviewStatus).toBe("clear");
    expect(deriveAssessmentDecision(candidate(page("a", "Fined £1m")), result(page("b", "Fined £2m"))).reviewStatus).toBe("needs_review");
  });

  it("keeps the original fingerprint for large PDFs", () => {
    const pdf = Buffer.alloc(200 * 1024, 7);
    expect(hashSourceContent(pdf, "application/pdf")).toBe(createHash("sha256").update(pdf.subarray(0, 64 * 1024)).digest("hex"));
  });

  it("does not compare a new fingerprint with an old raw one", () => {
    expect(deriveAssessmentDecision(candidate("a".repeat(64)), result(page("b", "Fined £1m"))).reviewStatus).toBe("clear");
  });
});

it("reads Norway's decision lists from the page data", () => {
  const html = `<script>x({"links":[{"linkText":"Tilsyn","href":"/tilsyn/"},{"linkText":"13.08.2026: Vedtak om overtredelsesgebyr - Atlas \\u0026 Co","href":"/nyhetsarkiv/2026/atlas/","target":null},{"linkText":"09.11.26: Vedtak om overtredelsesgebyr - Carried Away AS","href":"/nyhetsarkiv/2026/carried/"}]})</script>`;
  expect(parseFtnoListingHtml(html, "https://www.finanstilsynet.no/", "flagging")).toEqual([
    { title: "Vedtak om overtredelsesgebyr - Atlas & Co", detailUrl: "https://www.finanstilsynet.no/nyhetsarkiv/2026/atlas/", dateIssued: "2026-08-13", topic: "flagging" },
    { title: "Vedtak om overtredelsesgebyr - Carried Away AS", detailUrl: "https://www.finanstilsynet.no/nyhetsarkiv/2026/carried/", dateIssued: "2026-11-09", topic: "flagging" },
  ]);
});

it("reads a Norwegian decision from the page data", () => {
  const html = `<script>x({"content":{"heading":"Flaggeplikt: Vedtak - Atlas","blocks":[{"data":"<p>Finanstilsynet har ilagt Atlas et overtredelsesgebyr p&aring; 125 000 kroner.</p>"}]},"attachments":[{"linkText":"Vedtak (pdf)","href":"/contentassets/a/atlas.pdf"}]})</script>`;
  expect(parseFtnoDetailHtml(html)).toEqual({
    title: "Flaggeplikt: Vedtak - Atlas",
    pdfUrl: "https://www.finanstilsynet.no/contentassets/a/atlas.pdf",
    body: "Finanstilsynet har ilagt Atlas et overtredelsesgebyr på 125 000 kroner.",
  });
});

it("does not take Portuguese fund tables and company announcements for sanctioned firms", () => {
  expect(looksLikeCmvmParty("Perda de Qualidade de Sociedade Aberta - Orey Antunes, S.A.")).toBe(false);
  expect(looksLikeCmvmParty("Banco Exemplo, S.A.")).toBe(true);
});

describe("article checks", () => {
  it("counts Malaysian and other tracked currencies", () => {
    expect(extractAmounts("fined RM500,000, then MYR 1,200,000 and TRY 50,000")).toEqual(expect.arrayContaining([
      { amount: 500_000, currency: "MYR" }, { amount: 1_200_000, currency: "MYR" }, { amount: 50_000, currency: "TRY" },
    ]));
  });

  it("drops a repeated stock sentence but keeps headings, tables and short lines", () => {
    const stock = "The monetary amount for this action is not verified in the record.";
    const text = `## One\n\nFirst point. ${stock}\n\n| a | b |\n| a | b |\n\n## Two\n\n- ${stock}\n\nSecond point. ${stock}`;
    const result = dropRepeatedSentences(text);
    expect(result.split(stock)).toHaveLength(2);
    expect(result).toContain("| a | b |\n| a | b |");
    expect(result).toContain("## Two\n\nSecond point.");
  });
});

describe("review findings", () => {
  const row = (over: Partial<Parameters<typeof planFcaDuplicateNotices>[0][number]>) => ({ id: "n", firm: "Acme Ltd", amount: 100, date: "2024-01-01", url: "https://www.fca.org.uk/a", ...over });

  it("drops a copy with identical details when it sits on a different page", () => {
    expect(planFcaDuplicateNotices([row({ url: "https://www.fca.org.uk/b" })], [row({ id: "t" })])).toHaveLength(1);
    expect(planFcaDuplicateNotices([row({ url: "http://fca.org.uk/a/" })], [row({ id: "t" })])).toHaveLength(0);
  });

  it("keeps Bank of Scotland apart from The Royal Bank of Scotland", () => {
    expect(sameParty("Bank of Scotland plc", "The Royal Bank of Scotland plc")).toBe(false);
    expect(sameParty("TSB", "TSB Bank plc")).toBe(true);
    expect(sameParty("Neil Dwane", "Neil Sedgwick Dwane")).toBe(true);
  });

  it("only links topic pages and the analysis page to published articles", () => {
    const published = new Set([...blogArticleIndex, ...yearlyArticleData].map((article) => article.slug));
    const linked = topicClusters.flatMap((cluster) => [
      ...cluster.primaryArticles.map((article) => article.slug),
      ...[...cluster.supportingLinks, ...cluster.nextActions].flatMap((link) => link.href.match(/^\/blog\/([a-z0-9-]+)/)?.[1] ?? []),
    ]);
    linked.push(...[...readFileSync("src/pages/blogListing.ts", "utf8").matchAll(/"\/blog\/([a-z0-9-]+)"/g)].map((match) => match[1]));
    expect(linked.length).toBeGreaterThan(20);
    expect(linked.filter((slug) => !published.has(slug))).toEqual([]);
  });
});

describe("article charts", () => {
  const near = (left: number, right: number) => Math.abs(left - right) / right < 0.006;

  it("agree with the yearly reviews beside them", () => {
    for (const article of yearlyArticleData) {
      const facts = fcaChartData.yearly[String(article.year) as keyof typeof fcaChartData.yearly];
      const text = `${article.excerpt} ${article.executiveSummary}`;
      const amounts = [...text.matchAll(/£([\d.]+)\s?(bn|billion|m|million)/g)].map((match) => Number(match[1]) * (match[2].startsWith("b") ? 1e9 : 1e6));
      if (article.year !== 2016) expect(amounts.some((amount) => near(amount, facts.totalAmount)), `${article.year} total`).toBe(true);
      const count = text.match(/across (?:just )?(\d+) fines/)?.[1] ?? text.match(/(\d+) fines totalling/)?.[1];
      if (count) expect(Number(count), `${article.year} count`).toBe(facts.totalFines);
    }
  });

  it("rank the cases the old hand-typed charts missed", () => {
    expect(fcaChartData.largest).toHaveLength(20);
    expect(fcaChartData.largest.some((row) => row.firm.startsWith("National Westminster"))).toBe(true);
    expect(fcaChartData.peopleLargest[0]).toMatchObject({ firm: "Stewart Owen Ford", amount: 76_000_000 });
  });

  it("add up month by month", () => {
    for (const facts of Object.values(fcaChartData.yearly)) {
      expect(facts.monthlyData.reduce((sum, row) => sum + row.count, 0)).toBe(facts.totalFines);
      expect(facts.breachData.reduce((sum, row) => sum + row.count, 0)).toBe(facts.totalFines);
    }
  });
});
