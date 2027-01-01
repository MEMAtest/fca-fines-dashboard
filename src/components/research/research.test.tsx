import { PAPER_FIGURES } from "../article/papers/index.js";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vitest";
import { buildAnalysisSeries } from "../../../scripts/generate-analysis-series.js";
import { analysisSeries } from "../../data/analysisSeries.js";
import { fcaChartData } from "../../data/fcaChartData.js";
import { Blog } from "../../pages/Blog.js";
import { articleType, blogArticles, byNewestArticle, detectRegulators, filterArticles, typeOptions, yearlyArticlesMeta, TOPICS } from "../../pages/blogListing.js";
import { ArticleVisual } from "./ArticleVisual.js";
import { describeVisual, visualFor } from "./articleSeries.js";
import { movers } from "./MovingNow.js";

const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);

describe("labels under yearly columns", () => {
  it("keeps the year apart from its century, which phones have no room for", () => {
    const { container } = render(<ArticleVisual article={{ slug: "consumer-protection-conduct-risk", category: "", dateISO: "2026-01-01" }} size="feature" />);
    const labels = [...container.querySelectorAll(".an-columns--years small")];
    expect(labels.length).toBeGreaterThan(3);
    for (const label of labels) {
      expect(label.textContent).toMatch(/^20\d{2}$/);
      expect(label.querySelector("span")?.textContent).toBe("20");
    }
  });
});

describe("record series", () => {
  it("agrees with the fine charts inside the articles", () => {
    const yearly = Object.values(fcaChartData.yearly);
    expect(analysisSeries.fcaFines.years).toEqual(yearly.map((row) => row.year));
    expect(analysisSeries.fcaFines.counts).toEqual(yearly.map((row) => row.totalFines));
    expect(analysisSeries.fcaFines.amounts).toEqual(yearly.map((row) => row.totalAmount));
    analysisSeries.fcaFines.monthCounts.forEach((months, index) => expect(sum(months)).toBe(analysisSeries.fcaFines.counts[index]));
  });

  it("keeps movement totals equal to the months behind them", () => {
    for (const item of analysisSeries.movement.subjects) {
      expect(item.prior).toBe(sum(item.months.slice(0, 6)));
      expect(item.recent).toBe(sum(item.months.slice(6)));
    }
  });

  it("compares the last six full months with the six before", () => {
    const series = buildAnalysisSeries({
      today: "2026-12-27",
      regulators: [{ key: "FCA", month: "2026-11", count: 3 }],
      subjects: [
        { key: "AML", month: "2025-12", count: 4 }, { key: "AML", month: "2026-05", count: 1 },
        { key: "AML", month: "2026-06", count: 2 }, { key: "AML", month: "2026-12", count: 9 },
      ],
      fines: [{ firm: "A Ltd", amount: 5, date: "2025-03-01", theme: null, themes: [], sector: null }, ...Array.from({ length: 14 }, (_, index) => ({ firm: "B Ltd", amount: 1, date: `${2013 + index}-01-01`, theme: null, themes: [], sector: null }))],
    });
    expect(series.movement.recent).toEqual(["2026-06", "2026-11"]);
    expect(series.movement.subjects.find((item) => item.code === "AML")).toMatchObject({ prior: 5, recent: 2 });
    expect(series.fcaMonths[2026][10]).toBe(3);
  });

  it("keeps last year's charts when a new year starts", () => {
    const fines = Array.from({ length: 14 }, (_, index) => ({ firm: "B Ltd", amount: 1, date: `${2013 + index}-01-01`, theme: null, themes: [], sector: null }));
    const on = (today: string) => buildAnalysisSeries({ today, fines, subjects: [{ key: "AML", month: "2026-11", count: 2 }], regulators: [{ key: "FCA", month: "2026-11", count: 3 }] });
    for (const day of ["2027-01-01", "2027-03-31"]) expect(on(day)).toMatchObject({ thisYear: 2026, years: [2019, 2020, 2021, 2022, 2023, 2024, 2025, 2026] });
    expect(on("2027-04-01").thisYear).toBe(2027);
    for (const day of ["2027-01-01", "2028-06-01"]) {
      const series = on(day);
      expect(series.topByMonth["2026"][10]).toEqual([["FCA", 3]]);
      expect([series.fcaMonths["2026"][10], series.allMonths["2026"][10], series.amlMonths["2026"][10]]).toEqual([3, 3, 2]);
    }
  });

  it("only calls a subject a mover when it has enough cases", () => {
    const item = (code: string, recent: number, prior: number) => ({ code, recent, prior, months: [] });
    expect(movers([item("A", 9, 1), item("B", 99, 58), item("C", 78, 113), item("D", 30, 30)]).map((row) => row.code)).toEqual(["B", "C"]);
  });
});

describe("article pictures", () => {
  it("gives every article a real series with words for it", () => {
    // Country analyses, case studies and research papers bring their own charts.
    for (const article of [...blogArticles.filter((item) => !["case", "country"].includes(articleType(item)) && !PAPER_FIGURES[item.slug]), ...yearlyArticlesMeta.map((item) => ({ ...item, category: "Yearly review" }))]) {
      const visual = visualFor(article);
      expect(visual.form, article.slug).not.toBe("tile");
      expect(describeVisual(visual), article.slug).toContain(visual.title);
      for (const series of visual.series) expect(series.values, article.slug).toHaveLength(visual.labels.length);
    }
  });

  it("picks out the month a monthly note covers", () => {
    const visual = visualFor({ slug: "fca-fines-november-2026", category: "FCA Fines 2026", dateISO: "2026-12-23" });
    expect(visual.labels[visual.highlight[0]]).toBe("Nov");
    expect(visual.series[0].values[10]).toBe(analysisSeries.fcaMonths[2026][10]);
  });

  it("shows no chart when there is no series", () => {
    expect(visualFor({ slug: "something-else", category: "Other", dateISO: "2026-01-01" }).form).toBe("tile");
  });
});

describe("research listing", () => {
  const none = { q: "", month: "all", year: "all", category: "all", regulator: "all", type: "all", topic: "all", sort: "latest" as const, saved: null };

  it("does not read the sector as the SEC", () => {
    const article = blogArticles.find((item) => item.slug === "fca-fines-insurance-sector")!;
    expect(detectRegulators({ ...article, title: "Insurance sector", excerpt: "", keywords: [] })).not.toContain("SEC");
  });

  it("filters by type, topic and saved, and keeps old type links working", () => {
    for (const option of typeOptions(blogArticles)) expect(filterArticles(blogArticles, { ...none, type: option.value }).list).toHaveLength(option.count);
    expect(filterArticles(blogArticles, { ...none, type: "Guides" }).list.length).toBeGreaterThan(20);
    expect(filterArticles(blogArticles, { ...none, saved: ["fca-fines-november-2026"] }).list).toHaveLength(1);
  });

  it("leads with the newest article and keeps it for later on this device", () => {
    render(<MemoryRouter><Blog /></MemoryRouter>);
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Research");
    const lead = screen.getByRole("article", { name: blogArticles.slice().sort(byNewestArticle)[0].title });
    expect(screen.queryByRole("button", { name: /^Saved \(/ })).not.toBeInTheDocument();
    fireEvent.click(within(lead).getByRole("button", { name: "Save for later" }));
    fireEvent.click(screen.getByRole("button", { name: "Saved (1)" }));
    expect(screen.getByRole("heading", { name: "Matching research" })).toBeInTheDocument();
  });

  it("filters by the topic row and can reach every article", () => {
    render(<MemoryRouter><Blog /></MemoryRouter>);
    fireEvent.click(screen.getByRole("button", { name: "Country risk" }));
    expect(screen.getByRole("link", { name: "Countries" })).toHaveAttribute("href", "/countries");
    const inTopics = TOPICS.map((topic) => filterArticles(blogArticles, { ...none, topic: topic.key }).list.length);
    expect(inTopics.every((count) => count > 0)).toBe(true);
    expect(sum(inTopics)).toBe(blogArticles.length);
  });
});
