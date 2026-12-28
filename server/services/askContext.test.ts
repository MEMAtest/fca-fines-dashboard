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
    "What are the rules on safeguarding in Ireland?", "what does the law say about market abuse in Singapore", "Do payment firms have to safeguard client money in the UK?", "what are my obligations on complaints handling in the UK",
  ])("reads “%s” as a question about the rules", (q) => {
    const { want, error, notes } = read(q);
    expect(error).toBeUndefined();
    expect(want).toBe("rules");
    expect(notes?.join(" ") ?? "").not.toMatch(/didn’t (?:use|recognise)/);
  });
  it.each(["Which rules did Starling Bank break?", "firms fined for breaching AML requirements", "UK fines for transaction reporting failures", "FCA fines last year"])("reads “%s” as a question about cases", (q) => {
    expect(read(q).want).not.toBe("rules");
  });
  it.each(["Which sectors are fined most in the UK?", "FCA fines by sector", "what types of firms get fined in France"])("breaks “%s” down by type of firm", (q) => {
    expect(read(q).want).toBe("sectors");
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
    expect(iran.sanctions).toMatch(/sanctions from the/);
  });
  it("shows no country for a broad question", () => {
    expect(contextFor(read("biggest fines ever").plan, none, false).places).toEqual([]);
  });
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
