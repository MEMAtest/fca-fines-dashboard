import { describe, expect, it } from "vitest";
import { buildConsolidatedDigest, cadenceIsDue, londonDate, londonHour } from "./emailDigest.js";

describe("central email digest", () => {
  it("uses Europe/London across GMT and BST", () => {
    expect(londonHour(new Date("2026-01-12T07:00:00Z"))).toBe(7);
    expect(londonHour(new Date("2026-08-12T06:00:00Z"))).toBe(7);
    expect(londonDate(new Date("2026-08-12T23:30:00Z"))).toBe("2026-08-13");
  });

  it("preserves weekly and monthly eligibility", () => {
    expect(cadenceIsDue("weekly", new Date("2026-08-10T06:00:00Z"))).toBe(true);
    expect(cadenceIsDue("weekly", new Date("2026-08-11T06:00:00Z"))).toBe(false);
    expect(cadenceIsDue("monthly", new Date("2026-08-01T06:00:00Z"))).toBe(true);
  });

  it("builds an internal all-clear when no items exist", () => {
    expect(buildConsolidatedDigest([]).subject).toContain("all-clear");
  });

  const item = (subject: string) => ({ subject, text_body: "Lebanon moved", html_body: null });

  it("a customer's only update keeps its own subject and heading, so the inbox says what changed", () => {
    const email = buildConsolidatedDigest([item("Your list of 3 countries: 2 changes")], { recipient: "a@example.com" });
    expect(email.subject).toBe("Your list of 3 countries: 2 changes");
    expect(email.text).toMatch(/^Your list of 3 countries: 2 changes\n\nLebanon moved/);
    expect(email.html).not.toContain("daily digest");
  });

  it("escapes a name in the heading and does not repeat ours", () => {
    const email = buildConsolidatedDigest([item("RegActions Alert: <b>Smith</b> & Co fined")]);
    expect(email.html).toContain("&lt;b&gt;Smith&lt;/b&gt; &amp; Co fined");
    expect(email.html).not.toContain("<b>Smith</b>");
  });

  it("several updates, and our own reports, stay one digest", () => {
    expect(buildConsolidatedDigest([item("One"), item("Two")]).subject).toBe("RegActions daily digest — 2 updates");
    expect(buildConsolidatedDigest([item("Scraper report")], { internal: true }).subject).toBe("RegActions daily digest — 1 update");
  });
});
