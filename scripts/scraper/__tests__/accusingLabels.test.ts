import { describe, expect, it } from "vitest";
import { AML_WORDS, MARKET_ABUSE_WORDS, TURKISH_LAUNDERING } from "../lib/accusingLabels.js";
import { breachCategoriesFor, detectPrimaryBreach } from "../lib/fcaBreachKeywords.js";
import { enforcementSubject } from "../lib/enforcementSubject.js";
import { categorizeSpkRecord } from "../scrapeSpk.js";
import { categorizeTwfscTitle } from "../scrapeTwfsc.js";

describe("labels that accuse somebody", () => {
  it.each([
    "Breach of section 232(1) of the Capital Markets and Services Act 2007",
    "Arena Capital trading as BlackfortFX",
    "Letter of Acceptance, Orion Trading, LLC",
    "Breaches of the Securities and Futures (Licensing and Conduct of Business) Regulations",
  ])("does not call this market abuse: %s", (text) => expect(MARKET_ABUSE_WORDS.test(text)).toBe(false));

  it.each(["engaged in insider trading", "Civil penalty for false trading", "manipulated the closing price", "marking the close"])(
    "still calls this market abuse: %s", (text) => expect(MARKET_ABUSE_WORDS.test(text)).toBe(true));

  it("finds money laundering as a word, not as letters inside another", () => {
    expect(AML_WORDS.test("politianmeldt for de samlede udlån")).toBe(false);
    expect(AML_WORDS.test("Section 4(1)(b) of the AMLA")).toBe(true);
    expect(AML_WORDS.test("breaches of the AMLO")).toBe(true);
    expect(TURKISH_LAUNDERING.test("portföy saklama hizmeti")).toBe(false);
    expect(TURKISH_LAUNDERING.test("suç gelirlerinin aklanması ve aklama")).toBe(true);
  });

  it("does not accuse a Turkish custodian of laundering", () => {
    const record = { ihlal: "III-56.1 sayılı Portföy Saklama Hizmetine İlişkin Esaslar Tebliği", aciklama: "Saklamacısı olunan fonun değerinin hatalı hesaplanması" };
    expect(categorizeSpkRecord(record as never)).not.toContain("AML");
  });

  it("does not read a listed company's market as market abuse", () => {
    expect(categorizeTwfscTitle("Administrative Fine Imposed on TIGA GAMING INC. (Emerging stock market company, Securities Code: 6536)")).not.toContain("MARKET_ABUSE");
  });

  it("reads MAR in an FCA notice, and not the word market", () => {
    expect(breachCategoriesFor("For incorrectly reporting transactions made in the wholesale market.", null)).not.toContain("MARKET_ABUSE");
    expect(detectPrimaryBreach("For incorrectly reporting transactions made in the wholesale market.")).toBe("REPORTING");
    for (const text of ["For breaches of MAR 1.3.", "Article 16(2) of the Market Abuse Regulation (MAR)", "Article 15 of the Market Abuse Regulations", "failing to observe proper standards of market conduct"]) {
      expect(breachCategoriesFor(text, null), text).toContain("MARKET_ABUSE");
    }
    expect(breachCategoriesFor("Regulation 2 of the FSMA 2000 (Communications by Auditors) Regulations 2001", null)).not.toContain("FINANCIAL_PROMOTIONS");
    expect(breachCategoriesFor("Misconduct relating to the London Interbank Offered Rate (LIBOR).", null)).toContain("MARKET_ABUSE");
  });

  it.each([
    ["Delay in submitting redemption notice on behalf of its issuer to the SC by three (3) business days.", "REPORTING"],
    ["Delay of two (2) business days in the submission of the monthly post-issuance report.", "REPORTING"],
    ["Operated a recognized market (digital asset exchange) without registering with the SC.", "UNREGISTERED_ACTIVITY"],
    ["Section 25(4) of the Securities Industry (Central Depositories) Act 1991. Permitting shares of a third party in her account.", "CONDUCT"],
  ])("says what a Malaysian case was about: %s", (summary, subject) => expect(enforcementSubject({ regulator: "SC", firm: "HSBC Amanah Malaysia Berhad", summary })).toBe(subject));
});
