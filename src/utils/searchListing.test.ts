import { describe, expect, it } from "vitest";
import { DESCRIPTION_ROOM, TITLE_ROOM, listingDescription, listingTitle } from "./searchListing.js";

describe("what a search result shows", () => {
  it("leaves a title that fits alone", () => {
    expect(listingTitle("FCA Fines 2026: Latest Fines, Total and Full List | RegActions")).toBe("FCA Fines 2026: Latest Fines, Total and Full List | RegActions");
  });

  it("drops the site name, then the second half, then cuts at a word", () => {
    expect(listingTitle("How FCA Enforcement Works: Investigation, Notices and Fines | RegActions")).toBe("How FCA Enforcement Works: Investigation, Notices and Fines");
    expect(listingTitle("Board Reporting and Governance | Enforcement Intelligence for Committees")).toBe("Board Reporting and Governance");
    const long = listingTitle("Lloyds Bank General Insurance Limited, St Andrew’s Insurance Plc, Lloyds Bank Insurance Services Limited FCA Fine");
    expect(long.length).toBeLessThanOrEqual(TITLE_ROOM);
    expect(long).toMatch(/^Lloyds Bank General Insurance Limited, .*\w…$/);
  });

  it("keeps whole sentences and never splits a figure or a short form", () => {
    const text = "The FCA published no new fine in October 2026. Two convicted individuals were banned, three firms lost their authorisation, and the total stayed at £19.8 million for the year.";
    expect(listingDescription(text)).toBe(`${text.slice(0, 157).replace(/\s+\S*$/, "")}…`);
    const two = "The FCA fined St. James Advice Ltd. Partners £19.8 million in 2026 for weak checks on its advisers. It also banned two directors from regulated work, and asked every remaining adviser to repeat the exam.";
    expect(listingDescription(two)).toBe("The FCA fined St. James Advice Ltd. Partners £19.8 million in 2026 for weak checks on its advisers.");
    for (const sample of [text, two, "word ".repeat(80)]) expect(listingDescription(sample).length).toBeLessThanOrEqual(DESCRIPTION_ROOM);
  });
});
