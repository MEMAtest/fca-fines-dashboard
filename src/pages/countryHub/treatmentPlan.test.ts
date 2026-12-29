import { describe, expect, it } from "vitest";
import { buildCountryView, pageCountries } from "../../data/countryView.js";
import { NARRATIVES } from "../../data/countryNarratives.js";
import { buildHubModel } from "./model.js";
import { ACTIVITIES, activityById, checksFor, firmPlaceNote, withDefaults, type Position } from "./treatmentPlan.js";
import { checklistText, EMPTY_WORK } from "./useChecklist.js";

const MALTA: Position = { country: "Malta", sanctions: "none", sanctionsLine: "Malta is not under UN, UK, EU or US country sanctions.", enhanced: "standard", enhancedReason: "", register: "public" };
const positions = pageCountries().map((country) => ({ country, m: buildHubModel(country, buildCountryView(country), undefined, []) }));
const positionOf = (iso2: string) => positions.find((item) => item.country.iso2 === iso2)!.m.position;
/** Every combination of answers for an activity. */
const answerSets = (id: Parameters<typeof activityById>[0]) => activityById(id).questions.reduce<Array<Record<string, string>>>(
  (sets, question) => sets.flatMap((set) => question.options.map(([option]) => ({ ...set, [question.id]: option }))), [{}]);

describe("treatment checklists", () => {
  it("matches an activity in the country guidance for every tab", () => {
    for (const { m } of positions) {
      expect(ACTIVITIES.map((item) => item.source)).toEqual(m.decision.businessImpact.map((row) => row.activity));
    }
  });

  it("gives complete checks for every answer", () => {
    for (const activity of ACTIVITIES) {
      for (const answers of answerSets(activity.id)) {
        for (const position of [MALTA, positionOf("IR"), positionOf("AI")]) {
          const checks = checksFor(activity.id, answers, position);
          expect(new Set(checks.map((item) => item.id)).size).toBe(checks.length);
          for (const item of checks) {
            expect(item.consider.length).toBeGreaterThanOrEqual(3);
            expect(item.consider.length).toBeLessThanOrEqual(5);
            expect(item.consider.every(Boolean) && item.evidence.length > 0 && Boolean(item.caution) && Boolean(item.summary)).toBe(true);
          }
        }
      }
    }
  });

  it("never lets a tick move to a check with different words", () => {
    for (const activity of ACTIVITIES) {
      const words = new Map<string, string>();
      for (const answers of answerSets(activity.id)) {
        for (const item of checksFor(activity.id, answers, positionOf("KP"))) {
          const text = [item.title, ...item.consider].join("|");
          expect(words.get(item.key) ?? text).toBe(text);
          words.set(item.key, text);
        }
      }
      expect(new Set(words.values()).size).toBe(words.size);
    }
    const change = (trigger: string) => checksFor("monitoring", { trigger }, positionOf("IR")).find((item) => item.id === "change")!.key;
    expect(change("ownership")).not.toBe(change("screening"));
  });

  it("has a sanctions step in every checklist for every country, first where the country is restricted", () => {
    for (const { country, m } of positions) {
      for (const activity of ACTIVITIES) {
        for (const answers of answerSets(activity.id)) {
          const checks = checksFor(activity.id, answers, m.position);
          const step = checks.find((item) => item.id === "sanctions");
          expect(step, `${country.name} ${activity.id}`).toBeDefined();
          expect(step!.consider.join(" ")).toMatch(/Screen /);
          if (["comprehensive", "sectoral", "incomplete"].includes(m.position.sanctions)) expect(checks[0].id, country.name).toBe("sanctions");
          if (m.position.sanctions === "comprehensive") expect(step!.consider.join(" ")).toMatch(/licence or exemption/);
        }
      }
    }
    expect(positionOf("KP").sanctions).toBe("comprehensive");
    expect(checksFor("onboarding", { customer: "company" }, positionOf("KP"))[0].title).toBe("Confirm it is allowed before anything else");
  });

  it("asks for enhanced checks exactly where the recommended treatment does", () => {
    for (const { country, m } of positions) {
      const ids = checksFor("onboarding", {}, m.position);
      const enhanced = ids.find((item) => item.id === "enhanced");
      expect(Boolean(enhanced), country.name).toBe(m.decision.enhancedScope !== "standard");
      if (m.position.callForAction || m.lists.includes("EU high-risk list")) expect(enhanced?.title, country.name).toBe("Apply enhanced checks");
    }
    expect(positionOf("MC").enhancedReason).toBe("Monaco is on the EU high-risk list.");
    expect(positionOf("KP").enhancedReason).toBe("North Korea is on the FATF black list and the EU high-risk list.");
  });

  // Money Laundering Regulations 2017, reg 33 as amended from 30 June 2026: only the FATF call for action list is automatic.
  it("does not treat a grey listing alone as a legal duty to apply enhanced checks", () => {
    for (const iso2 of ["KW", "PG"]) {
      const { m } = positions.find((item) => item.country.iso2 === iso2)!;
      expect(m.decision.enhancedScope, iso2).toBe("triggers");
      expect(m.decision.treatment, iso2).toContain("FATF does not call for enhanced checks because of a grey listing alone");
      expect(checksFor("onboarding", {}, m.position).find((item) => item.id === "enhanced")!.title, iso2).toBe("Decide if enhanced checks are needed");
    }
    for (const { country, m } of positions) {
      const words = JSON.stringify([m.decision, NARRATIVES[country.iso2] ?? ""]);
      expect(words, country.name).not.toMatch(/gr[ea]y.?list[^.]{0,60}(requires?|expectations)[^.]{0,40}enhanced due diligence/i);
    }
  });

  it("asks for everything UK rules require for the FATF call for action list", () => {
    for (const iso2 of ["IR", "KP", "MM"]) {
      for (const activity of ACTIVITIES) {
        const step = checksFor(activity.id, {}, positionOf(iso2)).find((item) => item.id === "enhanced")!;
        const words = step.consider.join(" ");
        for (const duty of ["more information on the customer and its owners", "reasons for the transactions", "funds and wealth", "senior approval", "more often"]) expect(words, `${iso2} ${activity.id}`).toContain(duty);
      }
    }
  });

  it("changes with the answers and ignores one it does not know", () => {
    const ids = (answers: Record<string, string>) => checksFor("onboarding", answers, MALTA).map((item) => item.id);
    expect(ids({ customer: "company" })).toEqual(["entity", "ownership", "sanctions", "purpose", "connection"]);
    expect(ids({ customer: "trust", firm: "crypto" })).toEqual(["trust", "control", "sanctions", "purpose", "connection", "firm-crypto"]);
    expect(withDefaults(activityById("payments"), { direction: "sideways" }).direction).toBe("outgoing");
  });

  it("states only the sanctions position we hold", () => {
    const base = { iso2: "MT", country: "Malta", complete: true, imposers: [{ imposer: "UK", active: false }, { imposer: "EU", active: true, tierLabel: "Sectoral" }] };
    expect(firmPlaceNote("UK", base)).toBe("UK law does not require enhanced checks because of Malta alone. The UK has no country sanctions on Malta. Named people and companies still need screening.");
    expect(firmPlaceNote("EU", base)).toContain("sanctions on Malta (sectoral).");
    expect(firmPlaceNote("EU", { ...base, iso2: "VN", country: "Vietnam" })).toContain("EU law requires enhanced checks for any business relationship or transaction that involves Vietnam.");
    expect(firmPlaceNote("UK", { ...base, complete: false })).toContain("have not finished checking");
    expect(firmPlaceNote("US", base)).toContain("have not finished checking");
    expect(firmPlaceNote("", base)).toBeNull();
  });

  it("copies answers, ticks and notes as plain text, and leaves out ticks for other answers", () => {
    const checks = checksFor("payments", {}, MALTA);
    const key = (id: string) => checks.find((item) => item.id === id)!.key;
    const other = checksFor("payments", { direction: "intermediary" }, MALTA).find((item) => item.id === "route")!.key;
    const text = checklistText({
      country: "Malta", activity: activityById("payments"), rating: "3.1 out of 10", level: "Elevated", sanctions: MALTA.sanctionsLine, date: "28 Dec 2026", checks,
      work: { ...EMPTY_WORK, done: [key("purpose"), other], points: { [key("purpose")]: [0] }, notes: { [key("route")]: "Asked the bank" } },
    });
    expect(text).toContain("Direction: Outgoing. Other party: Company.");
    expect(text).toContain("Malta is not under UN, UK, EU or US country sanctions.");
    expect(text).toContain("[x] Understand the purpose");
    expect(text).toContain("    [x] Match the payment");
    expect(text).toContain("    Note: Asked the bank");
    expect(text).toContain("[ ] Check the parties and the route");
    expect(text).toContain("[ ] Compare with normal activity");
  });
});

describe("what the page says about lists and sanctions", () => {
  it("names each authority with its own level, never one level for all", () => {
    for (const iso2 of ["IR", "KP"]) {
      const { m, country } = positions.find((item) => item.country.iso2 === iso2)!;
      const words = m.decision.businessImpact.map((row) => `${row.implication} ${row.driver}`).join(" ");
      expect(words, country.name).toContain("comprehensive sanctions from the US and sectoral sanctions from the UK, EU and UN");
      expect(words, country.name).not.toMatch(/omprehensive EU|OFAC/);
    }
  });
  it("shows EU listings and explains a label that does not match the figure", () => {
    const model = (iso2: string) => positions.find((item) => item.country.iso2 === iso2)!.m;
    expect(model("AI").lists).toContain("EU tax blacklist");
    expect(model("MC").lists).toContain("EU high-risk list");
    expect(model("GU").bandNote).toMatch(/lower range, but we label it moderate risk because some information is missing/);
    expect(model("GB").bandNote).toBeNull();
  });
  it("never shows a softer level than the enhanced checks the country calls for", () => {
    for (const { country, m } of positions) {
      if (m.publishedBand !== "high" && m.publishedBand !== "very-high") continue;
      const onboarding = m.decision.businessImpact.find((row) => row.activity === "Customer onboarding")!;
      expect(["Enhanced", "Restricted"], country.name).toContain(onboarding.level);
    }
  });
});
