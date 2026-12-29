import { describe, expect, it } from "vitest";
import { classifyEnforcementOutcome } from "../../../src/data/enforcementOutcomes.js";
import { aliases } from "../../../src/data/sectorGroups.js";
import { describeFineAmount } from "../../../src/utils/fineAmountLabel.js";
import type { AskRecord } from "../../../src/data/ask.js";
import { reasonFor } from "../../../src/data/askReason.js";
import type { FineRecord } from "../../../src/types.js";
import { CMA_CASES, cmaRecords, newCmaItems } from "../lib/cmaCases.js";
import { buildUKEnforcementRecords } from "../scrapeUkEnforcement.js";

describe("CMA cases", () => {
  it("holds one checked entry per company and decision", () => {
    expect(new Set(CMA_CASES.map((item) => `${item.party}|${item.date}|${item.url}`)).size).toBe(CMA_CASES.length);
    for (const item of CMA_CASES) {
      expect(item.date, item.party).toMatch(/^20(1[4-9]|2\d)-\d\d-\d\d$/);
      expect(item.url, item.party).toMatch(/^https:\/\/www\.gov\.uk\//);
      expect(item.source, item.party).toMatch(/^https:\/\//);
      expect(Object.keys(aliases), item.party).toContain(item.industry);
      expect(item.party, "a company, not a headline or a private person").not.toMatch(/^(?:CMA|Mr|Mrs|Ms|Dr)\b|\bfine[ds]?\b/i);
      if (item.status === "immunity") expect(item.amount, item.party).toBeNull();
      else expect(item.amount, item.party).toBeGreaterThan(0);
      // The sentence about money is written from the amount, so the two can never disagree.
      expect(item.summary, item.party).not.toMatch(/£|\bfine[ds]?\b|\bpenalt/i);
    }
  });

  it("gives every record its own identity", () => {
    const rows = buildUKEnforcementRecords(cmaRecords());
    expect(new Set(rows.map((row) => row.sourceIdentityKey)).size).toBe(rows.length);
    expect(new Set(rows.map((row) => row.id)).size).toBe(rows.length);
  });

  it("says what each company paid, and never adds up a fine still in court", () => {
    const base = { party: "Example Ltd", date: "2024-01-02", kind: "competition", summary: "Example fixed prices.", industry: "Real estate", url: "https://www.gov.uk/cma-cases/example", source: "https://www.gov.uk/cma-cases/example", quote: "" } as const;
    const [paid, appealed, free] = cmaRecords([{ ...base, amount: 1500, status: "in force" }, { ...base, amount: 2500, status: "under appeal" }, { ...base, amount: null, status: "immunity" }]);
    const label = (row: (typeof paid)) => {
      const { monetaryPenaltyStatus, recordClass } = classifyEnforcementOutcome({ amountGbp: row.amount, breachType: row.breachType, breachCategories: row.breachCategories, summary: row.summary });
      return describeFineAmount({ amount: row.amount, summary: row.summary, monetary_penalty_status: monetaryPenaltyStatus, record_class: recordClass } as FineRecord).value;
    };
    expect([paid.amount, appealed.amount, free.amount]).toEqual([1500, null, null]);
    expect(label(paid)).toContain("£");
    expect(label(appealed)).toBe("Fine under appeal");
    expect(label(free)).toBe("Non-monetary");
    expect(appealed.summary).toContain("£2,500, which is still being appealed.");
    expect(reasonFor({ regulator: "CMA", firm: "Example Ltd", reason: appealed.summary } as AskRecord)).toContain("still being appealed");
    expect(free.breachCategories).toEqual(["COMPETITION"]);
  });

  it("reports newer announcements to read, and saves none of them", () => {
    const item = (title: string, day: string) => ({ title, link: `/government/news/${day}`, description: "", public_timestamp: `${day}T09:00:00Z` });
    expect(newCmaItems([item("CMA fines Example £1m", "2027-01-05"), item("CMA clears merger", "2027-01-06"), item("CMA fines Old Ltd", "2020-01-05"), item("Tribunal rules on tablets", "2027-01-07")], "2026-12-29"))
      .toEqual(["CMA fines Example £1m (https://www.gov.uk/government/news/2027-01-05)", "Tribunal rules on tablets (https://www.gov.uk/government/news/2027-01-07)"]);
  });
});
