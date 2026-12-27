import { expect, test } from '@playwright/test';

test("hover then click keeps FCA navigation available until dismissed", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  const button = page.getByRole("button", { name: "Regulators", exact: true });
  const link = page.getByRole("link", { name: /FCA fines this year/ });
  await button.hover();
  await expect(link).toBeVisible();
  await button.click();
  await expect(link).toBeVisible();
  await button.click();
  await expect(link).toBeHidden();
  await button.press("Enter");
  await expect(link).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(link).toBeHidden();
});

for (const width of [390, 1440]) {
  test(`current FCA report is reachable without scrolling at ${width}px`, async ({ page }) => {
    const year = new Date().getUTCFullYear();
    await page.setViewportSize({ width, height: 844 });
    await page.goto('/');
    const shortcut = page.getByRole('button', { name: 'Fines in ' + year, exact: true });
    await expect(shortcut).toBeInViewport({ ratio: 1 });
    await expect(page.locator(".globe-legend")).toContainText("Upcoming coverage");
    await expect(page.locator("body")).not.toContainText(/source validation pipeline|production gates|enforcement feed|live feeds/i);
    await shortcut.click();
    await page.getByRole('dialog').getByRole('button', { name: 'FCA', exact: true }).click();
    await page.getByRole('link', { name: 'Open the FCA ' + year + ' page' }).click();
    await expect(page).toHaveURL(new RegExp('/topics/fca-fines-' + year + '$'));
    await expect(page.getByRole('heading', { name: 'How many fines did the FCA issue in ' + year + '?' })).toBeVisible();
    await expect(page.locator('body')).not.toContainText(/last verified|coverage confidence|machine.readable/i);
  });
}

test("monthly totals fit their cards after fonts load", async ({ page }) => {
  const year = new Date().getUTCFullYear();
  await page.route("**/api/site/unified/search**", route => route.fulfill({ json: {
    results: [{ id: "example", regulator: "FCA", firm_individual: "Example plc",
      amount_gbp: 12993700, year_issued: year, month_issued: 1, date_issued: year + "-01-01" }],
    pagination: { total: 1 }
  }}));
  await page.goto("/topics/fca-fines-" + year);
  const card = page.locator(".fca-report-months article").first();
  await expect(card).toContainText("£12,993,700");
  await page.evaluate(() => document.fonts.ready);
  for (const width of [320, 375, 390, 768, 1440]) {
    await page.setViewportSize({width, height: 844});
    expect(await card.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1)).toBe(true);
  }
});

test.describe('Topic Clusters', () => {
  test('should render AML enforcement cluster with core links', async ({ page }) => {
    await page.goto('/topics/aml-enforcement');

    await expect(page.locator('h1')).toContainText('AML Enforcement');
    await expect(page.getByRole('heading', { name: 'Core articles' })).toBeVisible();
    await expect(
      page.getByRole('link', { name: /FCA AML Fines: Anti-Money Laundering/i }),
    ).toHaveAttribute('href', '/blog/fca-aml-fines-anti-money-laundering');
    await expect(
      page.getByRole('link', { name: /Create AML board pack/i }),
    ).toHaveAttribute('href', '/board-pack');
    await expect(
      page.getByRole('link', { name: /MEMA AML support/i }),
    ).toHaveAttribute('href', 'https://memaconsultants.com');
  });

  test('should expose editorial clusters from the topics hub', async ({ page }) => {
    await page.goto('/topics');

    await expect(
      page.getByRole('heading', { name: 'Topic guides' }),
    ).toBeVisible();
    await expect(
      page.getByRole('link', { name: /FCA Fines 2026/i }),
    ).toHaveAttribute('href', '/topics/fca-fines-2026');
    await expect(
      page.getByRole('link', { name: /Market Abuse Enforcement/i }),
    ).toHaveAttribute('href', '/topics/market-abuse-enforcement');
  });

  test('should render the FCA 2026 answer and source pathways', async ({ page }) => {
    await page.goto('/topics/fca-fines-2026');

    await expect(page.getByRole('heading', { name: 'How many fines did the FCA issue in 2026?' })).toBeVisible();
    await expect(page.getByRole('link', { name: /FCA 2026 fines page/i })).toHaveAttribute('href', 'https://www.fca.org.uk/news/news-stories/2026-fines');
    await expect(page.getByRole('link', { name: 'Complete FCA fines database' })).toHaveAttribute('href', '/regulators/fca');
  });
});
