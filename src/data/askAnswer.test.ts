import { expect, it } from "vitest";
import { directAnswer } from "./askAnswer.js";
import type { Answer } from "./ask.js";

const records = [{ id: "1", firm: "Monzo Bank Limited", day: "2025-07-08", amount: 21091300, regulator: "FCA", url: "" }];
const answer = { n: 1, priced: 1, total: 21091300, largest: { day: "2025-07-08", regulator: "FCA", firm: "Monzo Bank Limited", amount: 21091300, url: "" }, regulators: [], years: [], names: [{ label: "Monzo Bank Limited", n: 1, total: 21091300 }], themes: [{ label: "AML", n: 1, total: 0 }], records } as unknown as Answer;
const none = { ...answer, n: 0, priced: 0, total: 0, largest: null, names: [], themes: [], records: [] } as unknown as Answer;
const options = { firm: "Monzo", fines: true, byValue: false, theme: (code: string) => (code === "AML" ? "Money laundering" : code) };

it("answers the question that was asked in one sentence", () => {
  expect(directAnswer("whether", answer, options)).toBe("Yes. We hold 1 fine record for Monzo, with £21,091,300 disclosed.");
  expect(directAnswer("largest", answer, options)).toContain("£21,091,300: Monzo Bank Limited, FCA, 8 July 2025");
  expect(directAnswer("latest", answer, options)).toContain("Monzo Bank Limited, FCA, 8 July 2025");
  expect(directAnswer("when", answer, options)).toBe("On 8 July 2025.");
  expect(directAnswer("why", answer, options)).toContain("money laundering");
  expect(directAnswer("firms", answer, { ...options, firm: "", byValue: true })).toContain("Monzo Bank Limited (£21,091,300)");
});
it("never turns missing records into a clean bill of health", () => {
  expect(directAnswer("whether", none, options)).toBe("We hold no matching fine records for Monzo. That does not prove there have been none.");
  expect(directAnswer("largest", none, options)).toBe("");
  expect(directAnswer("largest", { ...answer, largest: null } as unknown as Answer, options)).toContain("can’t say which is largest");
});
it("shows large totals in whole pounds", () => {
  expect(directAnswer("whether", { ...answer, total: 4917559950.4 } as unknown as Answer, options)).toContain("£4,917,559,950 disclosed");
});
