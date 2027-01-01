import { expect, test } from "@playwright/test";

test.describe("Country Hub, Regulator Logos, and Core Workspace Live E2E", () => {
  test("Seychelles overview keeps desktop nav open at 1280px+, aligns scale bands, expands plain-English rating rows, and opens clean Assessment modal", async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on("pageerror", (e) => pageErrors.push(e.message));

    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto("/countries/seychelles", { waitUntil: "networkidle" });

    // Desktop top nav must stay visible at standard 1280px laptop width and remain open after scrolling
    await expect(page.locator(".site-header__nav")).toBeVisible();
    await expect(page.locator(".site-header__hamburger")).toBeHidden();
    await page.evaluate(() => window.scrollTo(0, 600));
    await page.evaluate(() => window.scrollTo(0, 0));
    await expect(page.locator(".site-header__nav")).toBeVisible();

    await page.setViewportSize({ width: 1440, height: 900 });
    await expect(page.locator(".site-header__nav")).toBeVisible();

    // Country Risk scale ranges (including "3.8 to 4.9") must stay on one line with aligned band labels
    const scaleMetrics = await page.evaluate(() =>
      Array.from(document.querySelectorAll(".cv-scale__track > span")).map((sp) => {
        const b = sp.querySelector("b");
        const sm = sp.querySelector("small");
        return {
          text: b?.textContent?.trim(),
          bHeight: b ? Math.round(b.getBoundingClientRect().height) : 0,
          smTop: sm ? Math.round(sm.getBoundingClientRect().top) : 0,
        };
      }),
    );
    expect(scaleMetrics).toHaveLength(4);
    for (const seg of scaleMetrics) {
      expect(seg.bHeight).toBeLessThanOrEqual(24);
      expect(Math.abs(seg.smTop - scaleMetrics[0].smTop)).toBeLessThanOrEqual(2);
    }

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

    // Verify deep-link button inside dropdown opens the full assessment dialog cleanly
    await eff.getByRole("button", { name: /View all 11 outcomes/i }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    await expect(dialog).toContainText("AML/CFT effectiveness: 9.7 out of 10");
    await expect(dialog.locator(".cv-ratings-count")).toContainText("11 ratings");

    // Assessment <select> must be cleanly sized (40px) and all 11 outcomes (IO1..IO11) present and reachable
    const selectBox = await dialog.locator(".cv-pick select").boundingBox();
    expect(selectBox).not.toBeNull();
    expect(selectBox!.height).toBeLessThanOrEqual(44);
    await expect(dialog.locator(".cv-ratings li")).toHaveCount(11);
    await expect(dialog.locator(".cv-ratings")).toContainText("IO11");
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

  test("Seychelles Evidence tab displays official logos for all 3 regulators, unclipped sub-tabs, and wide CountryFinder", async ({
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
      await expect
        .poll(() =>
          sidebarImgs
            .nth(i)
            .evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0),
        )
        .toBe(true);
    }

    // Switch to Regulators sub-tab and verify all 3 Seychelles official regulator logos load
    await page.getByRole("tab", { name: "Regulators" }).click();
    const regImgs = page.locator(".cv-authorities img.authority-mark__img");
    await expect(regImgs).toHaveCount(3);
    for (let i = 0; i < 3; i++) {
      await expect
        .poll(() =>
          regImgs
            .nth(i)
            .evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0),
        )
        .toBe(true);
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

  test("Cross-country live coverage: Switzerland FINMA logo and Iran ICRG fallback", async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on("pageerror", (e) => pageErrors.push(e.message));

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/countries/switzerland?tab=evidence", {
      waitUntil: "networkidle",
    });
    await page.getByRole("tab", { name: "Regulators" }).click();

    const switzerlandImgs = page.locator(".cv-authorities .authority-mark__logo img");
    await expect(switzerlandImgs.first()).toBeVisible();
    await expect
      .poll(() =>
        switzerlandImgs
          .first()
          .evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0),
      )
      .toBe(true);

    // Iran: ICRG / missing-FATF fallback explains status clearly without em-dashes
    await page.goto("/countries/iran", { waitUntil: "networkidle" });
    const iranRows = page.locator("details.cv-pillar-details");
    const count = await iranRows.count();
    expect(count).toBeGreaterThanOrEqual(3);
    await iranRows.first().locator("summary").click();
    await expect(iranRows.first().locator(".cv-pillar-panel")).toContainText("What this means:");
    const iranText = await page.locator(".cv-pillars").innerText();
    expect(iranText).not.toContain("\u2014");

    expect(pageErrors).toEqual([]);
  });

  test("Enforcement Explorer (/search?year=2024) loads live cases and aligns filter selects cleanly", async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on("pageerror", (e) => pageErrors.push(e.message));

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/search?year=2024", { waitUntil: "networkidle" });

    // Live cases load cleanly (never stuck in error state)
    await expect(page.getByText("We could not load these cases")).toHaveCount(0);
    await expect(page.locator("main")).toContainText(/cases|actions|records/i);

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
    expect(Math.abs(countryStat!.boxTop - yearStat!.boxTop)).toBeLessThanOrEqual(4);

    // Sort by select uses custom appearance: none chevron matching filter row
    const sortAppearance = await page
      .locator(".explorer-toolbar select")
      .evaluate((el) => getComputedStyle(el).appearance);
    expect(sortAppearance).toBe("none");

    // Natural-language query "fines in 2023" returns real 2023 monetary fines (never 0 results)
    await page.goto("/search?q=fines%20in%202023", { waitUntil: "networkidle" });
    await expect(page.getByText("No actions match these filters")).toHaveCount(0);
    await expect(page.locator(".explorer-summary__count strong")).not.toContainText(/^0 results$/);
    await expect(page.locator(".explorer-summary__count")).toContainText("2023 (from search)");
    await expect(page.locator(".explorer-summary__count")).toContainText("Fines only");
    await expect(page.locator('.explorer-filters__row .px-select', { hasText: "Year" }).locator("select")).toHaveValue("2023");
    await expect(page.locator(".explorer-row").first()).toBeVisible();

    expect(pageErrors).toEqual([]);
  });

  test("Regulatory Fines Database (/fines) loads live totals with untruncated Year filter and no orphan info icons at 1280px and 1440px", async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on("pageerror", (e) => pageErrors.push(e.message));

    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto("/fines", { waitUntil: "networkidle" });

    await expect(page.getByText("Unable to load regulatory data")).toHaveCount(0);
    await expect(page.locator(".px-stats")).toBeVisible();

    // Check Year filter value "Last 12 months" is NOT truncated and info icons never orphan on line 2
    for (const vw of [1280, 1440]) {
      await page.setViewportSize({ width: vw, height: 850 });
      await expect(page.locator(".site-header__nav")).toBeVisible();

      const layout = await page.evaluate(() => {
        const yearPicker = Array.from(
          document.querySelectorAll(".workspace-filterbar .scope-picker"),
        ).find((el) => el.querySelector(":scope > span")?.textContent?.trim() === "Year");
        const valSpan = yearPicker?.querySelector(":scope > button span");
        const statChecks = Array.from(document.querySelectorAll(".px-stats dt")).map((dt) => {
          const info = dt.querySelector(".px-info");
          if (!info) return { hasInfo: false, orphaned: false };
          const dtRect = dt.getBoundingClientRect();
          const infoRect = info.getBoundingClientRect();
          return {
            hasInfo: true,
            orphaned: infoRect.left - dtRect.left < 16 && infoRect.top > dtRect.top + 10,
          };
        });
        return {
          yearText: valSpan?.textContent?.trim(),
          yearTruncated: valSpan ? valSpan.scrollWidth > valSpan.clientWidth + 1 : true,
          statChecks,
        };
      });

      expect(layout.yearText).toBe("Last 12 months");
      expect(layout.yearTruncated).toBe(false);
      for (const s of layout.statChecks) {
        expect(s.orphaned).toBe(false);
      }
    }

    expect(pageErrors).toEqual([]);
  });
});
