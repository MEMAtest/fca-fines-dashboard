import { describe, expect, it } from "vitest";
import { isBribery, isFraud, isInsiderTrading, isMarketManipulation } from "../lib/secSubjects.js";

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

describe("the fraud, bribery and insider labels on SEC cases", () => {
  it("do not come from the name of an office or a thank-you", () => {
    const body = `${opening}The SEC appreciates the assistance of the Justice Department’s Fraud Section and the Federal Bureau of Investigation.`;
    expect(isFraud("SEC Charges Goodyear With FCPA Violations", null, body)).toBe(false);
    expect(isBribery("SEC Charges Goodyear With FCPA Violations", null, body)).toBe(true);
    expect(isBribery("SEC Charges Ernst & Young", null, `${opening}“Auditors matter,” said Charles Cain, Chief of the SEC Enforcement Division’s FCPA Unit.`)).toBe(false);
  });

  it("do not come from a warning or somebody's earlier case", () => {
    expect(isFraud("SEC Charges Morgan Stanley", null, `${opening}The SEC previously filed fraud charges against Barry Connell.`)).toBe(false);
    expect(isFraud("SEC Charges Broker-Dealer", null, `${opening}Firms file reports for transactions suspected to involve fraudulent activity.`)).toBe(false);
    expect(isInsiderTrading("SEC Charges Two Men", null, `${opening}This was a scheme by corporate insiders to disguise their role.`)).toBe(false);
  });

  it("stay when the SEC says so further down", () => {
    expect(isFraud("SEC Charges HP Inc.", null, `${opening}The SEC's order finds that HP violated the antifraud provisions of the federal securities laws.`)).toBe(true);
    expect(isFraud("SEC Seeks Final Judgment", null, `${opening}It would prevent and permanently enjoin Leech from violating antifraud provisions of federal securities laws.`)).toBe(true);
    expect(isFraud("Petrobras Reaches Settlement", null, `${opening}“Petrobras fraudulently raised billions of dollars from U.S. investors,” said Steven Peikin.`)).toBe(true);
    expect(isInsiderTrading("SEC Charges Founder", null, `${opening}It also charges Mmobuosi with lying to auditors and insider trading.`)).toBe(true);
  });
});
