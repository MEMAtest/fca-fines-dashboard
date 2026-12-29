import { describe, expect, it, vi } from "vitest";
import type { UKEnforcementSeedRecord } from "../data/ukEnforcementSeed.js";
import { readFcaNotice, withFcaNotices } from "../lib/fcaNotice.js";
import { frcSanction } from "../lib/frcSanction.js";

describe("FRC sanctions", () => {
  it.each([
    ["The fine is what is left after the discount", "A financial sanction of £6,500,000, discounted by 25% for admissions and early disposal to £4,875,000 and a severe reprimand. The partner: a financial sanction of £140,000 discounted to £105,000.", 4_875_000],
    ["the headline leads, the detail follows", "KPMG fined £5 million. Sanctions: a fine of £5 million (discounted for settlement to £4 million).", 4_000_000],
    ["a figure already discounted is kept", "A financial penalty of £6,050,000 (discounted from £11 million, by 10% for exceptional co-operation).", 6_050_000],
    ["costs are not a fine", "Baker Tilly received a reprimand and a fine of £750,000. It must also pay costs of £450,000.", 750_000],
    ["no fine at all", "He was excluded for 20 years and has paid £450,000 in respect of the costs of the investigation.", null],
    ["each firm has its own sum", "Sanctions against three audit firms. A financial sanction of £60,000 discounted to £42,000.", null],
  ])("%s", (_name, text, sum) => expect(frcSanction(text, true)).toBe(sum));

  it("does not give a person the list leaves unnamed someone else's fine", () => {
    expect(frcSanction("KPMG has been fined £6 million. Its partner has been fined £100,000.", false)).toBeNull();
    expect(frcSanction("He has been fined £60,000 (reduced to £57,000 for settlement).", false)).toBe(57_000);
  });
});

const notice = (action: string) => `FINAL NOTICE To: A Person 1. ACTION 1.1 For the reasons given in this Notice, the Authority hereby: ${action}`;

describe("FCA final notices", () => {
  it.each([
    ["(1) imposes on Mr Lee a financial penalty of £32,700 pursuant to section 66; and (2) makes an order prohibiting Mr Lee from any function.", 32_700, "barred (from regulated financial services work)"],
    ["makes an order prohibiting Mr Lee from performing any function.", null, "barred (from regulated financial services work)"],
    ["publishes a statement of Mr Lee's misconduct. Were it not for his means, the Authority would have imposed a financial penalty of £90,000.", null, "censured"],
    ["refuses the application made by Lee Ltd for permission.", null, "application refused"],
    ["cancels the Part 4A permission granted to Lee Ltd.", null, "licence cancelled (the FCA ended its permission)"],
  ])("%s", (action, amount, outcome) => expect(readFcaNotice(notice(action))).toEqual({ amount, outcome }));

  it("opens only recent notices stored without a sum, and keeps one it cannot read as it was", async () => {
    const record = (name: string, date: string, amount: number | null = null) =>
      ({ regulator: "FCA", firmIndividual: name, dateIssued: date, amount, summary: `Final Notice: ${name}.`, noticeUrl: `https://www.fca.org.uk/publication/final-notices/${name}.pdf` }) as UKEnforcementSeedRecord;
    const read = vi.fn(async (url: string) => {
      if (url.includes("broken")) throw new Error("404");
      return notice("cancels the Part 4A permission granted to the firm.");
    });
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const out = await withFcaNotices([record("new", "2026-12-01"), record("old", "2020-01-01"), record("fined", "2026-12-01", 5), record("broken", "2026-12-02")], read, new Date("2026-12-29"), 0);
    expect(read).toHaveBeenCalledTimes(2);
    expect(out.map(({ summary }) => summary.includes(" Outcome in the FCA's notice: licence cancelled"))).toEqual([true, false, false, false]);
    expect(warn).toHaveBeenCalledOnce();
    warn.mockRestore();
  });
});
