import { describe, expect, it } from "vitest";
import { getBoRegisterReview } from "./boRegisterReview.js";
import { beneficialOwnershipRegisterRisk } from "./beneficialOwnershipRegisters.js";
import { boRegisterSignal, getBoRegister } from "./boRegisters.js";
import { computeCountryRiskV3 } from "./countryRiskV3.js";
import snapshots from "./scoreSnapshots.json" with { type: "json" };

const history = snapshots as Array<{ date: string; scores: Record<string, number> }>;
const published = history[history.length - 1];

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

  it("dates the change from March 2025, when the exemption began, not only from the final rule", () => {
    const { note } = getBoRegisterReview("US")!;
    expect(note).toContain("since March 2025");
    expect(note).toContain("14 August 2026");
  });

  it("counts the register as covering part of the economy, like any other partial register", () => {
    const evidence = beneficialOwnershipRegisterRisk("US");
    // 2.0 for a register a regulated firm can read, plus 2.0 because most companies sit outside it.
    expect(evidence).toMatchObject({ risk: 4, tier: "cdd-accessible", fullEconomy: false });
    expect(getBoRegister("US")).toMatchObject({ status: "live-restricted" });
  });

  it("leaves the country rating alone", () => {
    const result = computeCountryRiskV3("US");
    expect(result.score).toBe(published.scores.US);
  });

  it("leaves other countries as the source records them", () => {
    expect(getBoRegisterReview("GB")).toBeUndefined();
    expect(boRegisterSignal("GB")).toBe("Public (live since 2016)");
  });
});
