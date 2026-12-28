import { expect, test, type Page } from '@playwright/test';

const PARTS = ['Executive takeaway', 'The evidence', 'Why it matters', 'What to consider', 'Explore further'];

async function openArticle(page: Page, slug: string) {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto(`/blog/${slug}`);
  await expect(page.locator('h1.ap-title')).toBeVisible();
  return errors;
}

test.describe('Research articles', () => {
  const slugs = [
    '20-biggest-fca-fines-of-all-time', 'fca-fines-database-how-to-search', 'fca-enforcement-trends-2013-2025',
    'fca-fines-november-2026', 'regulatory-roundup-september-2026', 'aml-kyc-enforcement-trends',
    'bafin-fines-enforcement-guide', 'fca-fines-2025-annual-review', 'fca-fines-2013-annual-review',
    'fatf-grey-list-exits-october-2026-country-risk', 'monzo-fca-fine-financial-crime-controls-case-study',
  ];
  for (const slug of slugs) {
    test(`${slug} has the five parts, one heading and no italics`, async ({ page }) => {
      const errors = await openArticle(page, slug);
      await expect(page.locator('h1')).toHaveCount(1);
      const contents = page.getByRole('navigation', { name: 'In this article' });
      for (const part of PARTS) {
        const link = contents.getByRole('link', { name: part });
        const target = await link.getAttribute('href');
        await expect(page.locator(target!)).toHaveCount(1);
      }
      expect(await page.locator('.ap *').evaluateAll((all) => all.filter((item) => getComputedStyle(item).fontStyle === 'italic').length)).toBe(0);
      expect(errors).toEqual([]);
    });
  }

  test('a contents link brings its part into view below the site header', async ({ page }) => {
    await openArticle(page, 'fca-fines-november-2026');
    await page.getByRole('navigation', { name: 'In this article' }).getByRole('link', { name: 'Why it matters' }).click();
    const heading = page.locator('#why-it-matters h2');
    await expect(heading).toBeInViewport();
    const [headerBottom, top] = await Promise.all([page.locator('header').first().evaluate((item) => item.getBoundingClientRect().bottom), heading.evaluate((item) => item.getBoundingClientRect().top)]);
    expect(top).toBeGreaterThanOrEqual(headerBottom - 1);
  });

  test('the monthly review compares the month with the rest, by regulator, size and subject', async ({ page }) => {
    await openArticle(page, 'fca-fines-november-2026');
    await expect(page.locator('.an-column.is-highlight')).toHaveCount(1);
    await expect(page.locator('.ap-exhibit')).toHaveCount(4);
    await page.getByText('See the figures').first().click();
    await expect(page.locator('.ap-figures table').first()).toBeVisible();
  });

  test('the country analysis plots each driver and links to each report', async ({ page }) => {
    await openArticle(page, 'fatf-grey-list-exits-october-2026-country-risk');
    await expect(page.locator('.ap-drivers li')).toHaveCount(4);
    await expect(page.locator('.ap-countries a')).toHaveCount(4);
    await expect(page.locator('.ap-countries a').first()).toHaveAttribute('href', /^\/countries\//);
  });

  test('the case study shows where controls failed and links to the notice', async ({ page }) => {
    await openArticle(page, 'monzo-fca-fine-financial-crime-controls-case-study');
    await expect(page.locator('.ap-journey li')).toHaveCount(5);
    await expect(page.locator('.ap-timeline li')).not.toHaveCount(0);
    await expect(page.locator('.ap a[href*="fca.org.uk/publication/final-notices/monzo"]').first()).toBeVisible();
  });

  test('checks stay ticked after a reload', async ({ page }) => {
    await openArticle(page, 'fca-fines-november-2026');
    await page.getByRole('checkbox').first().check();
    await page.reload();
    await expect(page.getByRole('checkbox').first()).toBeChecked();
  });

  test('an unknown article says so and leads back to Research', async ({ page }) => {
    await page.goto('/blog/no-such-article');
    await expect(page.getByRole('heading', { level: 1, name: 'Article not found' })).toBeVisible();
    await page.getByRole('link', { name: 'Browse all research' }).click();
    await expect(page).toHaveURL('/blog');
  });

  test('the retired Enforcement Briefing address opens Research', async ({ page }) => {
    await page.goto('/intelligence');
    await expect(page).toHaveURL('/blog');
    await expect(page.getByRole('link', { name: 'Enforcement Briefing' })).toHaveCount(0);
  });
});
