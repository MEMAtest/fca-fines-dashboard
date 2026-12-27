import { describe, expect, it } from "vitest";
import { noticeSubject } from "../lib/noticeSubject.js";

const filler = " The Authority sets out the procedure and the right to refer the matter to the Tribunal.".repeat(8);

describe("reading a notice", () => {
  it("records a cancelled permission as licensing, with the action", () => {
    const text = "FINAL NOTICE ACTION 1. The Authority hereby cancels ABC LTD's Part 4A permission. REASONS FOR THE ACTION 5. The Firm is failing to satisfy the Suitability Threshold Condition." + filler;
    expect(noticeSubject("FCA", "ABC LTD", text)).toEqual({ subject: "LICENSING", action: "LICENCE_REVOCATION" });
  });
  it("puts money laundering first when that is why the registration was cancelled", () => {
    const text = "ACTION The Authority hereby cancels the registration of the Firm. REASONS FOR THE ACTION The Firm has failed to comply with a requirement of The Money Laundering, Terrorist Financing Regulations 2017." + filler;
    expect(noticeSubject("FCA", "X", text).subject).toBe("AML");
  });
  it("ignores the FCA's standing words about its own aims", () => {
    const text = "ACTION A direction is made. REASONS FOR THE ACTION This advances the Authority's consumer protection and integrity objectives. Mr X did not act with integrity." + filler;
    expect(noticeSubject("FCA", "X", text).subject).toBe("CONDUCT");
  });
  it("reads only the findings in a FINRA letter, not the letterhead", () => {
    const text = "Letter about fraud and record keeping rules." + filler + " Overview Respondent failed to retain emails as required by Exchange Act Rule 17a-4.";
    expect(noticeSubject("FINRA", "X", text).subject).toBe("BOOKS_AND_RECORDS");
    expect(noticeSubject("FINRA", "X", "Letter about fraud." + filler).subject).toBeNull();
  });
  it("names a SEBI subject only when one clearly dominates", () => {
    expect(noticeSubject("SEBI", "X", "insider trading ".repeat(6) + filler).subject).toBe("INSIDER_TRADING");
    expect(noticeSubject("SEBI", "X", "insider trading and fraud ".repeat(6) + filler).subject).toBeNull();
  });
  it("says nothing about an empty or scanned document", () => {
    expect(noticeSubject("FCA", "X", "")).toEqual({ subject: null, action: null });
  });
});
