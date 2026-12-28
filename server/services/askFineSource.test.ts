import { expect, it } from "vitest";
import { FINE_BY_SOURCE_SQL, REPEATED_NOTICE_SQL } from "./askFineSource.js";

it("counts an amount as a fine only where the source or the notice says it is one", () => {
  for (const code of ["SPK", "ECB", "CBI", "TWFSC", "CBUAE"]) expect(FINE_BY_SOURCE_SQL).toContain(`'${code}'`);
  // Ontario lists unpaid debts, and SEC amounts can be repaid profit.
  for (const code of ["OSC", "SEC", "FSCA", "CYSEC", "FMANZ"]) expect(FINE_BY_SOURCE_SQL).not.toContain(`'${code}'`);
  expect(FINE_BY_SOURCE_SQL).toContain("requires_amount_review IS NOT TRUE");
  // A €5,000 penalty stored as €10 million must not reach a total.
  expect(FINE_BY_SOURCE_SQL).toMatch(/regulator='FINFSA' THEN .*to_char\(amount_original/);
});

it("never counts a threat, an offer or an appeal as a fine", () => {
  // BaFin can threaten a payment; Denmark's notices are offers until accepted; Finland repeats a fine when an appeal is heard.
  expect(FINE_BY_SOURCE_SQL).toMatch(/regulator='BaFin' THEN .*ordnungsgeld/);
  expect(FINE_BY_SOURCE_SQL).toMatch(/regulator='FTDK' THEN .*accepteret/);
  expect(FINE_BY_SOURCE_SQL).toMatch(/regulator='FINFSA' THEN .*breach_type !~\* 'appeal'/);
});

it("holds back only a second copy of the same notice, and keeps every other regulator", () => {
  expect(REPEATED_NOTICE_SQL).toContain("ELSE false END) IS NOT TRUE");
  expect(REPEATED_NOTICE_SQL.match(/WHEN regulator='(\w+)'/g)).toHaveLength(2);
  // Two fines on one day have pages ending _1 and _2, so only the English page of the first is a copy.
  expect(REPEATED_NOTICE_SQL).toContain("(_en|_1)?");
});
