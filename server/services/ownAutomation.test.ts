import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { buildProductFunnelEvent } from "../../src/utils/productAnalyticsContract.js";
import { isOwnAutomation, OWN_AUTOMATION_USER_AGENT } from "./ownAutomation.js";

const recordPageview = vi.hoisted(() => vi.fn());
const recordProductFunnelEvent = vi.hoisted(() => vi.fn(async () => ({ recorded: true })));
vi.mock("./analytics.js", () => ({ recordPageview }));
vi.mock("./productFunnel.js", () => ({ recordProductFunnelEvent }));
// The page view handler asks the database which network a visit came from. No database is set where the full
// suite runs (the monthly country update), and asking for one there stopped the view being recorded at all.
vi.mock("../db.js", async (original) => ({ ...(await original<typeof import("../db.js")>()), getSqlClient: () => async () => [] }));

const { default: pageview } = await import("../../api/pageview.js");
const { default: productEvents } = await import("../../api/product-events.js");

const CHROME = "Mozilla/5.0 (Macintosh) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36";
const response = () => {
  const res: any = { setHeader: vi.fn(), end: vi.fn() };
  res.status = vi.fn((code: number) => { res.code = code; return res; });
  res.json = vi.fn(() => res);
  return res;
};
const event = buildProductFunnelEvent("board_pack_downloaded", { archetype: "bank", access: "free" }, "3f2b8a4e-6c1d-4e5f-9a7b-1c2d3e4f5a6b");

describe("our own checks are not visitors", () => {
  beforeEach(() => { recordPageview.mockClear(); recordProductFunnelEvent.mockClear(); });

  it("recognises only our own name", () => {
    expect(isOwnAutomation({ "user-agent": `${CHROME} ${OWN_AUTOMATION_USER_AGENT}` })).toBe(true);
    expect(isOwnAutomation({ "user-agent": CHROME })).toBe(false);
    expect(isOwnAutomation({})).toBe(false);
    expect(isOwnAutomation(undefined)).toBe(false);
  });

  it("records a visitor's page view and leaves ours out", async () => {
    await pageview({ method: "GET", query: { path: "/" }, headers: { "user-agent": CHROME } } as any, response());
    expect(recordPageview).toHaveBeenCalledTimes(1);
    const res = response();
    await pageview({ method: "GET", query: { path: "/" }, headers: { "user-agent": OWN_AUTOMATION_USER_AGENT } } as any, res);
    expect(recordPageview).toHaveBeenCalledTimes(1);
    expect(res.code).toBe(204);
    await pageview({ method: "GET", query: { path: "/" }, headers: { "user-agent": CHROME.replace("Chrome/", "HeadlessChrome/") } } as any, response());
    expect(recordPageview).toHaveBeenCalledTimes(1);
  });

  it("does not load the shared visit counter in a test browser", () => {
    const page = readFileSync("index.html", "utf8");
    const script = [...page.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((match) => match[1]).find((text) => text.includes("ownedAnalytics"))!;
    const loads = (browser: Record<string, unknown>) => {
      const appendChild = vi.fn();
      new Function("navigator", "window", "document", script)(
        browser, { location: { hostname: "regactions.com", pathname: "/" } },
        { createElement: () => ({ dataset: {} }), body: { appendChild } },
      );
      return appendChild.mock.calls.length;
    };
    expect(loads({ webdriver: false })).toBe(1);
    expect(loads({ webdriver: true })).toBe(0);
    expect(loads({ doNotTrack: "1" })).toBe(0);
    expect(loads({ globalPrivacyControl: true })).toBe(0);
  });

  it("answers our own product events without recording them", async () => {
    const res = response();
    await productEvents({ method: "POST", body: event, headers: { "user-agent": OWN_AUTOMATION_USER_AGENT } } as any, res);
    expect(res.code).toBe(200);
    expect(recordProductFunnelEvent).not.toHaveBeenCalled();
  });

  it("puts the name on every browser test that runs against the live site, and only there", async () => {
    const agents = async () => {
      vi.resetModules();
      const { default: config } = await import("../../playwright.config.js");
      return (config.projects ?? []).map((project) => isOwnAutomation({ "user-agent": project.use?.userAgent }));
    };
    vi.stubEnv("PLAYWRIGHT_BASE_URL", "https://regactions.com");
    expect(await agents()).toEqual([true, true, true]);
    vi.stubEnv("PLAYWRIGHT_BASE_URL", "");
    expect(await agents()).toEqual([false, false, false]);
    vi.unstubAllEnvs();
  });
});
