import { expect, it } from "vitest";
import { directAnswer } from "./askAnswer.js";
import type { Answer } from "./ask.js";

const records = [{ id: "1", firm: "Monzo Bank Limited", day: "2025-07-08", amount: 21091300, regulator: "FCA", url: "" }];
const answer = { n: 1, priced: 1, total: 21091300, largest: { day: "2025-07-08", regulator: "FCA", firm: "Monzo Bank Limited", amount: 21091300, url: "" }, regulators: [], years: [], names: [{ label: "Monzo Bank Limited", n: 1, total: 21091300 }], themes: [{ label: "AML", n: 1, total: 0 }], records } as unknown as Answer;
const none = { ...answer, n: 0, priced: 0, total: 0, largest: null, names: [], themes: [], records: [] } as unknown as Answer;
const options = { firm: "Monzo", fines: true, byValue: false };

it("answers the question that was asked in one sentence", () => {
  expect(directAnswer("whether", answer, options)).toBe("Yes. We hold 1 fine record for Monzo, with £21,091,300 disclosed.");
  expect(directAnswer("largest", answer, options)).toContain("£21,091,300: Monzo Bank Limited, FCA, 8 July 2025");
  expect(directAnswer("latest", answer, options)).toContain("Monzo Bank Limited, FCA, 8 July 2025");
  expect(directAnswer("when", answer, options)).toBe("On 8 July 2025.");
  expect(directAnswer("why", answer, options)).toBe("The FCA record gives the outcome but not the reason. The official notice has the detail.");
  expect(directAnswer("firms", answer, { ...options, firm: "", byValue: true })).toContain("Monzo Bank Limited (£21,091,300)");
});
it("dates the largest record when the question before was about the largest", () => {
  const newer = { ...answer, n: 2, records: [{ ...answer.records[0], day: "2022-12-08" }] } as unknown as Answer;
  expect(directAnswer("when", newer, { ...options, byValue: true })).toBe("The largest, £21,091,300 for Monzo Bank Limited, was on 8 July 2025.");
});
it("does not call a total shared by unnamed firms the largest fine", () => {
  const mixed = { ...answer, n: 2, records: [{ ...answer.records[0], firm: "Unnamed party (SEC)", regulator: "SEC", amount: 865800000 }, answer.records[0]] } as unknown as Answer;
  expect(directAnswer("largest", mixed, { ...options, byValue: true })).toBe("The largest against a named firm is £21,091,300: Monzo Bank Limited, FCA, 8 July 2025. A larger SEC record, £865,800,000, does not name one firm.");
});
it("explains one record in words, and several by what comes up most", () => {
  const one = { ...answer, records: [{ ...answer.records[0], reason: "This Final Notice refers to breaches of PRIN 3 and s.55L of FSMA related to conduct in the retail banks sector. We imposed a financial penalty.", topics: ["AML", "PRINCIPLES"] }] } as unknown as Answer;
  expect(directAnswer("why", one, options)).toBe("According to the FCA record: Monzo Bank Limited did not have adequate controls and risk management and broke a requirement placed on its permission. The case concerned money laundering controls.");
  const many = { ...one, n: 9, themes: [{ label: "PRINCIPLES", n: 6, total: 0 }, { label: "AML", n: 5, total: 0 }, { label: "GOVERNANCE", n: 2, total: 0 }], largest: { ...one.largest!, reason: one.records[0].reason, topics: ["AML"] } } as unknown as Answer;
  const said = directAnswer("why", many, options);
  expect(said).toContain("The subject that comes up most is money laundering controls (5 records), then governance (2).");
  expect(said).toContain("The largest, £21,091,300 from the FCA on 8 July 2025: Monzo Bank Limited did not have adequate controls");
  expect(said).not.toMatch(/PRIN|FSMA|plain english/i);
});
it("never turns missing records into a clean bill of health", () => {
  expect(directAnswer("whether", none, options)).toBe("We hold no matching fine records for Monzo. That does not prove there have been none.");
  expect(directAnswer("largest", none, options)).toBe("");
  expect(directAnswer("largest", { ...answer, largest: null } as unknown as Answer, options)).toContain("can’t say which is largest");
});
it("shows large totals in whole pounds", () => {
  expect(directAnswer("whether", { ...answer, total: 4917559950.4 } as unknown as Answer, options)).toContain("£4,917,559,950 disclosed");
});
