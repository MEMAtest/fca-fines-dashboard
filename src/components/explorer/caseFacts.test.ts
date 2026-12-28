import { describe, expect, it } from "vitest";
import type { FineRecord } from "../../types.js";
import { amountConfidence, cardTags, controlChecks, splitSummary, tidySummary } from "./caseFacts.js";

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

  it("never says a suspended fine or a shared amount was not a penalty", () => {
    for (const summary of ["Fined €10,000 (case 1/2026). The whole fine is suspended.", "Fined €10,000 (case 1/2026). The fine is partly suspended.", "This amount is shared and counted once."]) {
      const money = amountConfidence(record({ monetary_penalty_status: "undisclosed", summary }));
      expect(money.disclosed).toBe(false);
      expect(money.note).not.toMatch(/did not carry/);
    }
    expect(amountConfidence(record({ monetary_penalty_status: "none" })).note).toMatch(/did not carry/);
  });
});

describe("tidySummary", () => {
  it("drops the page furniture and keeps the regulator's words", () => {
    expect(tidySummary("Japanese version (Provisional Translation: published July 8, 2026) June 29, 2026 Securities and Exchange Surveillance Commission The Securities and Exchange Surveillance Commission today filed a complaint."))
      .toBe("The Securities and Exchange Surveillance Commission today filed a complaint.");
    expect(tidySummary("<Summary> As a result of an inspection")).toBe("As a result of an inspection");
  });
  it("leaves ordinary text alone", () => {
    expect(tidySummary("The firm failed to check customers.")).toBe("The firm failed to check customers.");
    expect(tidySummary(null)).toBe("");
  });
});
