import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { planFcaDuplicateNotices, sameParty } from "../lib/fcaDuplicateNotices.js";
import { breachCategoriesFor } from "../scrapeFcaFines.js";
import { looksLikeCmvmParty } from "../scrapeCmvm.js";
import { parseFtnoDetailHtml, parseFtnoListingHtml } from "../scrapeFtno.js";
import { extractAmounts } from "../../lib/articleQuality.js";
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
    expect(planFcaDuplicateNotices([row("n", "TSB Bank plc", 10_910_500, "2024-10-09")], table)).toEqual([]);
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
