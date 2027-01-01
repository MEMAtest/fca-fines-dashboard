import { expect, it } from "vitest";
import verified from "../../corrections/data/verifiedAmountCorrections.json" with { type: "json" };
import { loadVerifiedCorrectionIds } from "../lib/protectVerifiedAmounts.js";

it("reconciles the two disclosure fines without giving the company the director's ban", () => {
  const id = "4e1568bb-edc1-4343-9ee5-9673a388c994";
  const person = verified.corrections.find(r => r.id === id)!;
  const groups = verified.additionalRespondents.filter(r => r.originalId === id);
  expect(groups).toHaveLength(1);
  const group = groups[0];
  expect(group.noticeUrl).toBe(person.evidenceUrl);
  expect(group.currency).toBe("HKD");
  expect(group.regulator).toBe("SFC");
  expect(group.parts).toHaveLength(1);
  expect(group.parts[0]).toMatchObject({
    firm: "Dickson Concepts (International) Limited", amount: 400000,
    breachCategories: ["DISCLOSURE"], breachType: "Breach of disclosure requirements",
  });
  expect(person.newAmount).toBe(1500000);
  expect(person.newAmount! + group.parts[0].amount).toBe(person.expectedAmount);
  expect(loadVerifiedCorrectionIds("eu_fines")).toContain(id);
});
