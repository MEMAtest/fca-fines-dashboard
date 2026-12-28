import { test, expect } from '@playwright/test';

test.describe('Phone navigation', () => {
  test.use({ viewport: { width: 375, height: 667 } });

  test('an old dashboard link opens Fines and keeps its filters', async ({ page }) => {
    await page.goto('/dashboard?year=2024');
    await expect(page).toHaveURL(/\/fines\?.*year=2024/);
    await expect(page.getByRole('heading', { level: 1, name: 'Regulatory Fines Database' })).toBeVisible();
  });

  test('the menu opens and closes with its close button', async ({ page }) => {
    await page.goto('/fines');
    await page.getByRole('button', { name: /Open menu/i }).click();
    const drawer = page.locator('.site-header__mobile-nav');
    await expect(drawer).toBeVisible();
    await page.locator('.site-header__mobile-close').click();
    await expect(drawer).toBeHidden();
    await expect(page.getByRole('button', { name: /Open menu/i })).toBeVisible();
  });

  test('long pages keep their sections in tabs', async ({ page }) => {
    for (const [path, first, other] of [
      ['/fines', 'By month', 'Latest'],
      ['/fines/analytics', 'By year and size', 'Largest fines and firms'],
      ['/regulators', 'Directory', 'Coverage'],
      ['/regulators/fca', 'Trends', 'Cases'],
    ]) {
      await page.goto(path);
      const tabs = page.locator('.view-tabs__list');
      await expect(tabs.getByRole('tab', { name: first, exact: true })).toHaveAttribute('aria-selected', 'true');
      await tabs.getByRole('tab', { name: other, exact: true }).click();
      await expect(page.locator('.view-tabs > [role=tabpanel]:not([hidden])')).toHaveCount(1);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
    }
  });
});
