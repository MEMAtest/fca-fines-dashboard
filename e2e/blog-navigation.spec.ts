import { test, expect } from '@playwright/test';

test.describe('Blog Navigation', () => {
  test.describe('Analysis Listing Page', () => {
    test('should render the analysis page with its filters', async ({ page }) => {
      await page.goto('/blog');

      await expect(page.locator('h1')).toContainText('Regulatory enforcement analysis');
      for (const name of ['Topic', 'Regulator', 'Type']) {
        await expect(page.getByRole('combobox', { name: new RegExp(name) })).toBeVisible();
      }
      await expect(page.getByRole('searchbox')).toBeVisible();
      await expect(page.getByRole('heading', { name: 'Moving now' })).toBeVisible();
      await expect(page.getByRole('heading', { name: 'Explore by topic' })).toBeVisible();
    });

    test('should show the latest article with its own chart, then cards with metadata', async ({ page }) => {
      await page.goto('/blog');

      const featured = page.locator('.an-featured');
      await expect(featured.locator('h2')).toBeVisible();
      await expect(featured.getByRole('img')).toBeVisible();
      await expect(page.locator('.an-next')).toHaveCount(3);

      const cards = page.locator('.an-card');
      await expect(cards).toHaveCount(12);
      await expect(cards.first().locator('h3')).not.toBeEmpty();
      await expect(cards.first().locator('.an-card__summary')).not.toBeEmpty();
      await page.getByRole('button', { name: /Show more/ }).click();
      await expect(page).toHaveURL(/page=2/);
      await expect(cards).toHaveCount(24);
    });

    test('should keep month links working', async ({ page }) => {
      await page.goto('/blog?month=2026-07');

      await expect(page.getByRole('button', { name: 'Remove filter Jul 2026' })).toBeVisible();
      await expect(page.locator('.an-featured')).toHaveCount(0);
      await expect(page.locator('.an-card').first()).toBeVisible();
    });

    test('should display yearly review cards', async ({ page }) => {
      await page.goto('/blog');

      await expect(page.locator('h2').filter({ hasText: /FCA fines by year/ })).toBeVisible();
      const first = page.locator('.yearly-card').first();
      await expect(first.locator('.yearly-card-year')).toBeVisible();
      await expect(first.locator('.yearly-card-stats')).toBeVisible();
    });

    test('should navigate to the latest article', async ({ page }) => {
      await page.goto('/blog');

      await Promise.all([
        page.waitForURL(/\/blog\/[^/]+$/),
        page.getByRole('link', { name: 'Read the analysis' }).click(),
      ]);
      await expect(page.locator('h1.blog-post-title')).toBeVisible();
    });

    test('should navigate to yearly article when yearly card is clicked', async ({ page }) => {
      await page.goto('/blog');

      await Promise.all([
        page.waitForURL(/\/blog\/fca-fines-\d{4}-annual-review$/),
        page.locator('.yearly-card').first().click(),
      ]);

      await expect(page.locator('h1.blog-post-title')).toBeVisible();
      await expect(page.locator('.blog-card-category')).toContainText('Annual Analysis');
    });
  });

  test.describe('Direct Article URL Access', () => {
    test('should load blog article directly via URL', async ({ page }) => {
      await page.goto('/blog/fca-fines-2025-complete-list');

      // Should load article directly (full page, not modal)
      await expect(page.locator('h1.blog-post-title')).toBeVisible();

      // Back button should work
      await page.locator('a.blog-post-back').click();
      await expect(page).toHaveURL('/blog');
    });

    test('should load yearly article directly via URL', async ({ page }) => {
      await page.goto('/blog/fca-fines-2024-annual-review');

      // Should load article directly
      await expect(page.locator('h1.blog-post-title')).toBeVisible();
      await expect(page.locator('.blog-card-category')).toContainText('Annual Analysis');
    });

    test('should navigate from article to data hub via CTA button', async ({ page }) => {
      await page.goto('/blog/20-biggest-fca-fines-of-all-time');

      // Wait for article to render
      await expect(page.locator('h1.blog-post-title')).toBeVisible();

      // Click "Explore RegActions Data Hub" button
      await page.locator('.blog-cta-button').click();

      // Should navigate to the canonical public data hub
      await expect(page).toHaveURL('/regulators');
    });

    test('should redirect singular payments article slug to canonical plural slug', async ({ page }) => {
      await page.goto('/blog/payments-firm-fca-aml-enforcement');

      await expect(page).toHaveURL('/blog/payments-firms-fca-aml-enforcement');
      await expect(page.locator('h1.blog-post-title')).toContainText(
        "FCA Payments Enforcement: Why It's Permissions, Not Fines",
      );
    });
  });

  test.describe('Blog Data Import from Shared Module', () => {
    test('should render all 13 yearly articles from shared data module', async ({ page }) => {
      await page.goto('/blog');

      // Wait for yearly cards to render
      await expect(page.locator('.yearly-card').first()).toBeVisible();

      // Should have exactly 13 yearly review cards (2013-2025)
      const yearlyCards = page.locator('.yearly-card');
      const count = await yearlyCards.count();
      expect(count).toBe(13);

      // All cards should have valid content
      for (let i = 0; i < Math.min(count, 5); i++) {
        const card = yearlyCards.nth(i);
        await expect(card.locator('.yearly-card-year')).not.toBeEmpty();
      }
    });
  });

  test.describe('Topic pathways', () => {
    test('should expose topic pathways for retention and SEO journeys', async ({ page }) => {
      await page.goto('/blog');

      const pathways = page.locator('.an-pathways');
      await expect(pathways).toBeVisible();
      await expect(pathways.locator('h2')).toContainText(
        'Explore enforcement themes by use case',
      );
      await expect(pathways.locator('.insights-pathway-card')).toHaveCount(5);

      await expect(
        pathways.getByRole('link', { name: /FCA fines 2026 cluster/i }),
      ).toHaveAttribute('href', '/topics/fca-fines-2026');
      await expect(
        pathways.getByRole('link', { name: /AML enforcement cluster/i }),
      ).toHaveAttribute('href', '/topics/aml-enforcement');
      await expect(
        pathways.getByRole('link', { name: /Market abuse cluster/i }),
      ).toHaveAttribute('href', '/topics/market-abuse-enforcement');
      await expect(
        pathways.getByRole('link', { name: /Create board pack/i }),
      ).toHaveAttribute('href', '/board-pack');
      await expect(
        pathways.getByRole('link', { name: /MEMA compliance support/i }),
      ).toHaveAttribute('href', 'https://memaconsultants.com');
    });
  });
});
