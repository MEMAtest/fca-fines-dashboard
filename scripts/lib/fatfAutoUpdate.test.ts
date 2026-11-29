import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { applyCountsToTest, applyFatfUpdate, parseFatfPage, planFatfUpdate } from "./fatfAutoUpdate.js";
import { resolveCountry } from "../../src/data/countries.js";
import type { FatfStatus } from "../../src/data/fatfStatus.js";

const fx = (n: string) => readFileSync(`scripts/ops/fixtures/${n}`, "utf8");
// Pinned so these tests keep working after the live data moves on: the Oct 2026 file and the Oct 2026 page.
const status = readFileSync("scripts/ops/fixtures/fatfStatus.base.txt", "utf8");
const basePage = parseFatfPage(fx("fatf-page-base.txt"));
const curated: FatfStatus[] = [
  ...basePage.blackNames.map((n) => ({ iso2: resolveCountry(n)!.iso2, listing: "call-for-action" as const, lastReviewed: "2026-10-30" })),
  ...basePage.greyNames.map((n) => ({ iso2: resolveCountry(n)!.iso2, listing: "increased-monitoring" as const, lastReviewed: "2026-10-30" })),
];

describe("FATF auto-update", () => {
  it("finds no change on the page the data was built from", () => {
    const plan = planFatfUpdate(fx("fatf-page-base.txt"), curated, "2026-10-30");
    expect(plan.changes).toEqual([]);
    expect(plan.guardrails).toEqual([]);
  });

  it("plans a small drift with no guardrail and rewrites the file", () => {
    const plan = planFatfUpdate(fx("fatf-page-drift.txt"), curated, "2026-10-30");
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
    const plan = planFatfUpdate(fx("fatf-page-broken.txt"), curated, "2026-10-30");
    expect(plan.guardrails.join("|")).toMatch(/grey list is empty/);
  });

  it("trips the guardrail when more than 5 countries change", () => {
    const plan = planFatfUpdate(fx("fatf-page-mass.txt"), curated, "2026-10-30");
    expect(plan.guardrails.join("|")).toMatch(/changed at once/);
  });

  it("flags an unrecognised country name instead of dropping it", () => {
    const text = fx("fatf-page-base.txt").replace("Yemen", "Yemen\nAtlantis");
    expect(planFatfUpdate(text, curated, "2026-10-30").guardrails.join("|")).toMatch(/Atlantis/);
  });

  it("keeps the pinned head-count test in step", () => {
    const t = readFileSync("src/data/countries.test.ts", "utf8");
    const out = applyCountsToTest(t, 3, 17, "2027-02-13");
    expect(out).toContain("has 3 black-list and 17 grey-list jurisdictions (February 2027 plenary)");
    expect(out).toContain("returns all 20 codes");
    expect(out).toContain("expect(grey.length).toBe(17);");
  });
});
