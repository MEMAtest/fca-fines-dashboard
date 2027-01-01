import { describe, expect, it } from "vitest";
import { getBoRegisterReview } from "./boRegisterReview.js";
import { beneficialOwnershipRegisterRisk } from "./beneficialOwnershipRegisters.js";
import { boRegisterSignal, getBoRegister } from "./boRegisters.js";

describe("reviewed beneficial-ownership register wording", () => {
  it("says the US register covers foreign companies only, with an official source", () => {
    const review = getBoRegisterReview("us")!;
    expect(review.sourceUrl).toBe("https://www.fincen.gov/boi");
    expect(boRegisterSignal("US")).toBe("Restricted, foreign companies only (live since 2024)");
    const evidence = beneficialOwnershipRegisterRisk("US");
    expect(evidence.label).toBe(review.label);
    expect(evidence.explanation).toBe(review.note);
    expect(evidence.sourceUrl).toBe(review.sourceUrl);
  });

  it("changes no figure that a score reads", () => {
    const evidence = beneficialOwnershipRegisterRisk("US");
    expect(evidence).toMatchObject({ risk: 2, tier: "cdd-accessible", fullEconomy: true });
    expect(getBoRegister("US")).toMatchObject({ status: "live-restricted" });
  });

  it("leaves other countries as the source records them", () => {
    expect(getBoRegisterReview("GB")).toBeUndefined();
    expect(boRegisterSignal("GB")).toBe("Public (live since 2016)");
  });
});
