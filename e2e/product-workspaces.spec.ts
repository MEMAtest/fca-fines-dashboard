import { expect, test, type Page, type Route } from "@playwright/test";
import { buildBoardPack } from "../src/utils/boardIntelligence.js";

const FCA_RESULTS = [
  {
    id: "fca-2025",
    regulator: "FCA",
    regulator_full_name: "Financial Conduct Authority",
    country_code: "GB",
    country_name: "United Kingdom",
    firm_individual: "Alpha Bank plc",
    firm_category: "Banking",
    amount_original: 12000000,
    currency: "GBP",
    amount_gbp: 12000000,
    amount_eur: 14000000,
    date_issued: "2025-06-10",
    year_issued: 2025,
    month_issued: 6,
    breach_type: "AML controls",
    breach_categories: ["AML", "Governance"],
    summary: "The firm failed to maintain effective anti-money laundering controls.",
    notice_url: "https://www.fca.org.uk/news/news-stories/alpha-bank",
    source_url: "https://www.fca.org.uk/news/news-stories/alpha-bank",
    detail_url: "https://www.fca.org.uk/news/news-stories/alpha-bank",
    official_publication_url: "https://www.fca.org.uk/news/news-stories/alpha-bank",
    source_link_status: "verified_detail",
    source_link_label: "View FCA notice",
    created_at: "2025-06-11T00:00:00.000Z",
  },
  {
    id: "fca-2024",
    regulator: "FCA",
    regulator_full_name: "Financial Conduct Authority",
    country_code: "GB",
    country_name: "United Kingdom",
    firm_individual: "Beta Markets Ltd",
    firm_category: "Investment firms",
    amount_original: 4000000,
    currency: "GBP",
    amount_gbp: 4000000,
    amount_eur: 4700000,
    date_issued: "2024-04-18",
    year_issued: 2024,
    month_issued: 4,
    breach_type: "Market abuse controls",
    breach_categories: ["Market abuse"],
    summary: "The firm failed to maintain effective market abuse surveillance.",
    notice_url: "https://www.fca.org.uk/news/news-stories/beta-markets",
    source_url: "https://www.fca.org.uk/news/news-stories/beta-markets",
    detail_url: "https://www.fca.org.uk/news/news-stories/beta-markets",
    official_publication_url: "https://www.fca.org.uk/news/news-stories/beta-markets",
    source_link_status: "verified_detail",
    source_link_label: "View FCA notice",
    created_at: "2024-04-19T00:00:00.000Z",
  },
];

const SEC_RESULTS = [{
  ...FCA_RESULTS[0],
  id: "sec-2025",
  regulator: "SEC",
  regulator_full_name: "Securities and Exchange Commission",
  country_code: "US",
  country_name: "United States",
  firm_individual: "Gamma Securities Inc",
  amount_original: 2500000,
  amount_gbp: 1900000,
  amount_eur: 2200000,
  notice_url: "https://www.sec.gov/newsroom/press-releases/gamma-securities",
  source_url: "https://www.sec.gov/newsroom/press-releases/gamma-securities",
  detail_url: "https://www.sec.gov/newsroom/press-releases/gamma-securities",
  official_publication_url: "https://www.sec.gov/newsroom/press-releases/gamma-securities",
  source_link_label: "View SEC release",
}];

const JFSC_RESULTS = [
  ["jfsc-2025", "Garfield Bennett Trust Company Limited", 86803.19, "2025-07-31", 2025, 7, "garfield-bennett-trust-company-limited"],
  ["jfsc-2024", "Belasko Jersey Limited", 19211.73, "2024-09-20", 2024, 9, "belasko-jersey-limited"],
  ["jfsc-2022-a", "Lloyds Bank Corporate Markets Plc, Jersey Branch", 498000, "2022-08-04", 2022, 8, "lloyds-bank-corporate-markets-plc-jersey-branch-lbcm-jersey-branch"],
  ["jfsc-2022-b", "IQ EQ (Jersey) Limited (formerly, First Names (Jersey) Limited)", 803661.17, "2022-06-17", 2022, 6, "iq-eq-jersey-limited-formerly-first-names-jersey-limited"],
  ["jfsc-2020", "Equity Trust (Jersey) Limited", 115575, "2020-05-14", 2020, 5, "equity-trust-jersey-limited-equity"],
  ["jfsc-2019", "Sanne Fiduciary Services Limited", 381010, "2019-07-17", 2019, 7, "jfsc-enforces-first-financial-penalty-on-local-firm"],
].map(([id, firm, amount, date, year, month, slug]) => ({
  id: String(id),
  regulator: "JFSC",
  regulator_full_name: "Jersey Financial Services Commission",
  country_code: "JE",
  country_name: "Jersey",
  firm_individual: String(firm),
  firm_category: "Trust and corporate services",
  amount_original: Number(amount),
  currency: "GBP",
  amount_gbp: Number(amount),
  amount_eur: Number(amount) * 1.17,
  date_issued: String(date),
  year_issued: Number(year),
  month_issued: Number(month),
  breach_type: "Civil financial penalty",
  breach_categories: ["Governance and controls"],
  summary: "A verified civil financial penalty published by the Jersey Financial Services Commission.",
  notice_url: `https://www.jerseyfsc.org/news-and-events/${slug}/`,
  source_url: `https://www.jerseyfsc.org/news-and-events/${slug}/`,
  detail_url: `https://www.jerseyfsc.org/news-and-events/${slug}/`,
  official_publication_url: `https://www.jerseyfsc.org/news-and-events/${slug}/`,
  source_link_status: "verified_detail",
  source_link_label: "View JFSC notice",
  created_at: `${date}T00:00:00.000Z`,
}));

function getRegulator(route: Route) {
  return new URL(route.request().url()).searchParams.get("regulator") ?? "All";
}

function resultsForRequest(route: Route) {
  const url = new URL(route.request().url());
  const regulator = getRegulator(route);
  const years = url.searchParams.get("year")?.split(",").map(Number).filter(Boolean) ?? [];
  const breachCategories = url.searchParams.get("breachCategory")?.split(",").filter(Boolean) ?? [];
  const baseResults = regulator === "SEC"
    ? SEC_RESULTS
    : regulator === "FCA"
      ? FCA_RESULTS
      : regulator === "JFSC"
        ? JFSC_RESULTS
        : [...FCA_RESULTS, ...SEC_RESULTS];
  return baseResults.filter((record) => {
    if (years.length && !years.includes(record.year_issued)) return false;
    if (breachCategories.length && !breachCategories.some((category) => record.breach_categories.includes(category))) {
      return false;
    }
    return true;
  });
}

function filteredOverviewFor(route: Route) {
  const url = new URL(route.request().url());
  const regulator = getRegulator(route);
  const hasFilters = Boolean(url.searchParams.get("year") || url.searchParams.get("breachCategory"));
  const overview = overviewFor(regulator);
  if (!hasFilters) return overview;

  const records = resultsForRequest(route);
  const amounts = records.map((record) => record.amount_gbp).sort((a, b) => a - b);
  const total = amounts.reduce((sum, amount) => sum + amount, 0);
  const median = amounts.length
    ? amounts.length % 2
      ? amounts[Math.floor(amounts.length / 2)]
      : (amounts[amounts.length / 2 - 1] + amounts[amounts.length / 2]) / 2
    : 0;
  const largestRecord = [...records].sort((a, b) => b.amount_gbp - a.amount_gbp)[0];
  return {
    ...overview,
    metrics: {
      count: records.length,
      total,
      average: records.length ? total / records.length : 0,
      median,
      largest: largestRecord?.amount_gbp ?? 0,
      largestFirm: largestRecord?.firm_individual ?? "",
      affectedFirms: new Set(records.map((record) => record.firm_individual)).size,
      latestDate: [...records].sort((a, b) => b.date_issued.localeCompare(a.date_issued))[0]?.date_issued ?? null,
    },
  };
}

function overviewFor(regulator: string) {
  if (regulator === "All") {
    return {
      metrics: {
        count: 3,
        total: 17900000,
        average: 5966666.67,
        median: 4000000,
        largest: 12000000,
        largestFirm: "Alpha Bank plc",
        affectedFirms: 3,
        latestDate: "2025-06-10",
      },
      yearly: [
        { key: "2024", label: "2024", year: 2024, count: 1, amount: 4000000 },
        { key: "2025", label: "2025", year: 2025, count: 2, amount: 13900000 },
      ],
      monthly: [
        { key: "2024-04", label: "Apr 24", year: 2024, month: 4, count: 1, amount: 4000000 },
        { key: "2025-06", label: "Jun 25", year: 2025, month: 6, count: 2, amount: 13900000 },
      ],
      themes: [
        { label: "AML", count: 2, amount: 13900000, share: 77.65 },
        { label: "Market abuse", count: 1, amount: 4000000, share: 22.35 },
      ],
      regulators: [
        { label: "FCA", count: 2, amount: 16000000, share: 89.39 },
        { label: "SEC", count: 1, amount: 1900000, share: 10.61 },
      ],
      sectors: [
        { label: "Banking", count: 1, amount: 12000000, share: 67.04 },
        { label: "Investment firms", count: 2, amount: 5900000, share: 32.96 },
      ],
      firms: [],
    };
  }
  if (regulator === "JFSC") {
    return {
      metrics: {
        count: 6,
        total: 1904261.09,
        average: 317376.85,
        median: 248292.5,
        largest: 803661.17,
        largestFirm: "IQ EQ (Jersey) Limited (formerly, First Names (Jersey) Limited)",
        affectedFirms: 6,
        latestDate: "2025-07-31",
      },
      yearly: [
        { key: "2019", label: "2019", year: 2019, count: 1, amount: 381010 },
        { key: "2020", label: "2020", year: 2020, count: 1, amount: 115575 },
        { key: "2022", label: "2022", year: 2022, count: 2, amount: 1301661.17 },
        { key: "2024", label: "2024", year: 2024, count: 1, amount: 19211.73 },
        { key: "2025", label: "2025", year: 2025, count: 1, amount: 86803.19 },
      ],
      monthly: [],
      themes: [{ label: "Governance and controls", count: 6, amount: 1904261.09, share: 100 }],
      regulators: [{ label: "JFSC", count: 6, amount: 1904261.09, share: 100 }],
      sectors: [{ label: "Trust and corporate services", count: 6, amount: 1904261.09, share: 100 }],
      firms: [],
    };
  }
  const isFca = regulator === "FCA";
  return {
    metrics: {
      count: isFca ? 2 : 1,
      total: isFca ? 16000000 : 1900000,
      average: isFca ? 8000000 : 1900000,
      median: isFca ? 8000000 : 1900000,
      largest: isFca ? 12000000 : 1900000,
      largestFirm: isFca ? "Alpha Bank plc" : "Gamma Securities Inc",
      affectedFirms: isFca ? 2 : 1,
      latestDate: "2025-06-10",
    },
    yearly: isFca
      ? [
          { key: "2024", label: "2024", year: 2024, count: 1, amount: 4000000 },
          { key: "2025", label: "2025", year: 2025, count: 1, amount: 12000000 },
        ]
      : [{ key: "2025", label: "2025", year: 2025, count: 1, amount: 1900000 }],
    monthly: [],
    themes: isFca
      ? [
          { label: "AML", count: 1, amount: 12000000, share: 75 },
          { label: "Market abuse", count: 1, amount: 4000000, share: 25 },
        ]
      : [{ label: "AML", count: 1, amount: 1900000, share: 100 }],
    regulators: [{ label: regulator, count: isFca ? 2 : 1, amount: isFca ? 16000000 : 1900000, share: 100 }],
    sectors: isFca
      ? [
          { label: "Banking", count: 1, amount: 12000000, share: 75 },
          { label: "Investment firms", count: 1, amount: 4000000, share: 25 },
        ]
      : [{ label: "Investment firms", count: 1, amount: 1900000, share: 100 }],
    firms: [],
  };
}

async function installWorkspaceApi(page: Page) {
  // Resolve only the IDs sent by the browser, against the same records as Explorer.
  await page.route("**/api/board-pack/evidence", async route => {
    const { profile, selectedCaseIds } = route.request().postDataJSON();
    const records = FCA_RESULTS.map(row => ({
      ...row, canonical_case_id: row.id, fine_reference: row.id,
      amount: row.amount_gbp, final_notice_url: row.notice_url, requires_amount_review: false,
    }));
    await route.fulfill({ json: {
      pack: buildBoardPack(records, profile, selectedCaseIds),
      totalConsidered: records.length, methodologyVersion: "board-pack-evidence-v1",
      analysisDate: "2026-10-17T12:00:00.000Z",
    } });
  });
  await page.route("**/api/site/unified/search**", async (route) => {
    const regulator = getRegulator(route);
    const results = resultsForRequest(route);
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        results,
        pagination: { total: results.length, limit: 500, offset: 0, hasMore: false, pages: 1, currentPage: 1 },
        filters: { regulator, currency: "GBP" },
      }),
    });
  });
  await page.route("**/api/unified/overview**", async (route) => {
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(filteredOverviewFor(route)) });
  });
  // The last 12 months by subject: Alpha and Gamma, both money laundering cases.
  await page.route("**/api/unified/activity**", async (route) => {
    await route.fulfill({ json: {
      period: { from: "2025-01-01", to: "2025-12-31", previous: { from: "2024-01-01", to: "2024-12-31" }, grain: "month" },
      buckets: [{ key: "2025-04", group: "financial_crime", count: 2, priced: 2, amount: 13_900_000 }],
      themes: [{ label: "AML", count: 2, amount: 13_900_000 }],
      sectors: [{ label: "Banking", count: 2, amount: 13_900_000 }],
      regulators: 2, previous: { count: 1, amount: 4_000_000 }, largestActions: [],
    } });
  });
}

async function saveQaScreenshot(page: Page, name: string) {
  const directory = process.env.WORKSPACE_SCREENSHOT_DIR;
  if (!directory) return;
  await page.screenshot({ path: `${directory}/${name}.png`, fullPage: true });
}

test.describe("FCA regulator workspace", () => {
  test.beforeEach(async ({ page }) => {
    await installWorkspaceApi(page);
    await page.goto("/regulators/fca");
  });

  test("shows a regulator-restricted executive summary with annual movement", async ({ page }) => {
    await expect(page.getByRole("heading", { level: 1, name: "FCA Fines Database and Enforcement Actions" })).toBeVisible();
    await expect(page.getByText("You are viewing data for")).toBeVisible();
    await expect(page.getByText("FCA · United Kingdom")).toBeVisible();
    await expect(page.getByText("Charts and tables are restricted to this regulator.")).toBeVisible();
    await expect(page.getByText("+200.0%")).toBeVisible();
    await expect(page.getByText("2025 vs 2024")).toBeVisible();
    await expect(page.getByRole("heading", { name: "What matters now" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "FCA fines over time (GBP)" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Top breach themes" })).toBeVisible();
    await saveQaScreenshot(page, "fca-workspace-desktop");
  });

  test("opens the source-linked actions behind a breach-theme bar", async ({ page }) => {
    await page.getByRole("button", { name: "AML £12m", exact: true }).click();
    const drawer = page.getByRole("dialog", { name: "AML" });
    await expect(drawer.getByRole("heading", { name: "AML" })).toBeVisible();
    await expect(drawer.getByText("Alpha Bank plc")).toBeVisible();
    await expect(drawer).toContainText("1 matching action with source evidence where available.");
    await drawer.getByRole("button", { name: "View evidence" }).click();
    const evidence = page.getByRole("dialog", { name: "Alpha Bank plc" });
    await expect(evidence.getByText("Official regulator notice")).toBeVisible();
    await expect(evidence.getByRole("link", { name: /Open official source/i })).toHaveAttribute("href", /fca\.org\.uk/);
    await evidence.getByRole("button", { name: "Return to results" }).click();
    await expect(drawer).toBeVisible();
  });
});

test.describe("Fines Command Centre", () => {
  test.beforeEach(async ({ page }) => {
    await installWorkspaceApi(page);
  });

  test("opens the actions represented by an analytical concern", async ({ page }) => {
    await page.goto("/fines");
    await expect(page.getByRole("heading", { level: 1, name: "Regulatory Fines Database" })).toBeVisible();
    await expect(page.getByText("3.5 times as much")).toBeVisible();
    await saveQaScreenshot(page, "fines-command-centre-desktop");
    await page.getByRole("button", { name: /^April 2025: £13\.9m/ }).click();
    const drawer = page.getByRole("dialog", { name: "April 2025 actions" });
    await expect(drawer.getByRole("heading", { name: "April 2025 actions" })).toBeVisible();
    await expect(drawer.getByText("Alpha Bank plc")).toBeVisible();
    await expect(drawer.getByText("Gamma Securities Inc")).toBeVisible();
    await drawer.getByRole("button", { name: "View evidence" }).first().click();
    const evidence = page.getByRole("dialog", { name: "Alpha Bank plc" });
    await expect(evidence.getByRole("link", { name: /Open official source/i })).toHaveAttribute("href", /fca\.org\.uk/);
    await expect(page).toHaveURL(/\/fines$/);
    await saveQaScreenshot(page, "evidence-modal-desktop");
  });

  test("supports multi-year comparison and opens the selected evidence", async ({ page }) => {
    await page.goto("/fines/compare");
    await page.getByRole("button", { name: /2025\s*£13\.9m\s*2 actions/i }).click();
    await page.getByRole("button", { name: /2024\s*£4m\s*1 action/i }).click();

    await expect(page.getByRole("button", { name: "Remove year 2025" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Remove year 2024" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Year 2025: £13.9m, 2 actions" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Year 2024: £4m, 1 action" })).toBeVisible();
    await expect(page).toHaveURL(/years=2025%2C2024/);
    await saveQaScreenshot(page, "fines-comparison-desktop");

    await page.getByRole("button", { name: "Open selected data" }).click();
    const drawer = page.getByRole("dialog");
    await expect(drawer.getByRole("heading", { name: "Selected comparison data" })).toBeVisible();
    await expect(drawer.getByText("Alpha Bank plc")).toBeVisible();
    await expect(drawer.getByText("Beta Markets Ltd")).toBeVisible();
    await expect(drawer.getByText("Gamma Securities Inc")).toBeVisible();
  });

  test("keeps the Command Centre usable at a 390px mobile width", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/fines");
    await expect(page.getByRole("heading", { level: 1, name: "Regulatory Fines Database" })).toBeVisible();
    await expect(page.getByRole("navigation", { name: "Workspace navigation" })).toBeVisible();
    await expect(page.getByRole("button", { name: /^April 2025: £13\.9m/ })).toBeVisible();
    const hasHorizontalOverflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1);
    expect(hasHorizontalOverflow).toBe(false);
    await saveQaScreenshot(page, "fines-command-centre-mobile");
    await page.getByRole("button", { name: /^April 2025: £13\.9m/ }).click();
    const drawer = page.getByRole("dialog", { name: "April 2025 actions" });
    await drawer.getByRole("button", { name: "View evidence" }).first().click();
    const evidence = page.getByRole("dialog", { name: "Alpha Bank plc" });
    await expect(evidence.getByRole("link", { name: /Open official source/i })).toBeVisible();
    const modalHasHorizontalOverflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1);
    expect(modalHasHorizontalOverflow).toBe(false);
    await saveQaScreenshot(page, "evidence-modal-mobile");
  });
});

test.describe("Shared regulator workspace pattern", () => {
  test.beforeEach(async ({ page }) => {
    await installWorkspaceApi(page);
  });

  test("applies the approved scoped layout to SEC", async ({ page }) => {
    await page.goto("/regulators/sec");
    await expect(page.getByRole("heading", { level: 1, name: "U.S. Securities and Exchange Commission (SEC)" })).toBeVisible();
    await expect(page.getByText("SEC · United States")).toBeVisible();
    await expect(page.getByRole("heading", { name: "SEC fines over time (GBP)" })).toBeVisible();
    await expect(page.getByRole("link", { name: "SEC press releases" })).toHaveAttribute("href", "https://www.sec.gov/newsroom/press-releases");
    await expect(page.getByText(/All data on this page reflects FCA enforcement activity/i)).toHaveCount(0);
  });

  test("applies the approved scoped layout to the verified JFSC archive", async ({ page }) => {
    await page.goto("/regulators/jfsc");
    await expect(page.getByRole("heading", { level: 1, name: "Jersey Financial Services Commission (JFSC)" })).toBeVisible();
    await expect(page.getByText("JFSC · Jersey")).toBeVisible();
    await expect(page.getByText("6", { exact: true }).first()).toBeVisible();
    await expect(page.getByText("£1.9m", { exact: true }).first()).toBeVisible();
    await expect(page.getByRole("heading", { name: "JFSC fines over time (GBP)" })).toBeVisible();
    await page.getByRole("button", { name: "Governance and Controls £1.9m", exact: true }).click();
    const drawer = page.getByRole("dialog", { name: "Governance and controls" });
    await expect(drawer.getByText("Garfield Bennett Trust Company Limited")).toBeVisible();
    await drawer.getByRole("button", { name: "View evidence" }).first().click();
    const evidence = page.getByRole("dialog", { name: "Garfield Bennett Trust Company Limited" });
    await expect(evidence.getByRole("link", { name: /Open official source/i })).toHaveAttribute("href", /jerseyfsc\.org/);
  });
});

test.describe("Evidence selection and quick Board Pack", () => {
  test.beforeEach(async ({ page }) => {
    await installWorkspaceApi(page);
    await page.goto("/search");
  });

  test("supports blank browsing and carries a selected case into the Board Pack", async ({ page }) => {
    await expect(page.getByRole("heading", { level: 1, name: "Enforcement Explorer" })).toBeVisible();
    await expect(page.getByText("Alpha Bank plc").first()).toBeVisible();
    await page.getByRole("checkbox", { name: "Select Alpha Bank plc" }).check();
    await expect(page.getByText("1 selected for Board Pack")).toBeVisible();
    await page.locator(".enforcement-explorer__entity").filter({ hasText: "Alpha Bank plc" }).click();
    await page.getByRole("button", { name: "Open full case" }).click();
    const evidence = page.getByRole("dialog", { name: "Alpha Bank plc" });
    await expect(evidence.getByRole("button", { name: /Remove from board pack/i })).toBeVisible();
    await evidence.getByRole("button", { name: "Close evidence summary" }).click();

    await page.goto("/board-pack?from=%2Fsearch&fromLabel=Enforcement+Explorer");
    await expect(page.getByRole("heading", { name: "Cases selected for this pack" })).toBeVisible();
    await expect(page.getByText("FCA: Alpha Bank plc").first()).toBeVisible();
    await expect(page.getByText("No account is required.", { exact: false })).toBeVisible();
  });

  test("keeps Explorer and Board Pack usable at a 390px mobile width", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(page.getByRole("heading", { level: 1, name: "Enforcement Explorer" })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1)).toBe(false);
    await page.getByRole("checkbox", { name: "Select Alpha Bank plc" }).check();
    await page.goto("/board-pack");
    await expect(page.getByRole("heading", { level: 1, name: "Create a committee-ready enforcement brief" })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1)).toBe(false);
  });
});
