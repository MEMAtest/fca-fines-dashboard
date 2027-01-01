import { expect, it } from "vitest";
import { validatedIcoPages } from "../lib/icoCapture.js";

const now = Date.parse("2027-01-01T05:00:00Z");
const sample = () => ({
  at: "2027-01-01T04:18:00Z",
  pages: [1, 2].map(i => ({
    pagination: { totalResults: 2, perPage: 1, totalPages: 2, showingPageNumber: i,
      showingFrom: i, showingTo: i, hasMore: i === 1 },
    results: [{ title: i === 1 ? "Example Board" : "Example Limited",
      url: "/action-weve-taken/enforcement/2026/12/example-" + i + "/",
      description: i === 1 ? "Reprimand" : "The ICO fined Example Limited £50,000.",
      filterItemMetaData: i === 1 ? "18 December 2026, Reprimands, Health" : "11 December 2026, Monetary penalties, Marketing" }],
  })),
});
it("retains the non-monetary cases as well as the monetary cases", () => {
  const rows = validatedIcoPages(sample(), now);
  expect(rows.map(r => [r.regulator, r.dateIssued, r.amount])).toEqual([
    ["ICO", "2026-12-18", null], ["ICO", "2026-12-11", 50000],
  ]);
});
it("rejects stale, future, partial, duplicate and off-site notices", () => {
  for (const mutate of [
    (x: ReturnType<typeof sample>) => { x.at = "2026-12-31T23:59:00Z"; },
    (x: ReturnType<typeof sample>) => { x.at = "2027-01-01T05:01:00Z"; },
    (x: ReturnType<typeof sample>) => { x.pages.pop(); },
    (x: ReturnType<typeof sample>) => { x.pages[1].pagination.totalResults++; },
    (x: ReturnType<typeof sample>) => { x.pages[1].results = x.pages[0].results; },
    (x: ReturnType<typeof sample>) => { x.pages[1].results[0].url = "https://example.org/"; },
  ]) {
    const value = sample();
    mutate(value);
    expect(() => validatedIcoPages(value, now)).toThrow();
  }
});
