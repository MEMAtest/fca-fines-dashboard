import { describe, expect, it } from "vitest";
import type { FineRecord } from "../../types.js";
import { amountConfidence, cardTags, controlChecks, splitSummary } from "./caseFacts.js";

const record = (changes: Partial<FineRecord> = {}) => ({
  firm_individual: "Example Bank", regulator: "FCA", summary: "", breach_type: null, breach_categories: [],
  amount: 0, ...changes,
}) as FineRecord;

describe("case facts", () => {
  it("headlines the first sentence without cutting at abbreviations", () => {
    const summary = "Example Holdings Ltd. failed to oversee its client money arrangements properly. The regulator also found that records were incomplete for several years.";
    expect(splitSummary(summary)).toEqual({
      headline: "Example Holdings Ltd. failed to oversee its client money arrangements properly.",
      rest: "The regulator also found that records were incomplete for several years.",
    });
  });

  it("keeps the summary whole when a headline would leave a stray line or run too long", () => {
    const short = "The firm breached the rules on systems and controls for years. We fined it.";
    expect(splitSummary(short)).toEqual({ headline: null, rest: short });
    const long = `${"word ".repeat(60)}end.`;
    expect(splitSummary(long).headline).toBeNull();
  });

  it("shows up to three readable tags, subjects first", () => {
    expect(cardTags(record({ breach_categories: ["SUPERVISORY_SANCTION", "AML", "OTHER", "GOVERNANCE", "REPORTING"] })))
      .toEqual(["AML", "Governance", "Reporting"]);
  });

  it("suggests a control check only when the case text names the control", () => {
    expect(controlChecks(record({ summary: "Transaction monitoring alerts were not reviewed." })).map((item) => item.code))
      .toContain("TRANSACTION_MONITORING");
    expect(controlChecks(record({ summary: "The firm was fined.", breach_categories: ["AML"] }))).toEqual([]);
  });

  it("never presents a missing or unchecked amount as zero", () => {
    expect(amountConfidence(record({ monetary_penalty_status: "undisclosed" }))).toMatchObject({ value: "Amount not disclosed", disclosed: false });
    const review = amountConfidence(record({ requires_amount_review: true }));
    expect(review.disclosed).toBe(false);
    expect(review.note).toMatch(/still checking/);
  });
});
