import { afterEach, describe, expect, it, vi } from "vitest";
import { loadCiroLiveRecords } from "../scrapeCiro.js";
import { loadOjkListing } from "../scrapeOjk.js";
import { loadFmanzLiveRecords } from "../scrapeFmanz.js";
import { readFileSync } from "node:fs";

afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

describe("official listings", () => {
  it.each([loadCiroLiveRecords, loadOjkListing, loadFmanzLiveRecords])("preserves a refusal with no client retries (%s)", async load => {
    const fetcher = vi.fn(async () => new Response("refused", { status: 403 }));
    vi.stubGlobal("fetch", fetcher);
    await expect(load()).rejects.toThrow(/\[blocked\].*HTTP 403/);
    expect(fetcher).toHaveBeenCalledTimes(1);
  });
  it("never substitutes historic CIRO results for an empty page", async () => {
    vi.stubGlobal("fetch", async () => new Response("<html>no rows</html>"));
    await expect(loadCiroLiveRecords()).rejects.toThrow(/empty or repeated/);
  });
  it("rejects a repeated first page after an OJK postback", async () => {
    const listing = readFileSync("scripts/scraper/__tests__/fixtures/ojk-listing-page1.html", "utf8");
    const fetcher = vi.fn(async () => new Response(listing));
    vi.stubGlobal("fetch", fetcher);
    await expect(loadOjkListing()).rejects.toThrow(/repeated listing page 2/);
    expect(fetcher).toHaveBeenCalledTimes(2);
  });
});
