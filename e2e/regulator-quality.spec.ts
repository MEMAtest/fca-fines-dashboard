import { expect, test, type Page } from "@playwright/test";

const widths = [320, 375, 390, 768, 1024, 1280, 1440];

test("Year, Add year, sort and pagination use one scope across the register and cards", async ({ page }) => {
  const scope = (url: string) => new URL(url).searchParams;
  const count = (url: string) => scope(url).get("year") === "2023" ? 30 : 80;
  await page.route("**/api/site/unified/search**", route => {
    const url = route.request().url(), params = scope(url);
    const offset = Number(params.get("offset")), total = count(url);
    const results = Array.from({ length: Math.min(Number(params.get("limit")), total - offset) }, (_, index) => ({
      id: String(offset + index), regulator: "FCA", firm_individual: "Bank " + (offset + index),
      date_issued: "2023-03-01", year_issued: 2023, month_issued: 3, amount_gbp: 20,
    }));
    return route.fulfill({ json: { results, pagination: { total, offset } } });
  });
  await page.route("**/api/unified/overview**", route => route.fulfill({ json: {
    metrics: { count: count(route.request().url()), total: count(route.request().url()) * 20, median: 20, largest: 20 },
    yearly: [], themes: [], sectors: [], firms: [], monthly: [], regulators: [],
  }}));
  await page.goto("/regulators/fca/actions");
  const actions = page.locator(".workspace-kpi strong").nth(1);
  await page.getByRole("combobox", { name:"Year", exact:true }).selectOption("2023");
  await expect(actions).toHaveText("30");
  await page.getByLabel("Add year").selectOption("2024");
  await expect(actions).toHaveText("80");
  await expect(page.locator(".workspace-table tbody tr")).toHaveCount(15);
  await page.getByRole("button", {name:"Next 15"}).click();
  await expect(page.locator(".workspace-table tbody tr").first()).toContainText("Bank 15");
  const sorted = page.waitForRequest(r => scope(r.url()).get("sortBy") === "amount_gbp");
  await page.getByRole("button", {name:"Sort by Fine",exact:true}).click();
  const params = scope((await sorted).url());
  expect(params.get("year")).toBe("2023,2024");
  expect(Number(params.get("offset"))).toBe(0);
  expect(params.get("order")).toBe("desc");
  await expect(actions).toHaveText("80");
});
const internalCopy = /last verified|coverage confidence|machine[ -]readable|verified entry points|production gates|source validation pipeline/i;

// Deliberately exercise legacy aggregates which return zero and a named
// "largest" firm even though no amount in the underlying results is known.
async function fixture(page: Page, regulator: "FCA" | "BDI", history: boolean) {
  const amount = regulator === "BDI" ? 0 : 13_331_700;
  const rows = Array.from({ length: history ? 14 : 1 }, (_, i) => ({
    id: `test-${i}`, regulator, firm_individual: `Example firm ${i}`,
    date_issued: `${2026 - i}-03-03`, year_issued: 2026 - i, month_issued: 3,
    amount_gbp: amount || null, monetaryPenaltyStatus: amount ? "disclosed" : "unknown",
    recordClass: "enforcement_action", breach_categories: ["AML"], firm_category: "Banking",
  }));
  const count = rows.length;
  const total = count * amount;
  const category = { count, amount: total, share: amount ? 100 : 0 };
  const results = history ? rows : [
    ...rows,
    ...[3287, 5908].map((value, index) => ({
      ...rows[0], id: `court-${index}`, date_issued: "2026-11-19", month_issued: 11, amount_gbp: value,
      source_url: "https://www.fca.org.uk/news/press-releases/geordie-shore-star-illegal-finfluencer-sentenced-promoting-high-risk-investments-social-media",
    })),
    { ...rows[0], id: "held", requires_amount_review: true, amount_gbp: 999999 },
  ];
  await page.route("**/api/site/unified/search**", route => {
    const year = new URL(route.request().url()).searchParams.get("year");
    const matching = results.filter(row => !year || row.year_issued === Number(year));
    return route.fulfill({ json: {
      results: matching, pagination: { total: matching.length, hasMore: false, offset: 0, limit: 500 },
    }});
  });
  await page.route("**/api/unified/overview**", route => route.fulfill({ json: {
    metrics: { count, total, average: amount, median: amount, largest: amount,
      largestFirm: rows[0].firm_individual, affectedFirms: count, latestDate: rows[0].date_issued },
    yearly: rows.map(({ year_issued: year }) => ({ key: String(year), label: String(year), year, amount, count: 1 })).reverse(),
    themes: [{ ...category, label: "AML" }], sectors: [{ ...category, label: "Banking" }],
    regulators: [{ ...category, label: regulator }], firms: [], monthly: [],
  }}));
}

async function checkWidths(page: Page, chartSelector: string) {
  await page.evaluate(() => document.fonts.ready);
  for (const width of widths) {
    await page.setViewportSize({ width, height: 844 });
    await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
    await expect.poll(() => page.evaluate(selector => {
      const problems: string[] = [];
      if (document.documentElement.scrollWidth > document.documentElement.clientWidth + 1) problems.push("page overflow");
      const monthly = selector === ".fca-report-chart";
      const charts = document.querySelectorAll(selector);
      if (charts.length !== (monthly ? 2 : 1)) problems.push("missing chart");
      for (const chart of charts) {
        if (!monthly) {
          // Plain HTML columns, each a button named after its year: first and last there, columns drawn, no label cut off.
          const years = Array.from(chart.querySelectorAll("button.column-chart__col"), column => column.getAttribute("aria-label") ?? "");
          if (!["2013", "2026"].every(year => years.some(name => name.startsWith(`${year}: `)))) problems.push(`missing dates: ${years.join(", ")}`);
          const bars = Array.from(chart.querySelectorAll(".column-chart__bar"));
          if (!bars.some(bar => bar.getBoundingClientRect().height > 20)) problems.push("missing values or series");
          const labels = Array.from(chart.querySelectorAll(".column-chart__label")).filter(label => label.textContent);
          if (labels.length < 4) problems.push("too few labels");
          for (const label of labels) if (label.getBoundingClientRect().right > document.documentElement.clientWidth) problems.push(`clipped label: ${label.textContent}`);
          continue;
        }
        const svg = chart.querySelector("svg.recharts-surface");
        const ticks = chart.querySelectorAll("svg.recharts-surface text");
        if (!svg || !ticks.length) {
          problems.push("chart unavailable");
          continue;
        }
        const labels = Array.from(ticks, tick => tick.textContent);
        if (!["Jan", "Dec"].every(label => labels.includes(label)))
          problems.push(`missing dates: ${labels.join(", ")}`);
        if (ticks.length < 4 || !svg.querySelector(".recharts-bar-rectangle path"))
          problems.push("missing values or series");
        const bounds = svg.getBoundingClientRect();
        for (const tick of ticks) {
          const box = tick.getBoundingClientRect();
          if (!box.width || box.left < bounds.left - 1 || box.right > bounds.right + 1 ||
              box.top < bounds.top - 1 || box.bottom > bounds.bottom + 1) {
            problems.push(`clipped tick: ${tick.textContent}`);
          }
        }
      }
      for (const timeline of document.querySelectorAll(".reg-hub-timeline")) {
        if (timeline.scrollWidth > timeline.clientWidth + 1 || timeline.scrollHeight > timeline.clientHeight + 1)
          problems.push("timeline overflow");
        const bounds = timeline.getBoundingClientRect();
        for (const label of timeline.querySelectorAll("span,em")) {
          const box = label.getBoundingClientRect();
          if (!box.width || box.left < bounds.left - 1 || box.right > bounds.right + 1)
            problems.push(`hidden timeline label: ${label.textContent}`);
        }
      }
      for (const grid of document.querySelectorAll(".workspace-grid")) {
        const last = grid.lastElementChild;
        if (!last) continue;
        const box = last.getBoundingClientRect();
        const previous = last.previousElementSibling?.getBoundingClientRect();
        if ((!previous || previous.bottom <= box.top) && box.width < grid.clientWidth * 0.9)
          problems.push(`orphan card: ${last.querySelector("h2")?.textContent}`);
      }
      return problems;
    }, chartSelector), { message: `Chart geometry at ${width}px`, timeout: 2500 }).toEqual([]);
  }
}

test("FCA monthly value labels fit inside the SVG, not just the page", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-12-15T12:00:00Z"));
  await fixture(page, "FCA", false);
  await page.goto("/topics/fca-fines-2026");
  await expect(page.locator(".fca-report-answer")).toContainText("1 fine totalling £13,331,700");
  await expect(page.locator(".fca-report-section-heading").first()).toContainText("November: 2 court fines totalling £9,195");
  await expect(page.locator(".fca-report-months article").last()).toContainText(/Dec.*so far/i);
  await expect(page.locator(".fca-report-chart svg.recharts-surface")).toHaveCount(2);
  await expect(page.locator(".fca-report-chart").last().locator("svg.recharts-surface")).toContainText("£");
  await expect(page.locator("body")).not.toContainText(internalCopy);
  await checkWidths(page, ".fca-report-chart");
});

for (const fail of [false, true]) {
  test(`A partial register never becomes the total when the summary is ${fail ? "unavailable" : "slow"}`, async ({ page }) => {
    let release!: () => void;
    const pending = new Promise<void>(resolve => { release = resolve; });
    await page.route("**/api/site/unified/search**", route => {
      const offset = Number(new URL(route.request().url()).searchParams.get("offset"));
      const results = Array.from({ length: 500 }, (_, i) => ({
        id: String(offset + i), regulator: "FDIC", firm_individual: "Test bank",
        date_issued: "2026-01-01", year_issued: 2026, month_issued: 1, amount_gbp: 20,
      }));
      return route.fulfill({ json: { results, pagination: { total: 11195, offset, limit: 500, hasMore: true } } });
    });
    await page.route("**/api/unified/overview**", async route => {
      await pending;
      if (fail) return route.fulfill({ status: 503, json: { error: "Unavailable" } });
      await route.fulfill({ json: {
        metrics: { count: 11195, total: 223900, median: 20, largest: 20, affectedFirms: 1 },
        yearly: [], themes: [], sectors: [], firms: [], regulators: [], monthly: [],
      } });
    });
    await page.goto("/regulators/fdic");
    try {
      await expect(page.getByText("Loading the full totals…")).toBeVisible();
      await expect(page.locator(".workspace-kpis")).toHaveCount(0);
    } finally { release(); }
    if (fail) {
      await expect(page.getByText(/Partial figures are not shown/)).toBeVisible();
      await expect(page.locator(".workspace-kpis")).toHaveCount(0);
    } else {
      await expect(page.locator(".workspace-kpi strong").nth(1)).toHaveText("11,195");
    }
  });
}

for (const regulator of ["FCA", "BDI"] as const) {
  test(`${regulator}: visible timeline, complete card rows and honest amounts`, async ({ page }) => {
    await fixture(page, regulator, true);
    await page.goto(`/regulators/${regulator.toLowerCase()}`);
    await expect(page.locator(".jurisdiction-art")).toHaveAttribute("data-country", regulator === "FCA" ? "GB" : "IT");
    await expect(page.locator(".jurisdiction-outline")).toBeVisible();
    await expect(page.locator(".column-chart").first()).toBeVisible();
    await expect(page.locator("body")).not.toContainText(internalCopy);
    if (regulator === "BDI") {
      await expect(page.getByRole("heading", { name: "BDI actions over time" })).toBeVisible();
      await expect(page.locator(".workspace-table").first()).toContainText("Example firm 0");
      await expect(page.locator("body")).not.toContainText(/£0\b|top penalties|% of classified fine value/i);
    } else {
      await expect(page.locator("button.column-chart__col")).toHaveCount(14);
      await expect(page.locator(".workspace-kpis")).toContainText("£");
    }
    await checkWidths(page, ".column-chart");
    if (regulator === "BDI") {
      await page.getByRole("tab", { name: "Cases", exact: true }).click();
      await page.locator(".workspace-table tbody tr").first().press("Enter");
      const evidence = page.getByRole("dialog");
      await expect(evidence).toContainText("Example firm 0");
      await expect(evidence).toContainText(/fine details unavailable/i);
      await expect(evidence).not.toContainText("£0");
    } else {
      await page.getByRole("group", {name:"Chart series"}).getByRole("button", {name:"Actions"}).click();
      await expect(page.getByRole("heading", {name:"FCA actions over time"})).toBeVisible();
      await expect(page.locator(".column-chart__value")).not.toContainText("£");
    }
  });
}
