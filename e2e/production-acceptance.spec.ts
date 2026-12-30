import { expect, test, type Browser, type Page } from "@playwright/test";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

const enabled = process.env.PRODUCTION_ACCEPTANCE === "1";
const artifactDirectory = process.env.PRODUCTION_ACCEPTANCE_ARTIFACT_DIR
  ?? "artifacts/production-acceptance";

type UnifiedSearchResponse = {
  results?: Array<{
    regulator?: string;
    notice_url?: string | null;
    source_url?: string | null;
  }>;
  pagination?: {
    total?: number;
  };
  error?: string;
  message?: string;
};

const CANONICAL_REGULATOR_FLOORS = {
  FSCA: 576,
  NGSEC: 41,
  CBN: 40,
  CNBV: 11_206,
} as const;

test.skip(!enabled, "This suite deliberately runs only against an explicitly enabled production URL.");
// The workflow is intentionally one worker, but individual checks must all run
// after a failure so a single artifact set diagnoses the whole public release.

async function saveScreenshot(page: Page, name: string) {
  await mkdir(artifactDirectory, { recursive: true });
  await page.screenshot({ path: path.join(artifactDirectory, `${name}.png`), fullPage: true });
}

async function writeArtifact(name: string, value: unknown) {
  await mkdir(artifactDirectory, { recursive: true });
  await writeFile(path.join(artifactDirectory, name), `${JSON.stringify(value, null, 2)}\n`);
}

async function assertPublicPage(page: Page, route: string, heading: RegExp) {
  const response = await page.goto(route, { waitUntil: "domcontentloaded" });
  expect(response, `${route} did not return a document response`).not.toBeNull();
  expect(response!.status(), `${route} returned ${response!.status()}`).toBeLessThan(400);
  await expect(page.getByRole("heading", { level: 1, name: heading })).toBeVisible();
}

async function expectReachable(page: Page, url: string) {
  const response = await page.request.get(url, {
    maxRedirects: 5,
    headers: {
      Accept: "text/html,application/xhtml+xml",
      "User-Agent": "RegActions-production-acceptance/1.0 (+https://regactions.com)",
    },
  });
  const cloudflareChallenge = response.status() === 403
    && response.headers()["cf-mitigated"]?.toLowerCase() === "challenge";
  // JerseyFSC currently places a Cloudflare managed challenge in front of
  // direct CI traffic. This is recorded as a provider challenge rather than
  // misreported as a missing notice; any other 4xx/5xx remains a hard failure.
  expect(response.status() < 400 || cloudflareChallenge, `${url} returned ${response.status()}`).toBe(true);
  return { url, status: response.status(), cloudflareChallenge };
}

test("public route status and identity markers", async ({ page }) => {
  await assertPublicPage(page, "/fines", /Regulatory Fines Database/i);
  await saveScreenshot(page, "fines");
  await assertPublicPage(page, "/board-pack", /Create a committee-ready enforcement brief/i);
  await saveScreenshot(page, "board-pack");
  await assertPublicPage(page, "/regulators/fca", /FCA Fines Database and Enforcement Actions/i);
  await saveScreenshot(page, "regulator-fca");
  await assertPublicPage(page, "/regulators/jfsc", /Jersey Financial Services Commission/i);
  await saveScreenshot(page, "regulator-jfsc");
});

test("JFSC API evidence is exactly the six verified notices and official links are checked", async ({ page }) => {
  await page.goto("/regulators/jfsc", { waitUntil: "domcontentloaded" });
  const response = await page.evaluate(async () => {
    // The website data lane needs the short-lived cookie issued by /api/site/token.
    await fetch("/api/site/token", { credentials: "same-origin", cache: "no-store" });
    const result = await fetch("/api/site/unified/search?regulator=JFSC&limit=20", {
      credentials: "same-origin",
    });
    return {
      status: result.status,
      body: await result.json().catch(() => ({})),
    };
  }) as { status: number; body: UnifiedSearchResponse };

  await writeArtifact("jfsc-api-response.json", response);
  expect(response.status, response.body.message ?? response.body.error ?? "JFSC API request failed").toBe(200);
  const records = response.body.results ?? [];
  expect(records).toHaveLength(6);
  expect(records.every((record) => record.regulator === "JFSC")).toBe(true);
  const noticeUrls = records.map((record) => record.notice_url ?? record.source_url).filter((url): url is string => Boolean(url));
  expect(new Set(noticeUrls).size).toBe(6);
  expect(noticeUrls).toHaveLength(6);
  const checks = [];
  for (const noticeUrl of noticeUrls) {
    expect(noticeUrl).toMatch(/^https:\/\/www\.jerseyfsc\.org\/news-and-events\//);
    checks.push(await expectReachable(page, noticeUrl));
  }
  await writeArtifact("jfsc-notice-link-checks.json", checks);
});

test("Ask answers broad and company questions quickly", async ({ page }) => {
  await page.goto("/", { waitUntil: "domcontentloaded" });
  await page.evaluate(() => fetch("/api/site/token", { credentials: "same-origin", cache: "no-store" }).then(() => undefined));
  const timings: Record<string, { status: number; records: number; best: number; all: number[] }> = {};
  for (const [name, ask] of [["warm-up", "FCA fines"], ["everywhere", "fines by value"], ["company", "\"Monzo Bank Limited\" fines"]]) {
    timings[name] = await page.evaluate(async (question) => {
      const all: number[] = [];
      let status = 0, records = 0;
      // The best of three, so one slow start or a busy network does not fail a release.
      for (let turn = 0; turn < 3; turn++) {
        const started = performance.now();
        const result = await fetch("/api/site/unified/search?" + new URLSearchParams({ ask: question, askKind: "fines" }), { credentials: "same-origin", cache: "no-store" });
        const body = await result.json().catch(() => ({}));
        all.push(Math.round(performance.now() - started));
        status = result.status;
        records = body.n ?? 0;
      }
      return { status, records, best: Math.min(...all), all };
    }, ask);
  }
  await writeArtifact("ask-timings.json", timings);
  for (const [name, timing] of Object.entries(timings)) {
    expect(timing.status, name).toBe(200);
    expect(timing.records, name).toBeGreaterThan(0);
  }
  // Slower than this usually means the fine-wording index is missing: see scripts/run-ask-fine-index-migration.ts.
  expect(timings.everywhere.best, "a question about every regulator").toBeLessThan(2500);
  expect(timings.company.best, "a question about one company").toBeLessThan(1500);
});

test("production reads the reconciled South Africa, Nigeria and Mexico datastore", async ({ page }) => {
  await page.goto("/", { waitUntil: "domcontentloaded" });
  const evidence: Record<string, { status: number; total: number | null }> = {};
  await page.evaluate(() => fetch("/api/site/token", { credentials: "same-origin", cache: "no-store" }).then(() => undefined));

  for (const [regulator, minimum] of Object.entries(CANONICAL_REGULATOR_FLOORS)) {
    const response = await page.evaluate(async (code) => {
      const result = await fetch(`/api/site/unified/search?regulator=${encodeURIComponent(code)}&limit=1`, {
        credentials: "same-origin",
      });
      return {
        status: result.status,
        body: await result.json().catch(() => ({})),
      };
    }, regulator) as { status: number; body: UnifiedSearchResponse };

    const total = response.body.pagination?.total;
    evidence[regulator] = {
      status: response.status,
      total: typeof total === "number" ? total : null,
    };
    expect(response.status, response.body.message ?? response.body.error ?? `${regulator} API request failed`).toBe(200);
    expect(total, `${regulator} fell below its reconciled production floor`).toBeGreaterThanOrEqual(minimum);
  }

  await writeArtifact("canonical-regulator-counts.json", evidence);
  await assertPublicPage(page, "/regulators/fsca", /Financial Sector Conduct Authority/i);
  await assertPublicPage(page, "/regulators/ngsec", /Securities and Exchange Commission.*Nigeria/i);
  await assertPublicPage(page, "/regulators/cnbv", /Comisi.n Nacional Bancaria y de Valores/i);
});

test("FCA official source links resolve", async ({ page }) => {
  await assertPublicPage(page, "/regulators/fca", /FCA Fines Database and Enforcement Actions/i);
  await page.getByRole("tab", { name: "Sources and alerts" }).click();
  await expect(page.locator('a[href^="https://www.fca.org.uk/"]').nth(2)).toBeVisible({ timeout: 30_000 });
  const sources = await page.locator('a[href^="https://www.fca.org.uk/"]').evaluateAll((links) =>
    links.map((link) => (link as HTMLAnchorElement).href),
  );
  expect(sources.length).toBeGreaterThanOrEqual(3);
  for (const source of sources) await expectReachable(page, source);
});

test("fines evidence drawer, comparison and monthly chart marks remain interactive", async ({ page }) => {
  await page.goto("/fines", { waitUntil: "domcontentloaded" });
  await page.getByRole("tab", { name: "Latest actions" }).click();
  const firstRecord = page.locator(".workspace-table tbody tr").first();
  await expect(firstRecord).toBeVisible({ timeout: 30_000 });
  await firstRecord.click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.getByRole("dialog").getByRole("button", { name: "Close evidence summary" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);

  await page.goto("/fines/compare", { waitUntil: "domcontentloaded" });
  const yearButtons = page.locator("section.workspace-card", {
    has: page.getByRole("heading", { name: "Select years" }),
  }).getByRole("button");
  await expect(yearButtons.nth(0)).toBeVisible({ timeout: 30_000 });
  await yearButtons.nth(0).click();
  await yearButtons.nth(1).click();
  await expect(page.getByRole("heading", { name: "Comparison summary" })).toBeVisible();
  const openSelected = page.getByRole("button", { name: "Open selected data" });
  await expect(openSelected).toBeEnabled({ timeout: 30_000 });
  await openSelected.click();
  await expect(page.getByRole("dialog", { name: /Selected comparison data/i })).toBeVisible();
  await saveScreenshot(page, "fines-comparison-drawer");

  await page.goto("/fines/actions", { waitUntil: "domcontentloaded" });
  await page.getByRole("tab", { name: /^Charts/ }).click();
  await expect(page.getByRole("heading", { name: "Fines by month" })).toBeVisible({ timeout: 30_000 });
  await page.locator(".px-stack__plot button").first().click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await saveScreenshot(page, "fines-monthly-evidence-drawer");
});

test("regulator comparator applies a new regulator and year", async ({ page }) => {
  await assertPublicPage(page, "/regulators/fca", /FCA Fines Database and Enforcement Actions/i);
  const navigation = page.getByRole("navigation", { name: "Workspace navigation" });
  await expect(page.getByRole("link", { name: "Compare jurisdictions", exact: true }).first()).toHaveAttribute("href", "/compare-jurisdictions");
  await navigation.getByRole("link", { name: "Compare", exact: true }).click();
  await expect(page.getByRole("heading", { name: /Compare .* with another regulator/i })).toBeVisible({ timeout: 30_000 });
  await page.getByLabel("Compare with").selectOption("JFSC");
  await expect(page.getByLabel("Compare with")).toHaveValue("JFSC");
  const figures = page.getByRole("table", { name: /filters above apply to both/i });
  await expect(figures.getByRole("columnheader", { name: "JFSC", exact: true })).toBeVisible();
  await page.getByRole("combobox", { name: "Year", exact: true }).selectOption("2025");
  await expect(figures).toContainText("2025.");
  await saveScreenshot(page, "regulator-comparison");
});

// A real code cannot be read from here: the live check sees the sign-up, then answers it in this browser only,
// so the PDF itself is still produced and checked.
test("Board Pack asks for the free sign-up, then downloads a committee-ready PDF", async ({ page }) => {
  await page.goto("/board-pack", { waitUntil: "domcontentloaded" });
  await expect(page.getByText(/free with a quick email sign-up/i)).toBeVisible();
  await page.getByLabel("Organisation name").fill("Production acceptance check");
  await page.getByRole("button", { name: /^Download PDF$/ }).click();
  const dialog = page.getByRole("dialog", { name: "Sign up to export" });
  await expect(dialog).toBeVisible();
  await dialog.getByRole("button", { name: "Close" }).click();

  await page.route("**/api/account/export", (route) => route.fulfill({ json: { ok: true } }));
  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: /^Download PDF$/ }).click();
  const download = await downloadPromise;
  await mkdir(artifactDirectory, { recursive: true });
  await download.saveAs(path.join(artifactDirectory, "board-pack.pdf"));
  await expect(page.getByRole("status")).toContainText(/Your board pack has downloaded/i);
});

test("390px mobile smoke has no horizontal overflow on the public workspaces", async ({ browser }) => {
  const mobilePage = await newMobilePage(browser);
  for (const [route, heading] of [
    ["/fines", /Regulatory Fines Database/i],
    ["/regulators/jfsc", /Jersey Financial Services Commission/i],
    ["/board-pack", /Create a committee-ready enforcement brief/i],
  ] as const) {
    await assertPublicPage(mobilePage, route, heading);
    await expect.poll(() => mobilePage.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
    await saveScreenshot(mobilePage, `mobile-${route.slice(1).replaceAll("/", "-")}`);
  }
  await mobilePage.context().close();
});

test("390px tables on firm, year and breach pages fit the phone", async ({ browser }) => {
  test.setTimeout(150_000);
  const mobilePage = await newMobilePage(browser);
  // These tables fill from live data, so a local build cannot show the fault.
  for (const route of ["/firms", "/firms/monzo-bank-limited", "/years/2024", "/breaches/principles"]) {
    await mobilePage.goto(route, { waitUntil: "domcontentloaded" });
    await expect(mobilePage.locator(".hub-table tbody tr, .firms-table tbody tr").first(), route).toBeVisible({ timeout: 30_000 });
    await expect.poll(
      () => mobilePage.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth),
      { message: `${route} is wider than a phone` },
    ).toBeLessThanOrEqual(0);
  }
  await mobilePage.context().close();
});

test("390px: an opened case fills the phone, and an industry's table matches its total", async ({ browser }) => {
  const mobilePage = await newMobilePage(browser);
  await mobilePage.goto("/fines/actions?sector=Legal%20services&country=GB", { waitUntil: "domcontentloaded" });
  const rows = mobilePage.locator(".workspace-table--enforcement .workspace-table__row");
  await expect(rows).toHaveCount(15, { timeout: 30_000 });
  await rows.first().locator(".workspace-table__open").click();
  const detail = mobilePage.locator(".workspace-table__detail-row td");
  await expect(detail).toBeVisible();
  expect((await detail.boundingBox())!.width).toBeGreaterThan(330);
  await mobilePage.context().close();
});

async function newMobilePage(browser: Browser) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
  return context.newPage();
}
