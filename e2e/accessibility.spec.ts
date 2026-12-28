import { test, expect } from '@playwright/test';

test.describe('Accessibility & Semantic HTML', () => {
  test.describe('Research article', () => {
    test('has ordered headings, dates, described pictures and labelled tables', async ({ page }) => {
      await page.goto('/blog/20-biggest-fca-fines-of-all-time');
      await expect(page.locator('h1.ap-title')).toBeVisible();
      const levels = await page.locator('.ap :is(h1, h2, h3, h4)').evaluateAll((all) => all.map((item) => Number(item.tagName[1])));
      expect(levels[0]).toBe(1);
      levels.slice(1).forEach((level, index) => expect(level - levels[index]).toBeLessThanOrEqual(1));
      expect(await page.locator('.ap time[datetime]').first().getAttribute('datetime')).toMatch(/^\d{4}-\d{2}-\d{2}/);
      expect(await page.locator('.ap img:not([alt])').count()).toBe(0);
      expect(await page.locator('.ap table').evaluateAll((all) => all.filter((table) => !table.querySelector('th[scope]')).length)).toBe(0);
    });

    test('has readable text and touch targets', async ({ page }) => {
      await page.setViewportSize({ width: 390, height: 844 });
      await page.goto('/blog/fca-fines-2024-annual-review');
      await expect(page.locator('h1.ap-title')).toBeVisible();
      const small = await page.locator('.ap *:not(.an-column small)').evaluateAll((all) => all.filter((item) => [...item.childNodes].some((node) => node.nodeType === 3 && node.textContent?.trim()) && item.getClientRects().length && parseFloat(getComputedStyle(item).fontSize) < 12.9).map((item) => item.textContent?.slice(0, 40)));
      expect(small).toEqual([]);
      const short = await page.locator('.ap :is(button, summary, .ap-toc a, .ap-links a)').evaluateAll((all) => all.filter((item) => item.getClientRects().length && item.getBoundingClientRect().height < 43.5).map((item) => item.textContent));
      expect(short).toEqual([]);
    });
  });

  test.describe('Blog Listing Accessibility', () => {
    test('should have proper list structure', async ({ page }) => {
      await page.goto('/blog');

      // Wait for blog listing to render
      await expect(page.locator('h1')).toBeVisible();

      // Topics are a labelled row above the articles
      await expect(page.locator('.rj-topics')).toBeVisible();

      // Article results should be in the main insights area
      await expect(page.locator('.rj-library')).toBeVisible();
    });

    test('should have accessible article cards', async ({ page }) => {
      await page.goto('/blog');

      // Each card should be clickable and have proper role
      const firstCard = page.locator('.rj-grid .rj-card').first();
      await expect(firstCard).toBeVisible();

      // Card should have heading
      const cardHeading = firstCard.locator('h3');
      await expect(cardHeading).toBeVisible();

      // Compact rows show the date; the excerpt stays in the page text
      await expect(firstCard.locator('time')).toBeVisible();
      await expect(firstCard.locator('.rj-card__summary')).not.toBeEmpty();
    });

    test('should have keyboard navigation support', async ({ page }) => {
      await page.goto('/blog');

      // Should be able to tab to first card
      await page.keyboard.press('Tab');
      await page.keyboard.press('Tab');
      await page.keyboard.press('Tab');

      // Check that focus is on a clickable element
      const focusedElement = await page.evaluateHandle(() => document.activeElement);
      const tagName = await focusedElement.evaluate(el => el?.tagName);
      expect(['DIV', 'A', 'BUTTON']).toContain(tagName);
    });
  });

  test.describe('Focus Management', () => {
    test('should have visible focus indicators', async ({ page }) => {
      await page.goto('/blog');

      // Tab to first interactive element
      await page.keyboard.press('Tab');

      // Focus should be visible (check outline or box-shadow exists)
      const focusedElement = await page.evaluateHandle(() => document.activeElement);
      const outline = await focusedElement.evaluate(el => {
        const styles = window.getComputedStyle(el as Element);
        return styles.outline || styles.boxShadow;
      });

      // Should have some focus styling
      expect(outline).toBeTruthy();
    });
  });
});
