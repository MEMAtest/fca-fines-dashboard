import { describe, expect, it } from "vitest";
import { countrySlug } from "../../data/countries.js";
import { buildCountryView, pageCountries } from "../../data/countryView.js";
import { buildHubModel } from "./model.js";
import { searchSources, sourceLibrary } from "./sourceLibrary.js";

const library = (iso2: string) => {
  const country = pageCountries().find((item) => item.iso2 === iso2)!;
  const view = buildCountryView(country);
  const slug = countrySlug(country);
  return sourceLibrary({ ...buildHubModel(country, view, slug, []), country, view, slug });
};

describe("source library", () => {
  it("gives every country working, unique sources", () => {
    for (const country of pageCountries()) {
      const list = library(country.iso2);
      expect(new Set(list.map((item) => item.id)).size).toBe(list.length);
      for (const item of list) {
        expect(item.finding, `${country.name} ${item.id}`).toBeTruthy();
        expect(item.url, `${country.name} ${item.id}`).toMatch(/^https:\/\//);
      }
    }
  });
  it("never claims a corruption score a country does not have, or that it feeds the rating", () => {
    const cpi = library("AI").find((item) => item.id === "transparency-cpi");
    expect(cpi?.finding).toMatch(/no|not/i);
    expect(library("PA").find((item) => item.id === "transparency-cpi")?.use).toBe("context");
  });
  it("counts the FATF list as a score input only where there is no evaluation", () => {
    expect(library("AI").find((item) => item.id === "fatf-list")?.use).toBe("treatment");
    expect(library("IR").find((item) => item.id === "fatf-list")?.use).toBe("score");
  });
  it("searches titles, publishers and findings, within one kind", () => {
    const list = library("AI");
    expect(searchSources(list, "world bank", "all").map((item) => item.id)).toContain("governance");
    expect(searchSources(list, "", "score").every((item) => item.use === "score")).toBe(true);
    expect(searchSources(list, "zzzz", "all")).toEqual([]);
  });
});
