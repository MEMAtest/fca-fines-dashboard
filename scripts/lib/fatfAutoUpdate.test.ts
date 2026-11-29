import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { applyFatfUpdate, planFatfUpdate } from "./fatfAutoUpdate.js";
import { FATF_LAST_PLENARY } from "../../src/data/fatfStatus.js";

const fx = (n: string) => readFileSync(`scripts/ops/fixtures/${n}`, "utf8");
const status = readFileSync("src/data/fatfStatus.ts", "utf8");

describe("FATF auto-update", () => {
  it("finds no change on the page the data was built from", () => {
    const plan = planFatfUpdate(fx("fatf-page-base.txt"), undefined, "2026-10-30");
    expect(plan.changes).toEqual([]);
    expect(plan.guardrails).toEqual([]);
  });

  it("plans a small drift with no guardrail and rewrites the file", () => {
    const plan = planFatfUpdate(fx("fatf-page-drift.txt"), undefined, "2026-10-30");
    expect(plan.plenary).toBe("2027-02-13");
    expect(plan.changes.map((c) => `${c.iso2}:${c.from}>${c.to}`)).toEqual([
      "KW:increased-monitoring>none",
      "NP:increased-monitoring>none",
      "PH:none>increased-monitoring",
    ]);
    expect(plan.guardrails).toEqual([]);
    const out = applyFatfUpdate(status, plan);
    expect(out).toContain('export const FATF_LAST_PLENARY = "2027-02-13";');
    expect(out).toContain('iso2: "PH", listing: "increased-monitoring", since: "2027-02-13"');
    expect(out).not.toContain('{ iso2: "KW", listing: "increased-monitoring", lastReviewed');
    expect(out).toContain('{ date: "2027-02-13", iso2: "KW", change: "removed"');
    expect(out).toContain('{ date: "2026-10-30", iso2: "BG", change: "removed"');
    expect(out).toContain('FATF_NEXT_PLENARY = "2027-06"');
    expect(out).toContain("FATF_UPDATED_THIS_CYCLE: string[] = [];");
  });

  it("trips the guardrail on an empty grey list", () => {
    const plan = planFatfUpdate(fx("fatf-page-broken.txt"), undefined, "2026-10-30");
    expect(plan.guardrails.join("|")).toMatch(/grey list is empty/);
  });

  it("trips the guardrail when more than 5 countries change", () => {
    const plan = planFatfUpdate(fx("fatf-page-mass.txt"), undefined, "2026-10-30");
    expect(plan.guardrails.join("|")).toMatch(/changed at once/);
  });

  it("flags an unrecognised country name instead of dropping it", () => {
    const text = fx("fatf-page-base.txt").replace("Yemen", "Yemen\nAtlantis");
    expect(planFatfUpdate(text, undefined, FATF_LAST_PLENARY).guardrails.join("|")).toMatch(/Atlantis/);
  });
});
