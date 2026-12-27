import { expect, it } from "vitest";
import { NameIndex } from "../../src/data/askNames.js";
import { understand } from "../../src/data/askUnderstanding.js";
import { parseAsk } from "../../src/data/ask.js";
import { relationship } from "../../src/data/askRelationships.js";
import { askQuery, widerQuestion } from "./ask.js";

const recorded = [
  ["Deutsche Bank AG", 40], ["Deutsche Bank Securities Inc.", 12], ["Barclays Bank Plc", 9], ["Barclays Capital Inc.", 22], ["HSBC Bank plc", 6], ["HSBC UK Bank plc", 2],
  ["Monzo Bank Limited", 1], ["Test Bank", 2], ["TEST BANK LTD", 1], ["Testament Holdings Ltd", 1],
] as const;
const names = new NameIndex(recorded.map(([name, n]) => ({ raw: name.toLowerCase(), name, n })));
const ask = (text: string, params = new URLSearchParams()) => understand(text, params, names);

it.each(["Monzo Bank", "How much was Monzo fined?", "How much did the FCA fine Monzo?", "Monzo Bank Limited", "How much has Monzo Bank been fined?", "What did the FCA fine Monzo?", "How much was Monzo Bank Ltd. fined?", "How much were Monzo’s fines?"])("finds the company however the question is put: %s", (text) => {
  const p = dialogue(text);
  expect(p.firm).toBe("Monzo Bank Limited");
  expect(askQuery({ ask: p.params.get("q")! }, names)?.params).toContainEqual(["monzo bank limited"]);
});
it("offers a close name instead of choosing it, and keeps the filters", () => {
  const turn = ask("How much was Noanza fined by the FCA in 2025?");
  expect(turn.next).toBeUndefined();
  expect(turn.choices?.[0].label).toBe("Monzo Bank Limited");
  expect(parseAsk(new URLSearchParams(turn.choices![0].next).get("q")!)).toMatchObject({ firm: "Monzo Bank Limited", codes: ["FCA"], years: [2025] });
  expect(ask("How much was Zyxwvut fined?")).toMatchObject({ error: expect.stringContaining("can’t find “Zyxwvut”") });
});
it("includes every recorded spelling of one company and nothing else", () => {
  const p = dialogue("Has Test Bank been fined?");
  expect(askQuery({ ask: p.params.get("q")!, askScope: p.params.get("scope") ?? "company" }, names)?.params).toContainEqual(["test bank", "test bank ltd"]);
});
it("drops the other filters when asked what is held for the firm", () => {
  expect(widerQuestion({ ask: '"Monzo Bank Limited" FCA AML fines 2019' })).toMatchObject({ ask: '"Monzo Bank Limited" actions', askKind: "actions" });
  expect(widerQuestion({ ask: '"Monzo Bank Limited" actions' })).toBeNull();
  expect(widerQuestion({ ask: "FCA fines 2019" })).toBeNull();
});
it("keeps comparison and concentration follow-ups within the current answer", () => {
  const params=new URLSearchParams({q:"FCA and BaFin fines 2025"});
  expect(ask("Who fined the most?",params)).toEqual({focus:"ask-comparison"});
  expect(ask("What about 2024?",params).next).toBeDefined();
  expect(ask("What if we remove the largest fine?",params)).toEqual({focus:"ask-without-largest"});
  expect(ask("How much without the largest fine?",params)).toEqual({focus:"ask-without-largest"});
});

function dialogue(...inputs: string[]) {
  let params = new URLSearchParams();
  for (const input of inputs) {
    const turn = ask(input, params);
    if (!turn.next) throw Error(input + ": " + turn.error);
    params = new URLSearchParams(turn.next);
  }
  return { params, ...parseAsk(params.get("q") || "") };
}
it("keeps company, group scope and prior dimensions in a multi-turn question", () => {
  const p = dialogue(
    "How many times has Deutsche Bank been fined?",
    "Wider group",
    "What about 2025?",
    "And in the UK?",
    "Just AML",
    "All actions",
  );
  expect(p.params.get("scope")).toBe("verified");
  expect(p).toMatchObject({
    firm: "Deutsche Bank AG",
    years: [2025],
    countries: ["GB"],
    topics: ["AML"],
    allActions: true,
  });
});
it("supports replacing, adding, clearing and rescoping", () => {
  const p = dialogue(
    "FCA fines in 2023",
    "And BaFin too?",
    "Compare with 2024",
    "Only fraud",
  );
  expect(p).toMatchObject({
    years: [2023, 2024],
    codes: ["FCA", "BaFin"],
    topics: ["FRAUD"],
  });
  expect(
    dialogue("Barclays penalties", "Wider group", "Company only").params.get(
      "scope",
    ),
  ).toBeNull();
  expect(dialogue("All FCA actions", "New: HSBC group fines").codes).toEqual(
    [],
  );
  expect(dialogue("KYC fines 2023", "Over £1m", "All years")).toMatchObject({
    controlCodes: ["CDD_KYC"],
    minimum: 1e6,
    years: [],
  });
});
it("handles requests for evidence separately from new filters", () => {
  const { params } = dialogue("Deutsche Bank fines");
  // These ask something, so they get a sentence rather than a jump down the page.
  expect(new URLSearchParams(ask("Why were they fined?", params).next).get("want")).toBe("why");
  expect(new URLSearchParams(ask("What was the biggest one", params).next).get("want")).toBe("largest");
  expect(ask("Show sources", params).focus).toBe("ask-records");
  expect(ask("Who owns it?", params).focus).toBe("ask-ownership");
  expect(ask("Who owns it?").focus).toBeUndefined();
});
it.each(["Deutsche Bank", "HSBC", "Barclays"])(
  "requires exact documented membership for %s",
  (firm) => {
    const profile = relationship(firm)!;
    const r = askQuery({ ask: firm, askScope: "verified" })!;
    expect(r.text).not.toContain("starts_with");
    expect(r.params).toContainEqual(profile.all);
    expect(profile.all.length).toBeGreaterThan(profile.company.length);
    expect(
      profile.family.links.every((l) => l.date && l.url.startsWith("https://")),
    ).toBe(true);
  },
);
it("distinguishes affiliates from branches, missing evidence and surname matches", () => {
  expect(relationship("Deutsche Bank Securities Inc.")?.name).toBe(
    "Deutsche Bank Securities Inc.",
  );
  expect(relationship("Deutsche Bank")?.all).not.toContain(
    "deutsche bank mexico, s.a.",
  );
  expect(relationship("HSBC UK Bank plc")?.name).toBe("HSBC UK Bank plc");
  expect(askQuery({ ask: '"Test Bank"', askScope: "verified" })).toBeNull();
  // With no checked list of the group, say so rather than imply one.
  expect(ask("Wider group", dialogue('"Test Bank"').params).notes?.join()).toContain("don’t have a checked list");
});
it("reads dates, amounts and clearing words in ordinary phrasing", () => {
  expect(Math.max(...dialogue("FCA fines", "before 2015").years)).toBe(2014);
  expect(dialogue("sec fines in twenty twenty three").years).toEqual([2023]);
  expect(dialogue("fines between one and five million pounds in Canada")).toMatchObject({ minimum: 1e6, maximum: 5e6, countries: ["CA"] });
  expect(dialogue("AML fines in Germany", "forget the country").countries).toEqual([]);
  expect(ask("FCA fines over $5 million").error).toContain("pounds");
  expect(ask("all fines except the FCA").error).toContain("leave things out");
});
