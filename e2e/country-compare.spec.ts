import { test, expect } from '@playwright/test';

/**
 * Country-vs-country compare pages (roadmap item 11) + item-14 country-page
 * signals (FATF mutual-evaluation line, BO-register line).
 *
 * These run against the dev server (client-side React), so they exercise the
 * SAME buildCompareView/buildCountryView the prerender uses.
 */

test.describe('Country compare pages', () => {
  test('renders a curated pair with both countries + verdict', async ({ page }) => {
    await page.goto('/countries/compare/panama-vs-united-states');
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Panama');
    await expect(page.getByRole('heading', { level: 1 })).toContainText('United States');
    // Deterministic verdict line.
    await expect(page.locator('.cxc-verdict')).toContainText(/assessed risk|withheld|higher-risk/);
    // Side-by-side table has the expected indicator rows.
    await expect(page.locator('.cxc-grid')).toContainText('RegActions risk score');
    await expect(page.locator('.cxc-grid')).toContainText('FATF status');
    await expect(page.locator('.cxc-grid')).toContainText('BO register');
    // Both full-report links present.
    await expect(page.locator('.cxc-reportlink[href="/countries/panama"]')).toBeVisible();
    await expect(page.locator('.cxc-reportlink[href="/countries/united-states"]')).toBeVisible();
    await page.screenshot({ path: '/tmp/d2_compare_curated.png', fullPage: true });
  });

  test('renders an un-prerendered pair via client navigation', async ({ page }) => {
    // Kenya-vs-Nigeria is a valid pair; whether or not it is in the curated set,
    // the React route must render it client-side.
    await page.goto('/countries/compare/kenya-vs-nigeria');
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Kenya');
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Nigeria');
    await expect(page.locator('.cxc-grid')).toBeVisible();
    await page.screenshot({ path: '/tmp/d2_compare_uncurated.png', fullPage: true });
  });

  test('canonicalises b-vs-a to a-vs-b', async ({ page }) => {
    // united-states-vs-panama should redirect to panama-vs-united-states.
    await page.goto('/countries/compare/united-states-vs-panama');
    await expect(page).toHaveURL(/\/countries\/compare\/panama-vs-united-states$/);
  });

  test('peer-card "Compare ->" link navigates to a compare page', async ({ page }) => {
    await page.goto('/countries/malta');
    // The peer list "Compare ->" links are revealed on hover via CSS. Hover the
    // owning row to reveal, then click. A curated Compare link always exists in
    // the peer card.
    await page.getByText('Sources, changes and comparisons', { exact: true }).click();
    const firstPeerRow = page.locator('.cx-peerc__list > li').filter({ has: page.locator('.cx-peer__compare') }).first();
    await firstPeerRow.scrollIntoViewIfNeeded();
    await firstPeerRow.hover();
    const compareLink = firstPeerRow.locator('.cx-peer__compare');
    await expect(compareLink).toBeVisible();
    await compareLink.click();
    await expect(page).toHaveURL(/\/countries\/compare\/[a-z-]+-vs-[a-z-]+$/);
    await expect(page.locator('.cxc-grid')).toBeVisible();
    await page.screenshot({ path: '/tmp/d2_peer_compare_nav.png', fullPage: true });
  });
});

test.describe('Country page item-14 signals + height', () => {
  test('shows the FATF mutual-evaluation line and BO-register line', async ({ page }) => {
    await page.goto('/countries/malta');
    await page.getByText('Full analysis and evidence', { exact: true }).click();
    await expect(page.locator('.cx-regf')).toContainText(/Last mutual evaluation: \d{4}/);
    await expect(page.locator('.cx-regf')).toContainText(/BO register/);
    await page.screenshot({ path: '/tmp/d2_country_signals.png', fullPage: true });
  });

  test('onboarding comes first and the rating and detailed guidance open on request', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    for (const slug of ['united-states', 'lebanon']) {
      await page.goto(`/countries/${slug}`);
      const answers = page.getByRole('region', { name: 'Key answer' });
      await expect(answers).toBeInViewport({ ratio: 1 });
      await expect(answers).toContainText('What to check');
      await expect(answers).not.toContainText('/ 10');
      const rating = page.getByRole('button', { name: 'View risk rating' });
      await expect(page.locator('#cx-sec-score')).toBeHidden();
      await rating.click();
      await expect(page.getByRole('dialog')).toContainText('How the score is calculated');
      await page.keyboard.press('Escape');
      await expect(rating).toBeFocused();
      await page.getByText('Onboarding checks and crime risks', { exact: true }).click();
      for (const id of ['cx-sec-consider', 'cx-sec-treatment']) {
        await expect(page.locator(`#${id} .cx-card`).first()).toBeVisible();
      }
      await page.getByText('Sources, changes and comparisons', { exact: true }).click();
      await expect(page.locator('.cx-srcs')).toBeVisible();
      await expect(page.getByRole('button', { name: 'Watch', exact: true })).toBeVisible();
    }
  });
});

test('comparison fits a phone without sideways scrolling', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/countries/compare/afghanistan-vs-north-korea');
  await expect(page.locator('.cxc-grid')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});

test('on a phone the answers come before the local register', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/countries/british-virgin-islands');
  await expect(page.getByRole('region', { name: 'Key answer' })).toBeInViewport({ ratio: 1 });
});

test.describe('Email me when this changes', () => {
  for (const [path, promise] of [
    ['/countries/lebanon', "only when Lebanon's FATF status"],
    ['/countries/compare/afghanistan-vs-north-korea', "only when either country's FATF status"],
    ['/regulators/fca', 'only when RegActions records new FCA enforcement actions'],
  ]) {
    test(`${path} asks for an email and says to check the inbox`, async ({ page }) => {
      const sent: unknown[] = [];
      await page.route('**/api/monitors/subscribe', async (route) => {
        sent.push(route.request().postDataJSON());
        await route.fulfill({ json: { success: true } });
      });
      await page.route('**/api/site/unified/search**', (route) => route.fulfill({ json: { results: [], pagination: { total: 0, limit: 100, offset: 0 } } }));
      await page.goto(path);
      const card = page.locator('#email-me');
      await expect(card).toContainText(promise);
      await card.getByLabel('Email address').fill('reader@example.com');
      await card.getByRole('button', { name: 'Email me' }).click();
      await expect(card.getByRole('status')).toContainText('Check your inbox');
      await expect(card).not.toContainText('Watching');
      expect(sent).toEqual([{ kind: 'page_watch', email: 'reader@example.com', scope: { path } }]);
    });
  }
});
