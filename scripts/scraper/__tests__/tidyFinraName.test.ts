import { describe, expect, it } from "vitest";
import { tidyFinraName } from "../lib/finraMonthlyFines.js";
import { planTwoFiles } from "../../corrections/tidyFinraRecord.js";

describe("names from FINRA's register", () => {
  it.each([
    ["MERRILL LYNCH; PIERCE; FENNER & SMITH INCORPORATED", "MERRILL LYNCH, PIERCE, FENNER & SMITH INCORPORATED"],
    ["Robinhood Financial; LLC;Robinhood Securities; LLC", "Robinhood Financial, LLC; Robinhood Securities, LLC"],
    ["ROBERT S. MEYER;S. CHERYL BAUMAN", "ROBERT S. MEYER; S. CHERYL BAUMAN"],
    ['DEUTSCHE BANK SECURITIES INC.; ("DBSI")', "DEUTSCHE BANK SECURITIES INC."],
    ["BEAR; STEARNS & CO;. INC.", "BEAR, STEARNS & CO, INC."],
    ["CREDIT SUISSE SECURITIES (USA) LLC", "CREDIT SUISSE SECURITIES (USA) LLC"],
    ["Axos Clearing LLC;1", "Axos Clearing LLC"],
    ["20130", "Traderfield Securities Inc."],
  ])("%s", (raw, tidy) => expect(tidyFinraName(raw)).toBe(tidy));
});

describe("decisions FINRA filed twice", () => {
  const row = (id: string, over = {}) => ({ id, caseNumber: "1", party: "A; INC.", date: "2020-01-01", type: "AWC", url: "u", amount: 5 as number | null, ...over });
  it("hides the second file, keeping the one with the fine", () => {
    expect(planTwoFiles([row("a", { amount: null }), row("b", { party: "A, Inc." })])).toEqual([{ hide: "a", keep: "b" }]);
  });
  it("leaves another case, party, date or kind of document alone", () => {
    expect(planTwoFiles([row("a"), row("b", { caseNumber: "2" }), row("c", { party: "B" }), row("d", { date: "2021-01-01" }), row("e", { type: "Complaint" })])).toEqual([]);
  });
  it("leaves both when their fines differ", () => {
    expect(planTwoFiles([row("a"), row("b", { amount: 9 })])).toEqual([]);
  });
});
