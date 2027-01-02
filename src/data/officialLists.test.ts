import { describe, expect, it } from "vitest";
import { officialListsHtml } from "../../scripts/lib/officialListsHtml.js";
import { COUNTRIES } from "./countries.js";
import { buildCountryIndex } from "./countryView.js";
import { EU_HIGH_RISK_LIST } from "./euHighRiskList.js";
import { FATF_STATUS } from "./fatfStatus.js";
import { FRENCH_TAX_LIST } from "./frenchTaxList.js";
import { officialListNames, officialListsFor } from "./officialLists.js";
import { US_DRUG_LIST, US_TERRORISM_LIST } from "./usCountryLists.js";
import { buildLayer, LAYERS, membersOf, readLayer } from "../pages/countries/mapLayers.js";

const known = new Set(COUNTRIES.map((country) => country.iso2));
const row = (iso2: string, id: string) => officialListsFor(iso2).find((item) => item.id === id)!;

describe("official lists", () => {
  it("holds the lists as published", () => {
    expect(US_DRUG_LIST.listed).toHaveLength(23);
    expect(US_DRUG_LIST.failed.every((code) => (US_DRUG_LIST.listed as readonly string[]).includes(code))).toBe(true);
    expect(Object.keys(US_TERRORISM_LIST.listed).sort()).toEqual(["CU", "IR", "KP"]);
    expect(FRENCH_TAX_LIST.listed).toHaveLength(11);
    for (const code of [...US_DRUG_LIST.listed, ...FRENCH_TAX_LIST.listed]) expect(known.has(code), code).toBe(true);
  });

  it("answers all six lists for every country, with a source for each", () => {
    for (const country of COUNTRIES) {
      const rows = officialListsFor(country.iso2);
      expect(rows).toHaveLength(6);
      for (const item of rows) {
        expect(item.sourceUrl).toMatch(/^https:\/\//);
        expect(item.checkedAt).toMatch(/^\d{4}-\d\d-\d\d$/);
        expect(item.listed).toBe(Boolean(item.short));
      }
    }
  });

  it("does not call a watch list or an agreed change a listing", () => {
    expect(row("TR", "eu-tax")).toMatchObject({ listed: false, status: "Watch list" });
    expect(row("KW", "eu-high-risk")).toMatchObject({ listed: false, status: "Not listed", note: expect.stringContaining("not in force yet") });
    expect(row("DZ", "eu-high-risk")).toMatchObject({ listed: true, note: expect.stringContaining("not in force yet") });
    expect(officialListNames("GB")).toEqual([]);
    expect(officialListNames("SY")).not.toContain("US terrorism sponsor list");
  });

  it("prints the table for search engines without letting markup through", () => {
    const html = officialListsHtml({ iso2: "PA", name: "Pan<ama" });
    expect(html).toContain("Pan&lt;ama");
    expect(html.match(/<tr>/g)).toHaveLength(7);
  });
});

describe("map layers", () => {
  const index = buildCountryIndex();

  it("colours exactly the places on each list, each once", () => {
    for (const { id } of LAYERS) {
      const layer = buildLayer(id, index);
      if (!layer) continue;
      const codes = membersOf(layer).map((item) => item.code);
      expect(new Set(codes).size, id).toBe(codes.length);
    }
    expect(membersOf(buildLayer("fatf", index)!)).toHaveLength(FATF_STATUS.length);
    expect(membersOf(buildLayer("us-drugs", index)!)).toHaveLength(23);
    expect(membersOf(buildLayer("us-terrorism", index)!)).toHaveLength(3);
    const eu = buildLayer("eu-high-risk", index)!.groups.filter((group) => group.label.startsWith("On the list")).flatMap((group) => group.codes);
    expect(eu.sort()).toEqual(Object.keys(EU_HIGH_RISK_LIST).sort());
  });

  it("shows an arms embargo as its own group on the sanctions layer, and leaves old claims rules off it", () => {
    const layer = buildLayer("sanctions", index)!;
    const group = (label: string) => layer.groups.find((item) => item.label === label)?.codes ?? [];
    expect(group("Arms embargo only")).toEqual(expect.arrayContaining(["CN", "LB", "ZW"]));
    expect(group("Sectoral")).toContain("BY");
    expect(group("Sectoral").filter((code) => group("Arms embargo only").includes(code))).toEqual([]);
    const coloured = membersOf(layer).map((item) => item.code);
    expect(coloured).not.toContain("RS");
    expect(coloured).not.toContain("ME");
  });

  it("puts a country in the band of its longest single list, never the sum", () => {
    const list = (count: number) => ({ id: "un" as const, publishedAt: "2026-12-27", readAt: "2026-12-28", records: 1, countries: { IR: [count, 0, 0] as [number, number, number] } });
    const layer = buildLayer("names", index, [list(60), { ...list(70), id: "uk" }])!;
    expect(layer.groups.find((group) => group.codes.includes("IR"))?.label).toBe("10 to 99");
  });

  it("falls back to the score for an address it does not know", () => {
    expect(readLayer("nonsense")).toBe("score");
    expect(readLayer("us-drugs")).toBe("us-drugs");
  });
});
