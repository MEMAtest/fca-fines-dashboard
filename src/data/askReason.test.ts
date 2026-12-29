import { expect, it } from "vitest";
import { isEnglish, reasonFor, themeWords } from "./askReason.js";

const fca = (firm: string, reason: string, topics: string[] = []) => reasonFor({ regulator: "FCA", firm, reason, topics });

it("says what the firm got wrong instead of quoting rule numbers", () => {
  expect(fca("Monzo Bank Limited", "This Final Notice refers to breaches of PRIN 3 and s.55L of FSMA related to conduct in the retail banks sector. We imposed a financial penalty.", ["AML", "PRINCIPLES"]))
    .toBe("Monzo Bank Limited did not have adequate controls and risk management and broke a requirement placed on its permission. The case concerned money laundering controls.");
  expect(fca("Deutsche Bank AG", "For breaching Principles 5, 3 and 11 of the Authority's Principles for Businesses.", ["PRINCIPLES"]))
    .toBe("Deutsche Bank AG fell short of proper standards of market conduct, did not have adequate controls and risk management and was not open and co-operative with regulators.");
  expect(fca("Jane Example", "For breaching Statement of Principle 7.")).toBe("Jane Example did not take reasonable steps to make sure the business followed the rules.");
});
it("keeps the regulator's own words where they already explain it", () => {
  expect(fca("Tesco Personal Finance plc", "This Final Notice refers to Tesco Bank’s breach of FCA Principle 2 for failing to exercise due skill, care and diligence in protecting its personal current account holders against a cyber attack. We imposed a financial penalty of £16.4 million."))
    .toBe("The FCA acted against Tesco Personal Finance plc for failing to exercise due skill, care and diligence in protecting its personal current account holders against a cyber attack.");
  expect(fca("Barclays Bank Plc", "This Final Notice refers to a breach of Principle 2 (skill, care and diligence) of the Authority’s Principles for Businesses. Barclays’ breach relates to its failures to manage adequately the money laundering risks of one of its corporate customers."))
    .toBe("Barclays’ breach relates to its failures to manage adequately the money laundering risks of one of its corporate customers.");
});
it("does not read a rule that someone else broke as this person's failing", () => {
  const said = fca("Simon Example", "This Final Notice refers to breaches of APER 7 related to the failure to ensure compliance with PRIN 3 in the trading firms sector.");
  expect(said).toContain("did not take reasonable steps to make sure the business followed the rules");
  expect(said).not.toContain("adequate controls");
});
it("does not guess a number from a longer rule reference", () => {
  expect(fca("Alex Example", "This Final Notice refers to breaches of COCON 2.2.1R related to failing to act with integrity in the Investment Adviser sector.")).toBe("Alex Example did not act with integrity.");
});
it("uses the subject when the wording is only an amount, or is not in English", () => {
  expect(reasonFor({ regulator: "FRB", firm: "Example Bank", reason: "Example Bank — Civil Money Penalty, $58,000,000 by the Federal Reserve Board.", topics: ["MONETARY_SANCTION"] })).toBe("");
  expect(reasonFor({ regulator: "BaFin", firm: "Nomura", reason: "Die Finanzaufsicht Bafin hat eine Geldbuße gegen die Nomura Holdings Inc. festgesetzt.", topics: ["DISCLOSURE"] })).toBe("The case concerned disclosure to investors or regulators.");
  expect(reasonFor({ regulator: "CBI", firm: "Bank of Ireland", reason: "Bank of Ireland fined €24,500,000 by CBI for Tracker mortgage redress failings", topics: ["CONDUCT"] })).toBe("The case concerned tracker mortgage redress failings.");
  expect(isEnglish("Decisión por la que se publica la sanción")).toBe(false);
});
it("never offers a rulebook or a kind of firm as the reason", () => {
  expect(reasonFor({ regulator: "SEBI", firm: "Example", reason: "Order in the matter of Example Limited", topics: ["PRINCIPLES", "BANKING", "SUPERVISORY_SANCTION"] })).toBe("");
  expect(themeWords("AML")).toBe("money laundering controls");
});
it("never confuses the three sets of numbered principles", () => {
  expect(fca("John Wood Group PLC", "The Final Notice refers to breaches of the Listing Rules and Listing Principle 1 relating to the publication of misleading information. We imposed a financial penalty."))
    .toBe("John Wood Group PLC broke the rules for listed companies. The case concerned the publication of misleading information.");
  expect(fca("John Example", "For breaching Principle 4 of the Authority's Statement of Principles for Approved Persons.")).toBe("John Example was not open and co-operative with regulators.");
  expect(fca("John Example", "This Final Notice refers to breaches of APER Principle 7.")).toBe("John Example did not take reasonable steps to make sure the business followed the rules.");
});
it("does not pin another party's breach on the person named", () => {
  expect(fca("John Example", "This Final Notice refers to breaches of Statement of Principle 6 related to Acme Ltd's breaches of CASS.")).not.toContain("client money");
  expect(fca("John Example", "This Final Notice refers to John Example's involvement in Acme Ltd's breach of Principle 1.")).toBe("John Example was involved in a breach of the rules.");
  expect(fca("John Example", "This Final Notice refers to Acme Ltd's breach of Principle 1.")).not.toContain("John Example did not");
});
it("does not call a ban a fine, or a denial a reason", () => {
  expect(fca("John Example", "This Final Notice refers to a prohibition for failing to act with integrity.")).toBe("The FCA acted against John Example for failing to act with integrity.");
  expect(fca("Acme Ltd", "This Final Notice refers to breaches of PRIN 3. This is not a case where we found the firm failed to treat customers fairly.")).toBe("Acme Ltd did not have adequate controls and risk management.");
});
it("says when a decision is not final", () => {
  expect(fca("James Example", "FCA decides to fine and ban James Example Last updated: 12/10/2023 Mr Example has referred his Decision Notice to the Upper Tribunal where he will present his case. Any findings in the Decision Notice are therefore provisional and reflect the FCA’s belief as to what occurred."))
    .toBe("FCA decides to fine and ban James Example. The decision was referred to the Upper Tribunal, so it is not final on this record.");
});
it("gives the reason for a French case, not its name and fine again", () => {
  expect(reasonFor({ regulator: "AMF", firm: "MC Finances", reason: "Fine on MC Finances: €300,000. In its decision of 8 December 2026, the Enforcement Committee imposed fines on MC Finances and its director for breaches of their obligations.", topics: [] }))
    .toBe("In its decision of 8 December 2026, the Enforcement Committee imposed fines on MC Finances and its director for breaches of their obligations.");
});
