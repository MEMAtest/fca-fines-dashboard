import { expect, it } from "vitest";
import { FINE_BY_SOURCE_SQL } from "./askFineSource.js";

it("counts an amount as a fine only where the source or the notice says it is one", () => {
  for (const code of ["SPK", "ECB", "CBI", "BaFin", "TWFSC", "CBUAE"]) expect(FINE_BY_SOURCE_SQL).toContain(`'${code}'`);
  // Ontario lists unpaid debts, and SEC amounts can be repaid profit.
  for (const code of ["OSC", "SEC", "FSCA", "CYSEC", "FMANZ"]) expect(FINE_BY_SOURCE_SQL).not.toContain(`'${code}'`);
  expect(FINE_BY_SOURCE_SQL).toContain("requires_amount_review IS NOT TRUE");
  // A €5,000 penalty stored as €10 million must not reach a total.
  expect(FINE_BY_SOURCE_SQL).toMatch(/regulator='FINFSA' THEN .*to_char\(amount_original/);
});
