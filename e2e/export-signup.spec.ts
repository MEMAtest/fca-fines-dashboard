import { expect, test, type Page } from "@playwright/test";

const email = "alex@example.test";

/** Stands in for /api/account/*: no database and no email. */
async function mockAccount(page: Page, signedIn = false) {
  const state = { signedIn, exports: 0 };
  await page.route("**/api/account/**", async (route) => {
    const path = new URL(route.request().url()).pathname.replace("/api/account/", "");
    const body = route.request().postDataJSON() ?? {};
    const reply = (json: object, status = 200) => route.fulfill({ status, json });
    if (path === "start") return reply({ ok: true });
    if (path === "verify") {
      if (!body.name) return reply({ ok: true, needsDetails: true });
      state.signedIn = true;
      return reply({ ok: true, signedIn: true, email });
    }
    if (path === "export") {
      if (!state.signedIn) return reply({ error: "sign_up_required" }, 401);
      state.exports += 1;
      return reply({ ok: true, email });
    }
    if (path === "session") return reply(state.signedIn ? { signedIn: true, email } : { signedIn: false });
    state.signedIn = false;
    return reply({ ok: true });
  });
  return state;
}

const exportButton = (page: Page) => page.getByRole("button", { name: "Download report" });

test.describe("sign-up before export", () => {
  test("signed out: the dialog leads to a download without pressing Export again", async ({ page }) => {
    const state = await mockAccount(page);
    await page.goto("/countries/fatf-grey-list");
    await exportButton(page).click();
    const dialog = page.getByRole("dialog", { name: "Sign up to export" });
    await dialog.getByLabel("Email").fill(email);
    await dialog.getByRole("button", { name: "Email me a code" }).click();
    await page.getByLabel("6-digit code").fill("123 456");
    await page.getByRole("button", { name: "Continue" }).click();
    await page.getByLabel("Your name").fill("Alex Example");
    await page.getByLabel("Organisation").fill("Example Ltd");
    const download = page.waitForEvent("download");
    await page.getByRole("button", { name: "Download my file" }).click();
    expect((await download).suggestedFilename()).toMatch(/^fatf-monitoring-.*\.csv$/);
    await expect(page.getByRole("dialog")).toHaveCount(0);
    expect(state.exports).toBe(1);
    await expect(page.locator(".site-footer")).toContainText(`Signed in as ${email}`);
  });

  test("signed in: the file downloads at once", async ({ page }) => {
    await mockAccount(page, true);
    await page.goto("/countries/fatf-grey-list");
    const download = page.waitForEvent("download");
    await exportButton(page).click();
    await download;
    await expect(page.getByRole("dialog")).toHaveCount(0);
  });

  test("closing the dialog makes no file", async ({ page }) => {
    await mockAccount(page);
    let downloads = 0;
    page.on("download", () => { downloads += 1; });
    await page.goto("/countries/fatf-grey-list");
    await exportButton(page).click();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await page.waitForTimeout(500);
    expect(downloads).toBe(0);
  });
});
