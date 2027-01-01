import { describe, expect, it } from "vitest";
import { isMarketManipulation } from "../lib/secManipulation.js";

const opening = "The Securities and Exchange Commission today announced charges. ".repeat(16);

describe("the market manipulation label on SEC cases", () => {
  it("is given when the headline or opening says so", () => {
    expect(isMarketManipulation("SEC Charges Two Men in Stock Manipulation Scheme", null, opening)).toBe(true);
  });

  it("is given when a later sentence alleges it", () => {
    for (const sentence of [
      "The complaint charges all defendants with fraud and nine with market manipulation.",
      "The SEC alleges that Willner engaged in fraud and market manipulation in violation of federal securities laws.",
      "Timothy Page also is charged with violating the market manipulation provisions of the federal securities laws.",
    ]) expect(isMarketManipulation("SEC Charges Four", null, `${opening}${sentence}`), sentence).toBe(true);
  });

  it("is not given for a mention of something else", () => {
    for (const sentence of [
      "Nasdaq received allegations from third-party tipsters regarding potential future manipulation connected to certain IPOs.",
      "Ramp-and-dump schemes are a form of market manipulation in which bad actors engage in various tactics.",
      "Coinbase’s alleged failures deprive investors of rulebooks that prevent fraud and manipulation.",
      "Vitale was previously charged by the SEC for participating in a pump-and-dump market manipulation scheme.",
      "Interactive Brokers failed to file more than 150 SARs to flag potential manipulation of microcap securities.",
      "Beware of Spoofed Websites Offering Phony Certificates of Deposit.",
    ]) expect(isMarketManipulation("SEC Charges a Firm", null, `${opening}${sentence}`), sentence).toBe(false);
  });
});
