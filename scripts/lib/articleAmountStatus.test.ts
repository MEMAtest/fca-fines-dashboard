import { describe, expect, it } from "vitest";
import { confirmedAmounts, confirmedFactsFor, findAmountContradictions, removeFalseUnverifiedRemarks } from "./articleAmountStatus.js";
import { runQualityGate } from "./articleQuality.js";
import type { EnforcementRecord } from "./articleData.js";

const record = (firm_individual: string, regulator: string, currency: string, amount: number) => ({
  id: firm_individual, firm_individual, regulator, currency, amount, amount_verified: amount > 0, date_issued: "2026-12-17", breach_type: "Final notice", summary: "",
}) as unknown as EnforcementRecord;
const RECORDS = [
  record("Equifax Limited", "FCA", "GBP", 781_000),
  record("Brooksure Ltd", "FCA", "GBP", 0),
  record("V-Bank AG", "BaFin", "EUR", 0),
  record("AYO Technology Solutions Limited", "FSCA", "ZAR", 6_000_000),
];
const firms = (text: string) => findAmountContradictions(text, RECORDS).map((item) => item.firm);

describe("a confirmed amount is never called unverified", () => {
  it("catches every form in the draft of 28 December 2026", () => {
    expect(firms("- **Due diligence:** The FCA's final notice against Equifax Limited concerns a failure of care. The amount is not verified, but the order is established.")).toEqual(["Equifax Limited"]);
    expect(firms("The V-Bank AG order and the Equifax Limited final notice are recorded here without a verified monetary figure, and their monetary amounts remain unverified.")).toEqual(["Equifax Limited"]);
  });

  it("leaves true statements alone", () => {
    expect(firms("The FCA cancelled Brooksure Ltd's permission. The monetary amount for this action is not verified.")).toEqual([]);
    expect(firms("The FCA fined Equifax Limited GBP 781,000, while the V-Bank AG order carries no verified amount.")).toEqual([]);
    expect(firms("Equifax Limited was fined GBP 781,000. BaFin ordered V-Bank AG to hold more capital. The monetary amount is not verified.")).toEqual([]);
  });

  it("never touches a remark about something other than money", () => {
    for (const text of ["Equifax Limited was accused of selling data. These allegations have not been verified.", "Equifax Limited reported a breach. The number of people affected was not verified."]) {
      expect(removeFalseUnverifiedRemarks(text, RECORDS)).toBe(text);
    }
  });

  it("removes only the remark", () => {
    expect(removeFalseUnverifiedRemarks("The FCA acted against Equifax Limited. The amount is not verified. The firm uses an outside supplier.", RECORDS))
      .toBe("The FCA acted against Equifax Limited. The firm uses an outside supplier.");
  });

  it("fails the quality gate, saying what the figure is", () => {
    const article = { title: "T", excerpt: "E", keywords: [], content: "The FCA acted against Equifax Limited. The amount is not verified." };
    const check = runQualityGate(article, RECORDS, { minimumWords: 1, maximumWords: 100 }).checks.find((item) => item.id === "amount_accuracy");
    expect(check).toMatchObject({ passed: false, weight: "required" });
    expect(check!.message).toContain("GBP 781,000");
  });

  it("tells every writer about every case", () => {
    expect(confirmedAmounts(RECORDS).map((item) => item.amount)).toEqual(["GBP 781,000", "not confirmed", "not confirmed", "ZAR 6,000,000"]);
  });
});

describe("what each record says, for the editors", () => {
  const long = (summary: string) => confirmedFactsFor([{ firm_individual: "Public Mutual Berhad", regulator: "SC", currency: "MYR", amount: 1_300_000, amount_verified: true, date_issued: "2025-04-09", breach_type: "AML", summary }] as never)[0]!.action;
  it("keeps a finding that comes late in a long record (1 January 2027)", () => {
    expect(long(`${"Paragraph 7.3.3 of the Guidelines. ".repeat(32)}misappropriation of potential investors' monies`)).toContain("misappropriation");
  });
  it("says when a record goes on", () => expect(long("x".repeat(5_000))).toMatch(/\[the record continues\]$/));
});
