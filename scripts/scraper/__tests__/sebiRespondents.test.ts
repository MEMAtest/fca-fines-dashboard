import { describe, expect, it } from "vitest";
import verified from "../../corrections/data/verifiedAmountCorrections.json" with { type: "json" };
import { loadVerifiedCorrectionIds } from "../lib/protectVerifiedAmounts.js";
import { convertToGbp, convertToEur } from "../lib/euFineHelpers.js";

describe("SEBI order 106596, page 27", () => {
  const id = "6bc7c949-e4a1-4409-8e09-284d0411fe3b";
  it("assigns one lakh per noticee, preserving the existing partner record", () => {
    const original = verified.corrections.find(row => row.id === id)!;
    const group = verified.additionalRespondents.find(row => row.originalId === id)!;
    expect(group.currency).toBe("INR");
    expect(group.regulator).toBe("SEBI");
    expect(group.documentUrl).toBe(original.evidenceUrl);
    expect(original).toMatchObject({ expectedAmount: null, currency: "INR", newAmount: 100000 });
    expect(loadVerifiedCorrectionIds("eu_fines")).toContain(id);
    expect(new Set(group.parts.map(part => part.firm)).size).toBe(3);
    expect(group.parts.map(part => part.amount)).toEqual([100000,100000,100000]);
    expect([original.quote, ...group.parts.map(part => part.quote)].map(text =>
      text.match(/noticee (\d)/)?.[1]).sort()).toEqual(["1","2","3","4"]);
    for (const convert of [convertToGbp, convertToEur]) {
      expect(convert(100000, "INR")).toBeGreaterThan(0);
      expect(convert(100000, "INR")).toBeLessThan(100000);
    }
  });
});
