import { describe, expect, it } from "vitest";
import type { FineRecord } from "../types.js";
import { decisionKind } from "./decisionKind.js";
import { describeFineAmount } from "./fineAmountLabel.js";

const kind = (heading: string, summary = "") => decisionKind(heading, summary)?.value ?? null;

describe("decisionKind", () => {
  it.each([
    ["Removal/Prohibition Order", "Barred"],
    ["Cease and Desist / Consent Orders", "Order, not a fine"],
    ["Written Agreement", "Agreement, not a fine"],
    ["Voluntary Termination of Deposit Insurance", "Deposit insurance ended"],
    ["Section 19 Letters", "Permission decision"],
    ["Notice of Intent", "Proposed action"],
    ["Order for Restitution", "Repayment, not a fine"],
    ["Withdrawal of CIF licence", "Licence ended"],
    ["Withdrawal of suspension of CIF authorisation", "Suspension lifted"],
    ["Suspension of trading of shares", "Trading suspended"],
    ["Exception from a mandatory obligation to submit to takeover bid", "Takeover decision"],
    ["CBN Revokes Licenses of 46 Microfinance Banks", "Licence removed"],
    // A penalty comes first: the case is a fine whose sum we do not have.
    ["Assessment of Civil Money Penalty;Removal/Prohibition Order", "Amount not disclosed"],
    ["Conclusión disciplinaria: Multa", "Amount not disclosed"],
  ])("%s is %s", (heading, value) => expect(kind(heading)).toBe(value));

  it("uses the summary only when the heading says nothing, and says nothing rather than guess", () => {
    expect(kind("A Fund plc", "The Authority decided to proceed with the cancellation of the Scheme's licence.")).toBe("Licence removed");
    expect(kind("Data protection case", "An email was sent to the wrong person.")).toBeNull();
    expect(kind("Securities / Supervisory Violations", "Die Bank muss angemessene Maßnahmen ergreifen.")).toBe("Order, not a fine");
  });

  it("does not count a fine that was struck out, and never hides a sum that stands", () => {
    const label = (fields: Partial<FineRecord>) => describeFineAmount({ amount: 0, ...fields } as FineRecord);
    expect(label({ breach_type: "Fine € 70.000 - ANNULED", monetary_penalty_status: "undisclosed" }).value).toBe("Fine struck out");
    expect(label({ breach_type: "Removal/Prohibition Order", monetary_penalty_status: "unknown" })).toEqual({ state: "non-monetary", value: "Barred" });
    expect(label({ breach_type: "Removal/Prohibition Order", amount: 5000, monetary_penalty_status: "disclosed" }).state).toBe("disclosed");
  });

  it("tells a censure from a warning, and reads Mexico's register", () => {
    expect(decisionKind("Public Censure", null)?.value).toBe("Censured");
    expect(decisionKind("LGOAAC - Prevención de Lavado de Dinero", "A, S.A.: Cancelación del registro. LGOAAC")?.value).toBe("Licence removed");
    expect(decisionKind("LMV - Oferta", "B, S.A.: Suspensión. LMV")?.value).toBe("Suspended");
    expect(decisionKind("LMV - Actuar en contra de sus clientes", "C: Inhabilitación. LMV - Actuar")?.value).toBe("Barred");
    const label = (summary: string) => describeFineAmount({ amount: 0, summary, monetary_penalty_status: "none" } as FineRecord).value;
    expect(label("D, S.A. DE C.V.: N/A. LMV - Prevención de lavado de dinero")).toBe("Outcome not stated");
    expect(label("E was sanctioned (the sanction type is not stated in the register entry) by Chile's CMF.")).toBe("Outcome not stated");
  });
});
