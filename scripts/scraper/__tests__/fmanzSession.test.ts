import { describe, expect, it, vi } from "vitest";
import { createFlareSolverrClient } from "../lib/flaresolverr.js";
import { FMANZ_LIST_URL, loadFmanzLiveRecords } from "../scrapeFmanz.js";

vi.mock("../lib/flaresolverr.js", () => ({
  flareSolverrEnabled: () => true,
  createFlareSolverrClient: vi.fn(),
}));

const listing = `<li class="search-results-semantic__result-item">
  <h3><a href="/about-us/enforcement/cases/bnz/">BNZ</a></h3>
  <time class="search-results-semantic__date">22 June 2026</time>
</li>`;
const detail = `<div class="registry-item-page__heading-wrap--date-published">22 June 2026</div>
  <h1 class="registry-item-page__heading-wrap--title-item">BNZ</h1>
  <div class="registry-item-page__body-wrap-main--elemental"><p>BNZ official summary.</p></div>`;

describe("FMANZ session lifetime", () => {
  it.each(["success", "failure"])("closes once after the last detail on %s", async outcome => {
    const events: string[] = [];
    vi.mocked(createFlareSolverrClient).mockResolvedValueOnce({
      async get(url) {
        if (url === FMANZ_LIST_URL) { events.push("list"); return listing; }
        await Promise.resolve();
        events.push("detail");
        if (outcome === "failure") throw new Error("HTTP 500");
        return detail;
      },
      async destroy() { events.push("destroy"); },
    });
    const records = loadFmanzLiveRecords(async () => "<title>Just a moment...</title>");
    if (outcome === "failure") await expect(records).rejects.toThrow("HTTP 500");
    else await expect(records).resolves.toMatchObject([{ firmIndividual: "BNZ" }]);
    expect(events).toEqual(["list", "detail", "destroy"]);
  });
});
