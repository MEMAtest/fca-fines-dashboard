import { describe, expect, it } from "vitest";
import { cleanDisplayText, displayFirmName, displayPartyName, multiFirmLabel } from "./firmName.js";

/**
 * Regression cover for the one entity that survived the site-wide sweep.
 *
 * A production scan of 15 routes x 4 widths found exactly one visible HTML
 * entity left on the site: an AFM row on /search whose summary read
 * "duurzaam financieel welzijn in Nederland. &copy fined EUR0 by AFM for
 * Pagina niet gevonden". The firm name was already cleaned by
 * `displayFirmName`; the summary was not, because it is rendered raw at ~15
 * call sites. It is now cleaned once in `transformUnifiedRecord`.
 */
describe("cleanDisplayText", () => {
  it("strips the truncated entity that reached production", () => {
    expect(cleanDisplayText("duurzaam financieel welzijn in Nederland. &copy")).toBe(
      "duurzaam financieel welzijn in Nederland.",
    );
  });

  it("decodes the entities that carry meaning", () => {
    expect(cleanDisplayText("Smith &amp; Co fined &quot;repeatedly&quot;")).toBe(
      'Smith & Co fined "repeatedly"',
    );
  });

  it("keeps prose punctuation that displayFirmName removes", () => {
    // The only intended difference between the two functions.
    expect(cleanDisplayText("The firm was fined.")).toBe("The firm was fined.");
    expect(displayFirmName("Acme Ltd.")).toBe("Acme Ltd");
  });

  it("is null-safe and idempotent", () => {
    expect(cleanDisplayText(null)).toBe("");
    expect(cleanDisplayText(undefined)).toBe("");
    const once = cleanDisplayText("A &amp;nbsp; B");
    expect(cleanDisplayText(once)).toBe(once);
  });
});

describe("displayPartyName", () => {
  it("shows the headline for an unnamed-party record", () => {
    expect(displayPartyName("Unnamed party (SEC)", "Unnamed party", " SEC Halts Ponzi Scheme ")).toEqual({ name: "SEC Halts Ponzi Scheme", fromHeadline: true });
  });
  it("keeps real names and unnamed rows without a headline", () => {
    expect(displayPartyName("Kik Interactive Inc.", null, "SEC Charges Issuer")).toEqual({ name: "Kik Interactive Inc.", fromHeadline: false });
    expect(displayPartyName("Unnamed party (SEC)", "Unnamed party", "")).toEqual({ name: "Unnamed party (SEC)", fromHeadline: false });
  });
});

describe("multiFirmLabel", () => {
  const cases: Array<[string, string]> = [
    ["Twenty-Six Firms to Pay More Than $390 Million Combined to Settle SEC’s Charges for Widespread Recordkeeping Failures", "26 firms (recordkeeping sweep)"],
    ["SEC Charges 11 Wall Street Firms with Widespread Recordkeeping Failures", "11 Wall Street firms (recordkeeping sweep)"],
    ["Eleven Firms to Pay More Than $88 Million Combined to Settle SEC’s Charges for Widespread Recordkeeping Failures", "11 firms (recordkeeping sweep)"],
    ["Sixteen Firms to Pay More Than $81 Million Combined to Settle Charges for Widespread Recordkeeping Failures", "16 firms (recordkeeping sweep)"],
    ["Twelve Firms to Pay More Than $63 Million Combined to Settle SEC’s Charges for Recordkeeping Failures", "12 firms (recordkeeping sweep)"],
    ["SEC Charges Six Credit Rating Agencies with Significant Recordkeeping Failures", "6 credit rating agencies (recordkeeping sweep)"],
    ["SEC Orders an Additional 16 Self-Reporting Advisory Firms to Pay Nearly $10 Million to Investors", "16 self-reporting advisory firms (multi-party action)"],
    ["SEC Charges 23 Firms With Short Selling Violations in Crackdown on Potential Manipulation in Advance of Stock Offerings", "23 firms (short-selling sweep)"],
    ["SEC Charges Three Media Companies with Illegal Offerings of Stock and Digital Assets", "3 media companies (multi-party action)"],
    ["SEC Charges 27 Financial Firms for Form CRS Filing and Delivery Failures", "27 financial firms (Form CRS sweep)"],
  ];
  it.each(cases)("labels %s", (headline, label) => {
    expect(multiFirmLabel(headline)).toBe(label);
  });

  it("leaves single-party and individual headlines alone", () => {
    for (const h of [
      "Telegram to Return $1.2 Billion to Investors and Pay $18.5 Million Penalty to Settle SEC Charges",
      "SEC Charges Merrill Lynch for Failing to Disclose Foreign Exchange Fees to Clients",
      "Three Developers Settle Charges of Fraudulent EB-5 Offering",
      "SEC Charges 17 Individuals in $300 Million Crypto Asset Ponzi Scheme Targeting the Latino Community",
      "Firms Involved",
      "One Firm to Pay $5 Million",
    ]) expect(multiFirmLabel(h)).toBeNull();
  });

  it("is used for unnamed-party records only", () => {
    const h = "Twenty-Six Firms to Pay More Than $390 Million Combined to Settle SEC’s Charges for Widespread Recordkeeping Failures";
    expect(displayPartyName("Unnamed party (SEC)", "Unnamed party", h)).toEqual({ name: "26 firms (recordkeeping sweep)", fromHeadline: true });
    expect(displayPartyName("Barclays", "Bank", h)).toEqual({ name: "Barclays", fromHeadline: false });
  });
});
