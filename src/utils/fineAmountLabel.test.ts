import { describe, expect, it } from "vitest";
import type { FineRecord } from "../types.js";
import { describeFineAmount } from "./fineAmountLabel.js";

const label = (fields: Partial<FineRecord>) => describeFineAmount({ amount: 0, ...fields } as FineRecord);

describe("describeFineAmount", () => {
  it("shows a figure only for a disclosed fine", () => {
    expect(label({ amount: 76400, monetary_penalty_status: "disclosed" })).toMatchObject({ state: "disclosed", value: expect.stringContaining("£") });
  });

  it("never calls an unknown, hidden or unchecked amount non-monetary", () => {
    expect(label({ amount: 5, requires_amount_review: true, monetary_penalty_status: "disclosed" }).value).toBe("Fine amount under review");
    expect(label({ amount_disclosed: false }).value).toBe("Amount not disclosed");
    expect(label({ monetary_penalty_status: "unknown" }).value).toBe("Fine details unavailable");
    expect(label({ monetary_penalty_status: "none" }).value).toBe("Non-monetary");
  });

  it("says what a case with no fine came to, whatever the document looks like", () => {
    const says = (summary: string, status: FineRecord["monetary_penalty_status"] = "none") => label({ summary, monetary_penalty_status: status });
    expect(says("AWC. Outcome in FINRA's report for June 2005: barred.")).toEqual({ state: "non-monetary", value: "Barred" });
    expect(says("Outcome in FINRA's report for June 2005: Ann Lee censured and suspended; B, Inc. expelled.").value).toBe("Expelled");
    expect(says("Outcome in FINRA's report for June 2005: ordered to repay customers.").value).toBe("Repayment, not a fine");
    expect(says("Complaint only: these are accusations, and this document decides nothing.")).toEqual({ state: "pending", value: "Complaint only" });
    // A settlement we could not find must never read as "no fine".
    expect(says("Letter of Acceptance, Waiver and Consent. Outcome not published: FINRA's monthly reports do not list this decision.")).toEqual({ state: "unknown", value: "Outcome not published" });
    expect(says("CIRO notice. Outcome not stated: CIRO's headline does not give the result.")).toEqual({ state: "unknown", value: "Outcome not stated" });
    expect(says("SEC charges A. Outcome not final: penalty left to the court.")).toEqual({ state: "pending", value: "Penalty left to the court" });
    // The FCA's own words. A tribunal may have ruled since, so the label does not say the case is still open.
    expect(says("The FCA has decided to fine A £742,700. A has referred the Decision Notice to the Upper Tribunal where A will present a case.")).toEqual({ state: "pending", value: "Referred to a tribunal" });
    expect(says("Outcome in the regulator's record: action against staff, not against the firm.")).toEqual({ state: "non-monetary", value: "Action against staff" });
    const read = (words: string) => says(`Outcome in the regulator's record: ${words}.`).value;
    expect(["a warning", "censured", "licence cancelled", "banned", "a court sentence with no fine", "an agreed payment under an undertaking, not a fine", "an order", "a binding instruction"].map(read))
      .toEqual(["Warning", "Censured", "Licence removed", "Barred", "Court sentence", "Agreed payment", "Order, not a fine", "Instruction"]);
    expect(read("a financial sanction, with no amount published")).toBe("Amount not disclosed");
    expect(label({ amount: 76400, monetary_penalty_status: "disclosed", summary: "Complaint only: x" }).state).toBe("disclosed");
  });

  it.each([
    ["fined, amount given in the regulator's notice", "Amount in the notice"],
    ["a sanction whose decision is no longer published", "Decision no longer online"],
    ["application refused (the FCA)", "Application refused"],
    ["court proceedings started (against the firm)", "Court case started"],
    ["reprimanded", "Reprimand"],
    ["licence cancelled (the FCA refused to undo it)", "Licence removed"],
    ["barred (from regulated financial services work)", "Barred"],
    ["publicly named for a breach, with no fine", "Named publicly, no fine"],
    ["immunity from a fine, for reporting the cartel", "Immunity, no fine"],
    ["a procedural ruling (stay motion dismissed)", "Procedural step"],
    ["action against others (a USD 40,000 penalty on a director, this company was not fined)", "Others fined or barred, not this firm"],
    ["a correction notice (the date of an earlier order)", "Correction to an order"],
    ["a court challenge to a fine of CZK 450,000, counted once, on the 2019 entry", "Court challenge to a fine"],
    ["fine struck out (the FDIC withdrew this USD 1,200 penalty in September 1993)", "Fine struck out"],
    ["case dropped (penalty notice withdrawn)", "Case dropped"],
    ["violations found, penalties still to be set", "Penalty still to be set"],
    ["earlier order ended (earlier penalty order terminated)", "Earlier order ended"],
    ["bank closed (the FDIC was appointed receiver)", "Bank closed"],
    ["cleared (on appeal)", "Cleared"],
  ])("reads the recorded outcome '%s'", (phrase, value) => {
    expect(label({ amount: null, monetary_penalty_status: "unknown", summary: `A case. Outcome in the regulator's record: ${phrase}.` } as never).value).toBe(value);
  });

  it("reads the Chilean collectors' own sentences", () => {
    const says = (summary: string) => label({ amount: null, monetary_penalty_status: "undisclosed", summary } as never).value;
    expect(says("A written warning (amonestación escrita) was imposed with no fine.")).toBe("Warning");
    expect(says("The fine amount could not be read reliably from the register entry or decision text.")).toBe("Amount in the notice");
  });
});
