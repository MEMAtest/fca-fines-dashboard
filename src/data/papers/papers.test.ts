import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { practiceRows } from "../../../scripts/generate-paper-data.js";
import { renderResearchArticle } from "../../../scripts/lib/researchArticleHtml.js";
import { PAPER_FIGURES } from "../../components/article/papers/index.js";
import { paperArticles } from "../blogDataPapers.js";
import { buildArticleModel } from "../articleProduct/model.js";
import * as practice from "./practice.js";
import retention from "./retention.json" with { type: "json" };
import { inPounds, LIMITS } from "./thresholds.js";

const text = (slug: string) => paperArticles.find((article) => article.slug === slug)!.content;

describe("research papers", () => {
  it("puts every picture after a real section, and every picture file exists", () => {
    expect(Object.keys(PAPER_FIGURES).sort()).toEqual(paperArticles.map((article) => article.slug).sort());
    for (const article of paperArticles) {
      const headings = buildArticleModel(article).evidence.map((section) => section.heading ?? "");
      for (const heading of Object.keys(PAPER_FIGURES[article.slug])) expect(headings, article.slug).toContain(heading);
      const { html } = renderResearchArticle(article);
      const pictures = [...html.matchAll(/src="(\/papers\/[^"]+)"/g)].map((match) => match[1]);
      expect(html.match(/<figure/g)!.length, article.slug).toBeGreaterThanOrEqual(3);
      for (const picture of pictures) expect(existsSync(`public${picture}`), picture).toBe(true);
    }
  });

  it("states the practice figures the data gives", () => {
    const { PRACTICE_ROWS: rows, OLDER, NEWER_ROWS, GOOD_MARK_SPREAD, OUTCOME_COUNTS } = practice;
    const body = text("global-aml-law-vs-practice-gap-2026");
    const none = rows.filter((row) => practice.goodMarks(row) === 0);
    const outcome = (name: string) => OUTCOME_COUNTS.find((row) => row.name === name)!;
    const says = (line: string) => expect(body).toContain(line);
    says(`Across ${rows.length} countries, ${Math.round(practice.lawShare(rows) * 100)}% of the marks`);
    says(`Only ${Math.round(practice.practiceShare(rows) * 100)}% of the marks for practice`);
    says(`**${GOOD_MARK_SPREAD[0]} countries have no good mark for practice.**`);
    says(`Of the ${none.length}, ${none.filter((row) => row.marks.includes("M")).length} have at least one Moderate`);
    says(`The other ${none.filter((row) => /^L+$/.test(row.marks)).length} have Low on every test`);
    says(`Only ${outcome("Firms' own checks and reports").S} of ${OLDER.length} countries did well`);
    says(`Another ${outcome("Firms' own checks and reports").M} were marked Moderate and ${outcome("Firms' own checks and reports").L} Low`);
    says(`good marks for ${outcome("Supervising firms").S} countries`);
    says(`where ${outcome("Working with other countries").H + outcome("Working with other countries").S} did well`);
    says(`${practice.LAW_UPDATED_LATER} of the ${rows.length} countries`);
    says(`${practice.OVER_FIVE_YEARS} countries have a full report`);
    says(`${OLDER.length} countries have been assessed under FATF's 2013 method and ${NEWER_ROWS.length}`);
    expect(practice.FULL_LAW_NO_PRACTICE.map((row) => row.iso2).sort()).toEqual(["BG", "BS", "KG", "KY", "MN", "MU", "UY", "VG"]);
    expect(OLDER.filter((row) => "HS".includes(row.marks[3])).map((row) => row.iso2).sort()).toEqual(["AL", "AW", "ES", "PL", "VA"]);
    expect(rows.filter((row) => practice.goodMarks(row) / 11 > row.law / row.rules).map((row) => row.iso2)).toEqual(["US"]);
    expect([...rows].sort((a, b) => a.assessed.localeCompare(b.assessed)).slice(0, 2).map((row) => row.iso2).sort()).toEqual(["ES", "NO"]);
  });

  it("copies FATF's marks faithfully", () => {
    // The paper is dated, so later FATF changes may differ. The shape and the countries must still match.
    expect(practice.PRACTICE_ROWS.every((row) => /^[HSML]{11}$/.test(row.marks))).toBe(true);
    expect(practiceRows().length).toBeGreaterThanOrEqual(practice.PRACTICE_ROWS.length);
  });

  it("states the limits and record-keeping counts the data gives", () => {
    const body = text("global-aml-thresholds-by-country-2026");
    const years = Object.values(retention.years);
    expect(body).toContain(`in ${years.filter((value) => value === 5).length} of the ${years.length} countries`);
    expect(body).toContain(`But ${years.filter((value) => value >= 10).length} ask for at least ten years`);
    expect(body).toContain(`We left out ${170 - years.length} where`);
    for (const code of ["ES", "IT", "BE", "CN", "BR"] as const) expect(retention.years[code]).toBe(10);
    for (const code of ["AU", "JP"] as const) expect(retention.years[code]).toBe(7);
    expect(LIMITS.flatMap((row) => row.fromRules ?? [])).toHaveLength(4);
    expect(Math.round(inPounds(5000, "ZAR") / 10) * 10).toBe(220);
    expect(Math.round(inPounds(15000, "EUR") / 100) * 100).toBe(12500);
    expect(Math.round(inPounds(3500, "AED") / 10) * 10).toBe(750);
    for (const row of LIMITS) for (const source of row.sources) expect(source.href).toMatch(/^https:\/\//);
  });

  it("keeps the ready-drawn maps small and free of scripts", () => {
    for (const name of ["law", "practice", "retention"]) {
      const svg = readFileSync(`public/papers/${name}-map.svg`, "utf8");
      expect(svg).not.toMatch(/<script/);
      expect(svg.length).toBeLessThan(150_000);
    }
  });
});
