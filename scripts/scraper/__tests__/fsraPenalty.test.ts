import { describe, expect, it } from "vitest";
import { parseFsraPenalty } from "../scrapeFsra.js";

describe("ADGM penalty amounts", () => {
  it("reads the penalty decided on, not client money mentioned later", () => {
    expect(parseFsraPenalty("The Regulator has decided to impose on AC Holding Limited (“AC Holding”) a financial penalty of USD 1,500,000 under section 232. Clients paid USD 558,000,000 to AC Holding.")).toEqual({ amount: 1_500_000, currency: "USD" });
  });
  it("reads the amount after the settlement discount", () => {
    expect(parseFsraPenalty("has decided to impose on FWS Group Ltd a financial penalty of USD 51,000 under section 232. Were it not for this discount, the Regulator would have imposed a financial penalty of USD 63,750, on FWS.").amount).toBe(51_000);
  });
  it("keeps dirham penalties in dirhams", () => {
    expect(parseFsraPenalty("70. the FSRA has decided to impose a total penalty of AED 40,000 on Sarwa, under subsection 9(1)")).toEqual({ amount: 40_000, currency: "AED" });
  });
  it("leaves the amount blank when the notice does not state a decision", () => {
    expect(parseFsraPenalty("Section 54 sets out a maximum of USD 15,000,000.").amount).toBeNull();
  });
});
