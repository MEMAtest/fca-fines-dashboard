import { describe, expect, it } from "vitest";
import { getCountryBySlug } from "../../data/countries.js";
import { buildCountryView, pageCountries } from "../../data/countryView.js";
import { buildHubModel, type HubModel } from "./model.js";
import { buildPillarReason } from "./pillarReasons.js";

function modelFor(slug: string): HubModel {
  const country = getCountryBySlug(slug);
  if (!country) throw new Error(`Country not found: ${slug}`);
  const view = buildCountryView(country);
  return { ...buildHubModel(country, view, slug, []), country, view, slug };
}

describe("buildPillarReason", () => {
  it("explains all four Seychelles rating bars in plain English", () => {
    const m = modelFor("seychelles");
    const byKey = Object.fromEntries(
      m.publicExplanation.pillars.map((p) => [p.key, buildPillarReason(m, p)]),
    );

    expect(byKey.effectiveness.summary).toContain("Seychelles scored Low on 10 of 11 FATF real-world effectiveness tests");
    expect(byKey.effectiveness.summary).toContain("Moderate on 1");
    expect(byKey.effectiveness.meaning).toContain("written AML laws look strong");
    expect(byKey.effectiveness.items).toHaveLength(4);
    expect(byKey.effectiveness.items[0]?.note).not.toMatch(/^Low:/);
    const effPillar = m.publicExplanation.pillars.find((p) => p.key === "effectiveness")!;
    expect(byKey.effectiveness.meta).toContain(
      `${Math.round(effPillar.appliedWeight * 100)}% weight · adds ${effPillar.contribution!.toFixed(1)} pts`,
    );
    expect(byKey.effectiveness.actionLabel).toBe("View all 11 outcomes");

    expect(byKey.safeguards.summary).toContain("Meets 38 of 40 FATF written-law standards");
    expect(byKey.safeguards.meaning).toContain("2 targeted legal gaps");
    expect(byKey.safeguards.items.map((i) => i.label)).toEqual([
      "Terrorism sanctions (R6)",
      "Proliferation sanctions (R7)",
    ]);
    expect(byKey.safeguards.items[0]?.note).toContain("freeze assets without delay under UN terrorism sanctions");
    expect(byKey.safeguards.actionLabel).toBe("View all 40 recommendations");

    expect(byKey.governance.summary).toContain("Regulatory quality");
    expect(byKey.governance.meaning).toContain("verify key records independently");
    expect(byKey.governance.items).toHaveLength(5);
    expect(byKey.governance.items[0]?.label).toBe("Regulatory quality");
    // 3.2/10 sits in the 3.0-4.9 Moderate band -> amber ("some") tone, matching the bar
    expect(byKey.governance.items.find((i) => i.label === "Rule of law")?.tone).toBe("some");

    expect(byKey.stability.summary).toContain("Strong political stability");
    expect(byKey.stability.summary).toContain("86.1 out of 100");
    expect(byKey.stability.meaning).toContain("AML execution gaps rather than sudden political turmoil");
  });

  it("lists individual weak outcomes when a country has 4 or fewer non-passing FATF outcomes", () => {
    const m = modelFor("united-kingdom");
    const eff = m.publicExplanation.pillars.find((p) => p.key === "effectiveness")!;
    const reason = buildPillarReason(m, eff);
    expect(reason.summary).toContain("High or Substantial on 8 of 11");
    expect(reason.itemsHeading).toBe("Specific areas with practical gaps");
    expect(reason.items).toHaveLength(3);
    expect(reason.items[0]?.note?.length).toBeGreaterThan(25);
  });

  it("handles missing FATF ratings (Iran ICRG) and missing governance (BVI) without treating gaps as low risk", () => {
    const iran = modelFor("iran");
    const icrg = iran.publicExplanation.pillars.find((p) => p.key === "icrg")!;
    const icrgReason = buildPillarReason(iran, icrg);
    expect(icrgReason.summary).toContain("public FATF listing status");

    const eff = iran.publicExplanation.pillars.find((p) => p.key === "effectiveness")!;
    const effReason = buildPillarReason(iran, eff);
    expect(effReason.meaning).toContain("never treated as low risk");

    const bvi = modelFor("british-virgin-islands");
    const gov = bvi.publicExplanation.pillars.find((p) => p.key === "governance")!;
    const govReason = buildPillarReason(bvi, gov);
    expect(govReason.meaning).toContain("never treated as low risk");
  });

  it("generates clean, non-empty, em-dash-free explanations for every country and pillar", () => {
    for (const country of pageCountries()) {
      const view = buildCountryView(country);
      const m: HubModel = { ...buildHubModel(country, view, undefined, []), country, view, slug: undefined };
      for (const pillar of m.publicExplanation.pillars) {
        const reason = buildPillarReason(m, pillar);
        expect(reason.summary.length, `${country.iso2} ${pillar.key}`).toBeGreaterThan(20);
        expect(reason.meaning.length, `${country.iso2} ${pillar.key} meaning`).toBeGreaterThan(30);
        expect(reason.summary).not.toContain("\u2014");
        expect(reason.meaning).not.toContain("\u2014");
        expect(reason.meta).not.toContain("\u2014");
        for (const item of reason.items) {
          expect(item.label).not.toContain("\u2014");
          expect(item.value).not.toContain("\u2014");
          if (item.note) expect(item.note).not.toContain("\u2014");
        }
      }
    }
  });
});
