import { devices, expect, test, type Page } from '@playwright/test';

/**
 * iPhone and iPad, in Safari's engine: each main page fits, says what it is to a
 * screen reader, and works by touch. The country pages carry their own data, so
 * they run on every pull request. The rest need the live record.
 */
const live = Boolean(process.env.PLAYWRIGHT_BASE_URL);
const COUNTRY = ['/countries', '/countries/iran', '/countries/iran?tab=drivers', '/countries/iran?tab=treatment', '/countries/iran?tab=evidence', '/countries/fatf-grey-list'];
const LIVE = ['/', '/fines', '/fines/actions', '/fines/analytics', '/regulators', '/regulators/fca', '/blog', '/search?q=barclays'];

function read(page: Page) {
  return page.evaluate(() => {
    const seen = (item: Element) => {
      const box = item.getBoundingClientRect();
      return box.width > 0 && box.height > 0 && getComputedStyle(item).visibility !== 'hidden';
    };
    const name = (item: Element) => {
      const field = item as HTMLInputElement;
      return [
        item.getAttribute('aria-label'), (item as HTMLElement).innerText, field.title,
        ...(item.getAttribute('aria-labelledby') ?? '').split(' ').map((id) => document.getElementById(id)?.textContent),
        ...[...(field.labels ?? [])].map((label) => label.textContent), item.querySelector('img[alt]')?.getAttribute('alt'),
      ].some((text) => text?.trim());
    };
    const ids = [...document.querySelectorAll('[id]')].map((item) => item.id);
    const levels = [...document.querySelectorAll('h1, h2, h3, h4')].filter(seen).map((item) => Number(item.tagName[1]));
    return {
      overflow: Math.max(0, document.documentElement.scrollWidth - window.innerWidth),
      titles: levels.filter((level) => level === 1).length,
      mains: document.querySelectorAll('main').length,
      repeatedIds: ids.filter((id, at) => ids.indexOf(id) !== at),
      unnamed: [...document.querySelectorAll('button, a[href], select, input:not([type=hidden])')].filter((item) => seen(item) && !name(item)).map((item) => item.outerHTML.slice(0, 140)),
      skippedHeadings: levels.filter((level, at) => at > 0 && level - levels[at - 1] > 1).length,
      tabsWithoutPanel: [...document.querySelectorAll('[role=tab][aria-selected=true][aria-controls]')].filter((tab) => !document.getElementById(tab.getAttribute('aria-controls')!)).map((tab) => tab.textContent),
    };
  });
}

for (const name of ['iPhone 15', 'iPhone SE', 'iPad Mini'] as const) {
  test.describe(name, () => {
    const { defaultBrowserType: _browser, ...device } = devices[name];
    test.use(live ? { ...device, userAgent: `${device.userAgent} RegActionsMonitor/1.0` } : device);

    for (const path of live ? [...COUNTRY, ...LIVE] : COUNTRY) {
      test(`${path} fits and reads properly`, async ({ page }) => {
        const errors: string[] = [];
        page.on('pageerror', (error) => errors.push(error.message));
        await page.goto(path);
        await expect(page.locator('h1').first()).toBeVisible();
        await page.waitForTimeout(live ? 3500 : 1500);
        expect({ ...(await read(page)), errors }).toEqual({ overflow: 0, titles: 1, mains: 1, repeatedIds: [], unnamed: [], skippedHeadings: 0, tabsWithoutPanel: [], errors: [] });
      });
    }

    if (name !== 'iPad Mini') {
      if (live) {
        test('the Explorer shows half a page, then the rest', async ({ page }) => {
          await page.goto('/search');
          const cases = page.getByRole('region', { name: 'Enforcement results' }).getByRole('checkbox');
          await expect(cases).toHaveCount(10);
          await page.getByRole('button', { name: 'Show 10 more on this page' }).tap();
          await expect(cases).toHaveCount(20);
        });
      }

      test('the footer folds and each group opens by touch', async ({ page }) => {
        await page.goto('/countries/iran');
        const group = page.getByRole('navigation', { name: 'Explore RegActions' });
        await expect(group.getByRole('link', { name: 'Regulator data hub' })).toBeHidden();
        await group.getByRole('button', { name: 'Explore' }).tap();
        await expect(group.getByRole('link', { name: 'Regulator data hub' })).toBeVisible();
      });

      test('Home opens the globe in a window', async ({ page }) => {
        await page.goto('/');
        await page.getByRole('button', { name: 'See coverage on the globe' }).tap();
        const dialog = page.getByRole('dialog', { name: 'Coverage on the globe' });
        await expect(dialog.locator('.globe-legend')).toContainText('Upcoming coverage');
        await dialog.getByRole('button', { name: 'Close' }).tap();
        await expect(dialog).toBeHidden();
      });
    }

    test('a checklist works by touch and is kept', async ({ page }) => {
      await page.goto('/countries/iran?tab=treatment');
      await page.getByRole('button', { name: /Verify the company/ }).tap();
      const dialog = page.getByRole('dialog');
      await dialog.getByRole('checkbox').first().tap();
      await dialog.getByRole('button', { name: 'Add to checklist' }).tap();
      await expect(page.locator('.cv-checks')).toContainText(/1 of \d points/);
      await page.getByRole('button', { name: 'Save checklist' }).tap();
      await expect(page.locator('.cv-save [role=status]')).toContainText('Saved on this device');
      await page.reload();
      await expect(page.locator('.cv-checks')).toContainText(/1 of \d points/);
    });

    for (const wait of [0, 8000]) test(`Watch opens the email form on a regulator page${wait ? ' while its records are still loading' : ''}`, async ({ page }) => {
      test.skip(!live, 'needs the live record');
      if (wait) await page.route('**/api/**', async (route) => { await new Promise((done) => setTimeout(done, wait)); await route.continue().catch(() => undefined); });
      await page.goto('/regulators/fca');
      await page.getByRole('button', { name: 'Watch', exact: true }).tap();
      await expect(page.locator('.page-watch').getByLabel('Email address').filter({ visible: true })).toBeInViewport();
    });
  });
}
