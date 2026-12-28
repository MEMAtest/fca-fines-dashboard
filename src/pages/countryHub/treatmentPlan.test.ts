import { describe, expect, it } from "vitest";
import { pageCountries, buildCountryView } from "../../data/countryView.js";
import { ACTIVITIES, activityById, checksFor, firmPlaceNote, withDefaults } from "./treatmentPlan.js";
import { checklistText, EMPTY_WORK } from "./useChecklist.js";

describe("treatment checklists", () => {
  it("matches an activity in the country guidance for every tab", () => {
    for (const country of pageCountries()) {
      const names = buildCountryView(country).decision.businessImpact.map((row) => row.activity);
      expect(ACTIVITIES.map((item) => item.source)).toEqual(names);
    }
  });
  it("gives complete checks for every answer", () => {
    for (const activity of ACTIVITIES) {
      for (const question of activity.questions) {
        for (const [option] of question.options) {
          const checks = checksFor(activity.id, { [question.id]: option }, "Malta");
          expect(checks.length).toBeGreaterThanOrEqual(3);
          expect(new Set(checks.map((item) => item.id)).size).toBe(checks.length);
          for (const item of checks) {
            expect(item.consider).toHaveLength(3);
            expect(item.consider.every(Boolean) && item.evidence.length > 0 && Boolean(item.caution)).toBe(true);
          }
        }
      }
    }
  });
  it("changes with the answers and ignores one it does not know", () => {
    const ids = (answers: Record<string, string>) => checksFor("onboarding", answers, "Malta").map((item) => item.id);
    expect(ids({ customer: "company" })).toEqual(["entity", "ownership", "purpose", "connection"]);
    expect(ids({ customer: "trust", firm: "crypto" })).toEqual(["trust", "control", "purpose", "connection", "firm-crypto"]);
    expect(withDefaults(activityById("payments"), { direction: "sideways" }).direction).toBe("outgoing");
  });
  it("states only the sanctions position we hold", () => {
    const base = { country: "Malta", complete: true, imposers: [{ imposer: "UK", active: false }, { imposer: "EU", active: true, tierLabel: "Sectoral" }], euHighRisk: true };
    expect(firmPlaceNote("UK", base)).toBe("The UK has no country sanctions on Malta. Named people and companies still need screening.");
    expect(firmPlaceNote("EU", base)).toContain("sanctions on Malta (sectoral). Malta is on the EU high-risk list.");
    expect(firmPlaceNote("UK", { ...base, complete: false })).toContain("have not finished checking");
    expect(firmPlaceNote("US", base)).toContain("have not finished checking");
    expect(firmPlaceNote("", base)).toBeNull();
  });
  it("copies ticks and notes as plain text", () => {
    const checks = checksFor("payments", {}, "Malta");
    const text = checklistText({ country: "Malta", activity: "Payments & transfers", rating: "3.1 out of 10", level: "Elevated", date: "28 Dec 2026", checks, work: { ...EMPTY_WORK, done: ["purpose"], points: { purpose: [0] }, notes: { route: "Asked the bank" } } });
    expect(text).toContain("[x] Understand the purpose");
    expect(text).toContain("    [x] Match the payment");
    expect(text).toContain("    Note: Asked the bank");
    expect(text).toContain("[ ] Compare with normal activity");
  });
});
