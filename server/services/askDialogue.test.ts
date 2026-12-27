import { expect, it } from "vitest";
import { nextQuestion } from "../../src/data/askDialogue.js";
import { parseAsk } from "../../src/data/ask.js";
import { relationship } from "../../src/data/askRelationships.js";
import { askQuery } from "./ask.js";
import { firmSuggestion } from "../../src/data/ask.js";
it.each(["Monzo Bank", "How much was Monzo fined?", "How much did the FCA fine Monzo?", "Monzo Bank Limited", "How much has Monzo Bank been fined?", "What did the FCA fine Monzo?", "How much was Monzo Bank Ltd. fined?", "How much were Monzo’s fines?"])("resolves the company from either input: %s", text => {
  expect(dialogue(text).firm).toBe("Monzo Bank Limited");
  expect(parseAsk(text).firm).toBe("Monzo Bank Limited");
  expect(askQuery({ask:text})?.params).toContainEqual(["monzo bank limited"]);
});
it("asks for confirmation before correcting a name and retains filters", () => {
  const p=dialogue("How much was Noanza fined by the FCA in 2025?");
  expect(p).toMatchObject({firm:"noanza", codes:["FCA"], years:[2025]});
  expect(firmSuggestion(p.firm)).toBe("Monzo Bank Limited");
  expect(dialogue("How much was Monzo fined?", "What about 2025?")).toMatchObject({firm:"Monzo Bank Limited",years:[2025]});
  expect(dialogue("How much was Example fined?").firm).toBe("example");
  expect(relationship("Monzo Bank Limited")).toBeUndefined();
});
it("keeps comparison and concentration follow-ups within the current answer", () => {
  const params=new URLSearchParams({q:"FCA and BaFin fines 2025"});
  expect(nextQuestion("Who fined the most?",params)).toEqual({focus:"ask-comparison"});
  expect(nextQuestion("What about 2024?",params).next).toBeDefined();
  expect(nextQuestion("What if we remove the largest fine?",params)).toEqual({focus:"ask-without-largest"});
  expect(nextQuestion("How much without the largest fine?",params)).toEqual({focus:"ask-without-largest"});
});

function dialogue(...inputs: string[]) {
  let params = new URLSearchParams();
  for (const input of inputs) {
    const turn = nextQuestion(input, params);
    if (!turn.next) throw Error(input + ": " + turn.error);
    params = turn.next;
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
  expect(nextQuestion("Why were they fined?", params).focus).toBe(
    "ask-analysis",
  );
  expect(nextQuestion("Show sources", params).focus).toBe("ask-records");
  expect(nextQuestion("Who owns it?", params).focus).toBe("ask-ownership");
  expect(nextQuestion("Before 2023", params).error).toBeTruthy();
  expect(nextQuestion("reset", params).next?.has("q")).toBe(false);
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
  expect(
    nextQuestion("Wider group", dialogue('"Test Bank"').params).error,
  ).toBeTruthy();
});
