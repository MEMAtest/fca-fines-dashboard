import { describe, expect, it } from "vitest";
import type { EnforcementRecord } from "./articleData.js";
import { courtOrderIssues, cutWordsAtFault, retoldCases, settleCopyReview, withoutWordsAtFault } from "./copyReview.js";

const content = `## Overview

The SEC required Merrill Lynch and Parent Company to pay USD 6,000,000 on 11 July 2023.

## Key Enforcement Actions

On 11 July 2023, Merrill Lynch and Parent Company agreed to pay USD 6,000,000. The FMA of New Zealand secured a pecuniary penalty of NZD 900,000 against Tiger Brokers (NZ) Limited.

## Analysis

The SEC charged Merrill Lynch and Parent Company, which paid USD 6,000,000 under the settlement. Reporting failures took two forms.

## Regulatory Implications

Firms should test how reports are filed.

## Key Takeaways

- Review whether reports are filed. Merrill Lynch and Parent Company agreed to pay USD 6,000,000.
- Check monitoring. Public Mutual Berhad faced a penalty of RM1,300,000.

## About the Data

This analysis uses 22 records.`;
const revision = { revisedTitle: "Transaction Monitoring Failures", revisedExcerpt: "Regulators fined firms whose monitoring missed suspicious activity.", revisedContent: content };
const still = (articleWords: string, problem = "conflicts with the record") => ({ articleWords, problem, verdict: "still_wrong" as const });
const record = (firm_individual: string, currency: string, amount: number) => ({ id: firm_individual, firm_individual, currency, amount, amount_verified: true }) as unknown as EnforcementRecord;
const records = [record("Merrill Lynch and Parent Company", "USD", 6_000_000), record("Tiger Brokers (NZ) Limited", "NZD", 900_000), record("Public Mutual Berhad", "MYR", 1_300_000)];

describe("the copy editor's remarks", () => {
  it("ignores a complaint about words the article does not contain (1 January 2027)", () => {
    const review = settleCopyReview({ ...revision, findings: [
      still("brought by the FMA in a High Court action"),
      still("The Securities and Commission of Malaysia"),
      still(""),
      { articleWords: "USD 6,000,000", problem: "consistent with the record", verdict: "not_a_fault" },
      { articleWords: "Firms should test how reports are filed", problem: "reworded", verdict: "put_right" },
    ] });
    expect(review).toMatchObject({ passed: true, issues: [], wordsAtFault: [] });
  });

  it("keeps a complaint about words that are there", () => {
    const review = settleCopyReview({ ...revision, findings: [still("a penalty of RM1,300,000", "the record says MYR")] });
    expect(review.passed).toBe(false);
    expect(review.issues).toEqual(['"a penalty of RM1,300,000": the record says MYR']);
  });

  it("cuts what two passes could not put right, and nothing else", () => {
    const settled = withoutWordsAtFault(settleCopyReview({ ...revision, findings: [still("Reporting failures took two forms")] }), () => null);
    expect(settled.passed).toBe(true);
    expect(settled.revisedContent).toBe(content.replace(" Reporting failures took two forms.", ""));
  });

  it("replaces an excerpt at fault, and lets a refusal stand when the title is wrong", () => {
    const excerpt = settleCopyReview({ ...revision, findings: [still("monitoring missed suspicious activity")] });
    expect(withoutWordsAtFault(excerpt, () => "From the article.")).toMatchObject({ passed: true, revisedExcerpt: "From the article.", revisedContent: content });
    expect(withoutWordsAtFault(excerpt, () => null).passed).toBe(false);
    const title = settleCopyReview({ ...revision, findings: [still("Transaction Monitoring")] });
    expect(withoutWordsAtFault(title, () => "From the article.").passed).toBe(false);
  });

  it("does not claim to have cut words that are only in a heading", () => {
    expect(cutWordsAtFault(content, ["Regulatory Implications"])).toBeNull();
  });
});

describe("cases told again and again", () => {
  it("names the case and the sections, and leaves the others alone", () => {
    const [only, ...rest] = retoldCases(content, records);
    expect(rest).toEqual([]);
    expect(only).toContain("Merrill Lynch and Parent Company is given in 4 sections (Overview, Key Enforcement Actions, Analysis, Key Takeaways)");
  });

  it("notices a case named in nearly every section, even without its amount", () => {
    const named = content.replace("Firms should test how", "Merrill Lynch and Parent Company shows why firms should test how")
      .replace(", which paid USD 6,000,000 under the settlement", "").replace("Parent Company agreed to pay USD 6,000,000.\n- ", "Parent Company settled.\n- ");
    expect(retoldCases(named, records)).toEqual([expect.stringContaining("is named in 5 sections")]);
  });

  it("allows a case to be told in full once and used once more", () => {
    const trimmed = content.replace(", which paid USD 6,000,000 under the settlement", "").replace(" Merrill Lynch and Parent Company agreed to pay USD 6,000,000.\n- ", "\n- ");
    expect(retoldCases(trimmed, records)).toEqual([]);
  });
});

describe("who decided", () => {
  const clsa = { ...record("CLSA Premium New Zealand Limited", "NZD", 770_000), summary: "CLSAP NZ ordered to pay a total pecuniary penalty of $770,000 for breaches of the AML/CFT Act, following proceedings brought by the FMA." };
  const tiger = { ...records[1]!, summary: "The Auckland High Court has ordered Tiger Brokers (NZ) Limited to pay $900,000, in proceedings brought by the FMA." };
  const issues = (text: string) => courtOrderIssues(text, [clsa, tiger, { ...records[0]!, summary: "Merrill Lynch agreed to pay a $6 million penalty." }]);

  it("does not let a regulator be credited with a court's order (1 January 2027)", () => {
    expect(issues("The New Zealand Financial Markets Authority ordered CLSA Premium New Zealand Limited to pay NZD 770,000 on 13 September 2021.")).toHaveLength(1);
    expect(issues("The FMA of New Zealand ordered CLSA Premium New Zealand Limited to pay NZD 770,000.")).toHaveLength(1);
    expect(issues("Tiger Brokers (NZ) Limited was fined by the Financial Markets Authority.")).toHaveLength(1);
  });

  it("accepts the court, a neutral wording, and penalties a regulator did impose", () => {
    expect(issues("The High Court ordered CLSA Premium New Zealand Limited to pay NZD 770,000 in a case the FMA brought.")).toEqual([]);
    expect(issues("The FMA of New Zealand secured a pecuniary penalty of NZD 900,000 against Tiger Brokers (NZ) Limited.")).toEqual([]);
    expect(issues("The SEC fined Merrill Lynch and Parent Company USD 6,000,000.")).toEqual([]);
  });

  it("needs a court that ordered a payment, and a sentence about the payment", () => {
    const only = (name: string, summary: string, text: string) => courtOrderIssues(text, [{ ...record(name, "AUD", 5), summary }]);
    const fined = "The Commission fined Crown AUD 5.";
    expect(only("Crown", "The DFSA fined Crown. The court ordered a stay.", fined)).toEqual([]);
    expect(only("Crown", "The Federal Court of Australia ordered Crown to pay $450 million.", fined)).toHaveLength(1);
    expect(only("Crown", "High Court imposes penalty on Crown.", "Crown was fined AUD 5 by the FMA.")).toHaveLength(1);
    expect(only("ANZ", "The court ordered ANZ to pay $5.", "ANZ ordered a review of how it treats a penalty.")).toEqual([]);
    expect(issues("Tiger Brokers (NZ) Limited failed to act after the Board ordered a review.")).toEqual([]);
    expect(issues("Tiger Brokers (NZ) Limited was ordered by a judge to pay NZD 900,000 after action by the FMA.")).toEqual([]);
  });

  it("leaves a firm alone when a regulator has penalised it too", () => {
    const both = [tiger, { ...tiger, id: "other", summary: "The FMA fined Tiger Brokers (NZ) Limited." }];
    expect(courtOrderIssues("The FMA fined Tiger Brokers (NZ) Limited NZD 5.", both)).toEqual([]);
  });
});

describe("what the review of 1 January 2027 found", () => {
  const edit = (revisedContent: string, findings: Array<{ articleWords: string; problem: string; verdict: "still_wrong" | "put_right" | "not_a_fault" }> = []) =>
    ({ revisedTitle: "Title", revisedExcerpt: "Excerpt.", revisedContent, findings });
  const first = { issues: ['"fined twice": it was once'], wordsAtFault: ["fined twice"] };

  it("keeps an objection until the words go or the editor answers it", () => {
    expect(settleCopyReview(edit("Crown was fined twice."), first)).toMatchObject({ passed: false, issues: first.issues });
    expect(settleCopyReview(edit("Crown was fined once."), first).passed).toBe(true);
    expect(settleCopyReview(edit("Crown was fined twice.", [{ articleWords: "fined twice", problem: "two records", verdict: "not_a_fault" }]), first).passed).toBe(true);
  });

  it("hears an objection whose quotation is shortened", () => {
    const review = settleCopyReview(edit("UBS was told and then fined USD 2.", [{ articleWords: "UBS ... fined USD 2", problem: "it was 20", verdict: "still_wrong" }]));
    expect(review.passed).toBe(false);
    expect(cutWordsAtFault("UBS was told and then fined USD 2. Firms should check.", review.wordsAtFault)).toBe("Firms should check.");
  });

  it("does not call the words gone while a heading or a label still has them", () => {
    expect(cutWordsAtFault("## Crown fined by the FMA\n\nCrown fined by the FMA. Check.", ["Crown fined by the FMA"])).toBeNull();
    expect(cutWordsAtFault("- **Crown fined by the FMA:** Check your controls. Review them.", ["Crown fined by the FMA"])).toBeNull();
  });

  it("takes the sentences that lean on the one it cuts", () => {
    expect(cutWordsAtFault("The FMA fined Crown NZD 5. It found no programme. The penalty reflected this. Firms should check theirs.", ["fined Crown NZD 5"])).toBe("Firms should check theirs.");
  });
});
