import { describe, expect, it } from "vitest";
import { readFrbPenalty } from "../lib/frbPenalty.js";
import { needsOrderRead, type FrbCsvRow } from "../scrapeFrb.js";

const order = (name: string, sum: string) => `UNITED STATES OF AMERICA BEFORE THE BOARD OF GOVERNORS In the Matter of ${name} Order of Assessment of a Civil Money Penalty. The bank shall pay a civil money penalty in the amount of ${sum}, which shall be remitted.`;

describe("readFrbPenalty", () => {
  it("takes the sum from the order that names this party", () => {
    const orders = [order("AMBOY BANK Old Bridge", "$28,000"), order("BANK OF CLARKE COUNTY Berryville", "$5,500")];
    expect(readFrbPenalty("Amboy Bank, Old Bridge, New Jersey", "", orders)).toBe(28_000);
    expect(readFrbPenalty("Bank of Clarke County, Berryville, Virginia", "", orders)).toBe(5_500);
  });
  it("falls back to the release when it gives an exact sum for this party", () => {
    const release = "The Board announced that it had prohibited Kevin Kavanaugh from banking and fined him $125,000. The Board also fined Example Bancorp $67.8 million for its controls.";
    expect(readFrbPenalty("Kevin Kavanaugh", release, [])).toBe(125_000);
    expect(readFrbPenalty("Example Bancorp", release, [])).toBe(67_800_000);
  });
  it("gives nothing for a rounded sum, another party's fine or two different sums", () => {
    expect(readFrbPenalty("Regions Bank", "The Board fined Regions Bank approximately $2.95 million.", [])).toBeNull();
    expect(readFrbPenalty("Ronald D. Paul", "The Board fined EagleBank $9.5 million.", [])).toBeNull();
    expect(readFrbPenalty("Amboy Bank", "", [order("AMBOY BANK", "$28,000"), order("AMBOY BANK", "$30,000")])).toBeNull();
  });
});

describe("needsOrderRead", () => {
  const row = { effectiveDate: "2027-01-05", terminationDate: "", individual: "", individualAffiliation: "", bankingOrganization: "A Bank", action: "Civil Money Penalty", url: "https://www.federalreserve.gov/newsevents/pressreleases/enforcement20270107a.htm", name: "", note: "" } satisfies FrbCsvRow;
  it("opens only new fines the list gives no sum for", () => {
    expect(needsOrderRead(row)).toBe(true);
    expect(needsOrderRead({ ...row, action: "Civil Money Penalty $5,000" })).toBe(false);
    expect(needsOrderRead({ ...row, action: "Written Agreement" })).toBe(false);
    expect(needsOrderRead({ ...row, effectiveDate: "2024-01-05" })).toBe(false);
  });
});
