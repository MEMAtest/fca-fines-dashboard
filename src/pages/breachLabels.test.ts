import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { buildFcaFineCasePageMeta } from "../../scripts/prerender-seo.js";

describe("breach themes on public pages", () => {
  it("shows words, not stored codes, on a saved case page", () => {
    const meta = buildFcaFineCasePageMeta({
      caseId: "254fdcc4-c8d1-4670-82a4-221badab2dea",
      firm: "Example Person",
      amount: 237700,
      dateIssued: "2026-02-16",
      year: 2026,
      breach: "MARKET_ABUSE",
      categories: ["MARKET_ABUSE"],
      summary: "The FCA fined the individual.",
      sourceUrl: "https://www.fca.org.uk/publication/final-notices/example.pdf",
    } as unknown as Parameters<typeof buildFcaFineCasePageMeta>[0]);
    const page = JSON.stringify(meta);
    expect(page).toContain("Market Abuse");
    expect(page).not.toContain("MARKET_ABUSE");
  });

  it("never prints a stored theme straight into a saved page", () => {
    const source = readFileSync("scripts/prerender-seo.ts", "utf8");
    expect(source).not.toMatch(/escapeHtml\((?:f|fine|record)\.breach\b/);
  });
});
