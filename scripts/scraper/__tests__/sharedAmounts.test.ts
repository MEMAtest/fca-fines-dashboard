import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { planSharedAmountRules, type RuleRow } from "../../corrections/sharedAmountRules.js";
import { adoptOscRows, dateOscRows, OSC_NO_DATE } from "../lib/oscStored.js";
import { occShare, oscShares, withNote } from "../lib/sharedAmounts.js";
import { describeFineAmount } from "../../../src/utils/fineAmountLabel.js";
import type { FineRecord } from "../../../src/types.js";

describe("OCC shares", () => {
  const row = (institution: string, extra: Partial<Parameters<typeof occShare>[0]> = {}) =>
    occShare({ typeCode: "CMP", docket: "AA-ENF-2024-78", institution, amount: 450_000_000, ...extra });
  it("counts a joint order once", () => {
    expect(row("TD Bank, National Association").amount).toBe(450_000_000);
    expect(row("TD Bank USA, National Association").amount).toBeNull();
    expect(row("TD Bank USA, National Association").note).toContain("counted once");
  });
  it("keeps separate orders with equal figures", () => {
    for (const docket of ["AA-EC-14-100", "AA-EC-14-101"]) {
      expect(occShare({ typeCode: "CMP", docket, institution: "X", amount: 350_000_000 })).toEqual({ amount: 350_000_000, note: null });
    }
  });
  it("does not count restitution", () => {
    const share = occShare({ typeCode: "REST", docket: "AA-EC-11-12", institution: "Bank of America", amount: 1_127_453_261 });
    expect(share).toEqual({ amount: null, note: "Restitution to customers: USD 1,127,453,261." });
    expect(withNote("Bank subject to OCC C&D. Amount $1,127,453,261. Docket AA-EC-11-12", share.note))
      .toBe("Bank subject to OCC C&D. Docket AA-EC-11-12. Restitution to customers: USD 1,127,453,261.");
  });
});

describe("OSC shares", () => {
  const base = "https://www.capitalmarketstribunal.ca/en/proceedings/";
  const entry = (firm: string, proceeding: string, individual: number | null, joint: number | null) => ({ firm, proceeding: base + proceeding, individual, joint });
  it("adds a joint sum to one party only and keeps each individual sum", () => {
    const rows = [entry("B Co", "x-re", 100, 1000), entry("A Co", "x-re", null, 1000), entry("C", "x-re", 5, null)];
    expect([...oscShares(rows).values()].map((s) => s.amount)).toEqual([100, 1000, 5]);
  });
  it("counts only the penalty part of orders that were read", () => {
    const newLife = [entry("Pogachar, L. Jeffrey", "new-life-capital-corp-re", 750_000, 22_166_363.32), entry("Lombardi, Paola", "new-life-capital-corp-re", 750_000, 22_166_363.32), entry("New Life Capital Corp.", "new-life-capital-corp-re", null, 22_508_784.5)];
    expect([...oscShares(newLife).values()].map((s) => s.amount)).toEqual([750_000, 750_000, null]);
    const sabourin = [entry("Sabourin, Peter", "sabourin-re", null, 29_230_000), entry("Camdeton Trading Ltd.", "sabourin-re", null, 29_230_000)];
    expect([...oscShares(sabourin).values()].map((s) => s.amount)).toEqual([null, 1_200_000]);
  });
});

const ruleRow = (extra: Partial<RuleRow>): RuleRow => ({
  id: "1", regulator: "OSC", firm: "A", amount: 100, currency: "CAD", summary: "S.", updatedAt: "2026-05-01", typeCode: null, docket: null,
  proceeding: "p", individual: 100, joint: null, ...extra,
});

describe("planSharedAmountRules", () => {
  it("keeps the latest OSC balance and hides earlier snapshots", () => {
    const plan = planSharedAmountRules([ruleRow({ id: "old", amount: 120, individual: 120, updatedAt: "2026-04-01" }), ruleRow({ id: "new" })]);
    expect(plan.suppressions).toEqual([expect.objectContaining({ sourceRowId: "old", replacementSourceRowId: "new" })]);
    expect(plan.updates).toEqual([]);
  });
  it("is idempotent once applied", () => {
    const rows = [ruleRow({ id: "a", regulator: "OCC", typeCode: "REST", currency: "USD", amount: 5, proceeding: null }), ruleRow({ id: "b", firm: "B", joint: 100, individual: null }), ruleRow({ id: "c", firm: "C", joint: 100, individual: null })];
    const first = planSharedAmountRules(rows);
    expect(first.updates.map((u) => [u.id, u.to])).toEqual([["a", null], ["b", 100], ["c", null]]);
    const applied = rows.map((r) => { const u = first.updates.find((x) => x.id === r.id); return u ? { ...r, amount: u.to, summary: u.summary } : r; });
    expect(planSharedAmountRules(applied)).toEqual({ updates: [], suppressions: [] });
  });
});

describe("adoptOscRows", () => {
  it("gives a changed balance the hash already stored for that respondent and proceeding", () => {
    const record = { contentHash: "new", firmIndividual: "A Co.", rawPayload: JSON.stringify({ proceedingUrl: "p" }) } as Parameters<typeof adoptOscRows>[0][number];
    expect(adoptOscRows([record], [{ contentHash: "h1", firm: "A Co", proceeding: "p", updatedAt: "1" }, { contentHash: "h2", firm: "A Co", proceeding: "p", updatedAt: "2" }])).toBe(1);
    expect(record.contentHash).toBe("h2");
  });
});

describe("dateOscRows", () => {
  const record = (firm: string) => ({
    contentHash: "undated", firmIndividual: firm, dateIssued: OSC_NO_DATE, yearIssued: 1900, monthIssued: 1, rawPayload: JSON.stringify({ proceedingUrl: "p" }),
  }) as Parameters<typeof dateOscRows>[0][number];
  const stored = (contentHash: string, updatedAt: string, dateIssued: string) => ({ contentHash, firm: "A Co", proceeding: "p", updatedAt, dateIssued });
  it("keeps the order date already stored when a tribunal page does not load, and never writes 1900", () => {
    const records = [record("A Co."), record("Never Seen Ltd")];
    expect(dateOscRows(records, [stored("order", "1", "2013-03-27"), stored("notice", "2", "2011-03-29"), stored("bad", "3", OSC_NO_DATE)])).toEqual({ dated: 1, dropped: 1 });
    expect(records).toHaveLength(1);
    expect(records[0]).toMatchObject({ contentHash: "order", dateIssued: "2013-03-27", yearIssued: 2013, monthIssued: 3 });
  });
});

describe("describeFineAmount notes", () => {
  const record = (summary: string) => ({ summary, monetary_penalty_status: "none", amount: null }) as unknown as FineRecord;
  it("says why a case has no amount", () => {
    expect(describeFineAmount(record("Restitution to customers: USD 5.")).value).toBe("Customer restitution, not a fine");
    expect(describeFineAmount(record("It is counted once, on X.")).value).toBe("Shared amount, counted once");
    expect(describeFineAmount(record("Order.")).value).toBe("Non-monetary");
  });
});

describe("verified amount overrides", () => {
  it("never key on a page whose query is what identifies the document, because the database drops it", () => {
    const data = JSON.parse(readFileSync("scripts/corrections/data/verifiedAmountCorrections.json", "utf8")) as { amountOverrides: Array<{ evidenceUrl: string }> };
    expect(data.amountOverrides.map((o) => o.evidenceUrl).filter((url) => url.includes("?") && !/\.pdf\?/i.test(url))).toEqual([]);
  });
});
