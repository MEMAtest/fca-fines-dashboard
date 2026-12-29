import { describe, expect, it } from "vitest";
import { assignFinraFines, buildFineIndex, REVIEWED_PRESS_FINES, storedFinraFineRows } from "../lib/finraMonthlyFines.js";

describe("FINRA fines announced without a case number", () => {
  it("lists each case and party once, with a sum and a report after the decision", () => {
    const keys = REVIEWED_PRESS_FINES.map((row) => `${row.caseNumber}|${row.party}`);
    expect(new Set(keys).size).toBe(keys.length);
    for (const row of REVIEWED_PRESS_FINES) {
      expect(row.fine, row.caseNumber).toBeGreaterThanOrEqual(5_000);
      expect(row.report > row.date!.slice(0, 7), row.caseNumber).toBe(true);
    }
  });

  it("gives the firm its fine under either spelling, and nobody else on the case", () => {
    const record = (party: string) => ({ caseNumber: "2020066971201", party, documentType: "AWC", date: "2021-06-30" });
    const records = [record("Robinhood Financial LLC"), record("Robinhood Financial; LLC"), record("Somebody Else")];
    const fines = assignFinraFines(records, buildFineIndex(storedFinraFineRows()));
    expect(records.map((item) => fines.get(item)?.fine ?? null)).toEqual([57_000_000, 57_000_000, null]);
  });

  it("puts the total on a row that names several firms", () => {
    const row = { caseNumber: "2014043592001", party: "RAYMOND JAMES FINANCIAL SERVICES; INC.;RAYMOND JAMES & ASSOCIATES; INC.", documentType: "AWC", date: "2016-05-18" };
    const busby = { ...row, party: "LINDA L. BUSBY" };
    const fines = assignFinraFines([row, busby], buildFineIndex(storedFinraFineRows()));
    expect(fines.get(row)?.fine).toBe(17_000_000);
    expect(fines.get(busby)?.fine).not.toBe(17_000_000);
  });
});
