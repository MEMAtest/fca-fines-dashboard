import { describe, expect, it } from "vitest";
import { parseAsk } from "../../src/data/ask.js";
import { RULE_TOPICS } from "../../src/data/askContext.js";
import { describe as write } from "../../src/data/askDialogue.js";
import { NameIndex } from "../../src/data/askNames.js";
import { understand } from "../../src/data/askUnderstanding.js";
import { COUNTRIES, getCountryByIso2 } from "../../src/data/countries.js";
import { REGULATORY_RULES } from "../../src/data/regulatoryRules.js";
import { aliases } from "../../src/data/sectorGroups.js";
import { UK_FIRM_SECTORS } from "../../src/data/ukFirmSectors.js";
import { contextFor } from "./askContext.js";
import { datesToCheckOn } from "../../src/test/recordMoment.js";

const names = new NameIndex([{ raw: "starling bank limited", name: "Starling Bank Limited", n: 2 }]);
const read = (q: string, context = "") => {
  const turn = understand(q, new URLSearchParams(context), names);
  const params = new URLSearchParams(turn.next);
  return { ...turn, want: params.get("want") ?? "", plan: parseAsk(params.get("q") ?? ""), address: params.toString() };
};
const none = { regulators: [], themes: [] };

describe("what a question asks for", () => {
  it.each([
    "What are the KYC requirements in the UK?", "FCA requirements on transaction reporting", "AML requirements for crypto firms in the UAE", "what must banks do about sanctions screening in the US",
    "What are the rules on safeguarding in Ireland?", "what does the law say about market abuse in Singapore", "Do payment firms have to safeguard client money in the UK?", "what are my obligations on complaints handling in the UK", "what must banks do about sanctioned customers in the UK", "what should a payments firm do about sanctions in the EU",
  ])("reads “%s” as a question about the rules", (q) => {
    const { want, error, notes } = read(q);
    expect(error).toBeUndefined();
    expect(want).toBe("rules");
    expect(notes?.join(" ") ?? "").not.toMatch(/didn’t (?:use|recognise)/);
  });
  it.each(["did Starling Bank comply with the rules", "Has Starling Bank met its obligations", "what did Starling Bank do wrong under the rules", "who got in trouble over AML rules", "which banks were punished under the money laundering regulations", "enforcement under the money laundering regulations", "Which rules did Starling Bank break?", "firms fined for breaching AML requirements", "UK fines for transaction reporting failures", "FCA fines last year"])("reads “%s” as a question about cases", (q) => {
    expect(read(q).want).not.toBe("rules");
  });
  it.each(["Which sectors are fined most in the UK?", "FCA fines by sector", "what types of firms get fined in France"])("breaks “%s” down by type of firm", (q) => {
    expect(read(q).want).toBe("sectors");
  });
  it.each([
    ["EU rules on market abuse", ["MARKET_ABUSE"], ["Europe"]], ["MiCA requirements", ["CRYPTO"], ["Europe"]], ["what does DORA require", ["CYBER_OPERATIONAL_RESILIENCE"], ["Europe"]], ["what is the consumer duty", ["CONSUMER_PROTECTION"], ["GB"]],
    ["SM&CR requirements", ["GOVERNANCE"], ["GB"]], ["how do I report a suspicious transaction in the UK", ["SAR_STR_REPORTING"], ["GB"]], ["what CDD do I need for a PEP in the UK", ["AML_EDD", "CDD_KYC"], ["GB"]], ["what does the FCA require on complaints", ["COMPLAINTS_HANDLING"], []],
  ])("knows what “%s” is about", (q, subjects, countries) => {
    const { want, plan, error } = read(q);
    expect(error).toBeUndefined();
    expect(want).toBe("rules");
    expect([...plan.topics, ...plan.controlCodes].sort()).toEqual(subjects);
    expect(plan.countries).toEqual(countries);
  });
  it.each(["is Nigeria on the FATF grey list", "is Iran sanctioned", "Vietnam", "are there sanctions on Russia", "is France safe", "What's the risk rating of Turkey?", "Compare Panama and Cyprus for risk"])("reads “%s” as a question about the country", (q) => {
    const { want, notes, error } = read(q);
    expect(error).toBeUndefined();
    expect(want).toBe("country");
    expect(notes?.join(" ") ?? "").not.toMatch(/didn’t use|can’t judge/);
  });
  it.each(["capital requirements fines UK", "risk assessment failures UK", "UK sanctions fines", "which banks have to pay the biggest fines", "do I need to worry about Starling Bank", "Nigeria fines"])("keeps “%s” as a question about cases", (q) => {
    expect(["rules", "country"]).not.toContain(read(q).want);
  });
  it.each(["What are the whistleblowing rules in the UK?", "conflicts of interest requirements UK", "do we have to report a breach to the FCA"])("says so when we hold no rules on “%s”", (q) => {
    expect(read(q).error).toMatch(/^We don’t hold rules on “/);
  });
  it("keeps the subject when the rules are asked about next", () => {
    const first = read("UK AML fines");
    const next = read("what are the requirements?", first.address);
    expect(next.want).toBe("rules");
    expect(next.plan).toMatchObject({ topics: ["AML"], countries: ["GB"] });
  });
});

describe("countries", () => {
  it("writes every country so that it is read back as the same one", () => {
    for (const { iso2 } of COUNTRIES) {
      const written = write({ ...parseAsk("AML fines"), countries: [iso2] });
      expect([written, parseAsk(written).error, parseAsk(written).countries]).toEqual([written, "", [iso2]]);
    }
  });
  it("answers about a country whose regulators we do not cover, and says so", () => {
    const { plan, notes } = read("How risky is Panama for money laundering?");
    expect(plan).toMatchObject({ countries: ["PA"], topics: ["AML"] });
    expect(notes).toContain("We don’t hold enforcement records from a regulator in Panama.");
    const [panama] = contextFor(plan, none, false).places;
    expect(panama).toMatchObject({ name: "Panama", href: "/countries/panama", covered: false });
    expect(panama.score).toBeGreaterThan(0);
    expect(panama.sanctions).toMatch(/Panama/);
  });
  it("gives each country's own sanctions position, naming who imposed it", () => {
    const [iran] = contextFor(read("Iran sanctions fines").plan, none, false).places;
    expect(iran.lists).toContain("FATF black list");
    // While an end date in our record for Iran has passed, the pages make no statement until it is checked.
    expect(iran.sanctions).toMatch(datesToCheckOn(new Date()).includes("IR") ? /is not complete, so we make no statement either way/ : /sanctions from the/);
  });
  it("shows no country for a broad question", () => {
    expect(contextFor(read("biggest fines ever").plan, none, false).places).toEqual([]);
  });
});

describe("where the rules come from", () => {
  const places = (q: string) => { const { plan, want } = read(q); const { rules, noRules } = contextFor(plan, none, want === "rules"); return [[...new Set(rules.map((rule) => rule.place))].sort(), noRules]; };
  it.each([
    ["what are the KYC requirements in the Middle East", ["AE"], []], ["AML rules in Asia", ["AU", "HK", "IN", "SG"], []], ["AML requirements in Africa", [], ["Africa"]], ["what are the KYC requirements in Latin America", [], ["Latin America"]],
    ["What are the KYC requirements in the UK, US, France and Germany?", ["EU", "GB", "US"], []], ["KYC requirements in Nigeria", [], ["Nigeria"]], ["KYC requirements", ["EU", "GB", "US"], []],
  ])("answers “%s” for the places named", (q, held, missing) => expect(places(q)).toEqual([held, missing]));
});

describe("types of firm", () => {
  it("names each UK firm once, under a type we use", () => {
    const all = Object.values(UK_FIRM_SECTORS).flat();
    expect(new Set(all).size).toBe(all.length);
    for (const name of all) expect(name).toBe(name.toLowerCase().trim());
    for (const sector of Object.keys(UK_FIRM_SECTORS)) expect(Object.keys(aliases)).toContain(sector);
  });
});

describe("the rules we hold", () => {
  const RULE_SECTORS = ["Banking", "Payments", "Investments", "Insurance", "Credit and lending", "Crypto"];
  it("gives each one a place, a subject, an exact provision and an official page", () => {
    for (const rule of REGULATORY_RULES) {
      expect(rule.place === "EU" || !!getCountryByIso2(rule.place), rule.place).toBe(true);
      expect(Object.keys(RULE_TOPICS)).toContain(rule.topic);
      for (const sector of rule.sectors) expect(RULE_SECTORS).toContain(sector);
      expect(rule.url).toMatch(/^https:\/\//);
      expect(rule.rule.length).toBeGreaterThan(8);
      expect(rule.requirement).toMatch(/^[A-Z].*\.$/);
      expect(rule.requirement.split(/\s+/).length).toBeLessThanOrEqual(55);
      expect(rule.who).toMatch(/[^.]$/);
    }
    const keys = REGULATORY_RULES.map((rule) => [rule.place, rule.topic, rule.requirement].join());
    expect(new Set(keys).size).toBe(keys.length);
  });
});
