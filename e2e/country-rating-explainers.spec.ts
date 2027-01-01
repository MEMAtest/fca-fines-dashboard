import { expect, test } from "@playwright/test";

test.describe("Country Hub Why this rating expandable explanations", () => {
  test("Seychelles renders all 4 rating rows collapsed by default and expands plain-English breakdowns on click", async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on("pageerror", (e) => pageErrors.push(e.message));

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/countries/seychelles", { waitUntil: "networkidle" });

    const rows = page.locator("details.cv-pillar-details");
    await expect(rows).toHaveCount(4);

    // All 4 rows start collapsed by default (clean overview, no preview lines)
    for (let i = 0; i < 4; i++) {
      await expect(rows.nth(i)).not.toHaveAttribute("open", "");
    }

    // Click AML/CFT effectiveness (9.7 / 10)
    const eff = page.locator('details.cv-pillar-details[data-pillar="effectiveness"]');
    await eff.locator("summary").click();
    await expect(eff).toHaveAttribute("open", "");
    await expect(eff.locator(".cv-pillar-panel")).toContainText(
      "Seychelles scored Low on 10 of 11 FATF real-world effectiveness tests",
    );
    await expect(eff.locator(".cv-pillar-panel")).toContainText("What this means:");
    await expect(eff.locator(".cv-pillar-panel")).toContainText(/\d+% weight · adds \d+\.\d pts/);

    // Click Technical compliance (2.3 / 10) while effectiveness stays open for side-by-side comparison
    const tech = page.locator('details.cv-pillar-details[data-pillar="safeguards"]');
    await tech.locator("summary").click();
    await expect(tech).toHaveAttribute("open", "");
    await expect(eff).toHaveAttribute("open", "");
    await expect(tech.locator(".cv-pillar-panel")).toContainText(
      "Meets 38 of 40 FATF written-law standards",
    );
    await expect(tech.locator(".cv-pillar-panel")).toContainText("Terrorism sanctions (R6)");
    await expect(tech.locator(".cv-pillar-panel")).toContainText("Proliferation sanctions (R7)");

    // Click Governance and Political stability rows as well
    const gov = page.locator('details.cv-pillar-details[data-pillar="governance"]');
    await gov.locator("summary").click();
    await expect(gov.locator(".cv-pillar-panel")).toContainText("Regulatory quality");

    const stab = page.locator('details.cv-pillar-details[data-pillar="stability"]');
    await stab.locator("summary").click();
    await expect(stab.locator(".cv-pillar-panel")).toContainText("86.1 out of 100");

    // Verify deep-link button inside dropdown opens the full assessment dialog
    await eff.getByRole("button", { name: /View all 11 outcomes/i }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    await expect(dialog).toContainText("AML/CFT effectiveness: 9.7 out of 10");
    await page.keyboard.press("Escape");

    // Zero em-dashes in all expanded rating explanations
    const pillarsText = await page.locator(".cv-pillars").innerText();
    expect(pillarsText).not.toContain("\u2014");

    // Mobile 390x844 zero horizontal overflow when expanded
    await page.setViewportSize({ width: 390, height: 844 });
    await expect
      .poll(() =>
        page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1),
      )
      .toBe(true);

    expect(pageErrors).toEqual([]);
  });

  test("Seychelles Evidence tab displays official logos for all 3 Seychelles regulators", async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on("pageerror", (e) => pageErrors.push(e.message));

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/countries/seychelles?tab=evidence", { waitUntil: "networkidle" });

    // Regulators and context sidebar shows official marks for first 2 Seychelles regulators
    const sidebarImgs = page.locator(".cv-context img.authority-mark__img");
    await expect(sidebarImgs).toHaveCount(2);
    for (let i = 0; i < 2; i++) {
      const loaded = await sidebarImgs
        .nth(i)
        .evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0);
      expect(loaded).toBe(true);
    }

    // Switch to Regulators sub-tab and verify all 3 Seychelles official regulator logos load
    await page.getByRole("tab", { name: "Regulators" }).click();
    const regImgs = page.locator(".cv-authorities img.authority-mark__img");
    await expect(regImgs).toHaveCount(3);
    for (let i = 0; i < 3; i++) {
      const loaded = await regImgs
        .nth(i)
        .evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0);
      expect(loaded).toBe(true);
    }

    // Verify all 7 Evidence sub-tabs (including Enforcement) fit inside container without right-edge clipping
    const tabsBox = await page.getByRole("tablist", { name: "Kinds of evidence" }).boundingBox();
    const enfTabBox = await page.getByRole("tab", { name: "Enforcement" }).boundingBox();
    expect(tabsBox).not.toBeNull();
    expect(enfTabBox).not.toBeNull();
    expect(enfTabBox!.x + enfTabBox!.width).toBeLessThanOrEqual(tabsBox!.x + tabsBox!.width + 2);

    // Verify CountryFinder dropdown expands cleanly to show full country names (no "Uni..." cutoff)
    const finderInput = page.locator("#cp-finder-input");
    await finderInput.fill("unit");
    const resultsList = page.locator("#cp-finder-results");
    await expect(resultsList).toBeVisible();
    const listBox = await resultsList.boundingBox();
    expect(listBox).not.toBeNull();
    expect(listBox!.width).toBeGreaterThanOrEqual(360);
    const uaeTruncated = await resultsList
      .locator("strong", { hasText: "United Arab Emirates" })
      .evaluate((el) => el.scrollWidth > el.clientWidth + 1);
    expect(uaeTruncated).toBe(false);

    expect(pageErrors).toEqual([]);
  });

  test("Enforcement Explorer (/search) filter selects align cleanly on one row without clipping", async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on("pageerror", (e) => pageErrors.push(e.message));

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/search", { waitUntil: "networkidle" });

    // Country & Year filter selects must have appearance: none and adequate width without clipping
    const selectStats = await page.evaluate(() =>
      Array.from(document.querySelectorAll(".explorer-filters__row .px-select")).map((el) => {
        const sel = el.querySelector("select");
        const box = el.getBoundingClientRect();
        const sBox = sel?.getBoundingClientRect();
        const cs = sel ? getComputedStyle(sel) : null;
        return {
          label: el.querySelector("span")?.textContent?.trim(),
          boxTop: Math.round(box.top),
          selWidth: sBox ? Math.round(sBox.width) : 0,
          appearance: cs?.appearance,
        };
      }),
    );

    expect(selectStats.length).toBeGreaterThanOrEqual(2);
    const countryStat = selectStats.find((s) => s.label === "Country");
    const yearStat = selectStats.find((s) => s.label === "Year");
    expect(countryStat).toBeDefined();
    expect(yearStat).toBeDefined();
    expect(countryStat!.appearance).toBe("none");
    expect(yearStat!.appearance).toBe("none");
    expect(countryStat!.selWidth).toBeGreaterThanOrEqual(80);
    // Country and Year sit on the same horizontal filter row at 1440px
    expect(Math.abs(countryStat!.boxTop - yearStat!.boxTop)).toBeLessThanOrEqual(4);

    expect(pageErrors).toEqual([]);
  });
});
