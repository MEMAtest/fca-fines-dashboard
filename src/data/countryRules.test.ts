import { describe, expect, it } from "vitest";
import { countryRulesHtml } from "../../scripts/lib/countryRulesHtml.js";
import { getCountryByIso2 } from "./countries.js";
import { countryRules, FIRM_HOMES, rulesSummary, type FirmHome } from "./countryRules.js";
import { buildCountryIndex, buildCountryView } from "./countryView.js";
import { officialListsFor } from "./officialLists.js";
import { ruleFacts } from "./ruleFacts.js";

const facts = (iso2: string) => ruleFacts(buildCountryView(getCountryByIso2(iso2)!));
const rules = (home: FirmHome, iso2: string) => countryRules(home, facts(iso2));
const titles = (home: FirmHome, iso2: string) => rules(home, iso2).must.map((rule) => rule.title);
const every = buildCountryIndex().map((entry) => entry.country);
const listed = (iso2: string, id: string) => officialListsFor(iso2).find((row) => row.id === id)!;

describe("which rules a country sets off", () => {
  it("makes enhanced checks a UK duty for the FATF black list only", () => {
    const due = every.filter((country) => titles("uk", country.iso2).some((title) => title.startsWith("Do enhanced checks"))).map((country) => country.iso2).sort();
    expect(due).toEqual(["IR", "KP", "MM"]);
  });

  it("follows the EU's own list for EU firms, not FATF's", () => {
    for (const { iso2 } of every) {
      expect(titles("eu", iso2).some((title) => title.startsWith("Do enhanced checks")), iso2).toBe(listed(iso2, "eu-high-risk").listed);
    }
    const greyOnly = every.find(({ iso2 }) => listed(iso2, "fatf").listed && !listed(iso2, "eu-high-risk").listed)!;
    expect(rules("eu", greyOnly.iso2).know.join(" ")).toContain("not on the EU’s own list");
  });

  it("keeps the 75% French tax to the places on the full set of measures", () => {
    const at = (iso2: string) => rules("fr", iso2).business.map((rule) => rule.title).join(" | ");
    for (const iso2 of ["AG", "AI", "TC", "VU"]) expect(at(iso2)).toContain("75% rate can apply");
    for (const iso2 of ["PA", "RU", "VN", "GU"]) { expect(at(iso2)).toContain("some French measures apply"); expect(at(iso2)).not.toContain("75%"); }
    expect(at("FR")).toBe("");
  });

  it("names the US bank measures and the terrorism rule for the right countries", () => {
    expect(titles("us", "IR")).toEqual(expect.arrayContaining(["No financial transactions with the government of Iran", "No US accounts for Iranian banks"]));
    expect(titles("us", "MM")).toContain("Accounts for Myanmar banks only with enhanced checks");
    expect(titles("us", "CU")).not.toContain("No US accounts for Iranian banks");
    expect(rules("us", "IN").know.join(" ")).toContain("puts no duty on private firms");
  });

  it("states the sanctions we hold for that home, and never guesses when they are not checked", () => {
    const base = { iso2: "MT", name: "Malta", sanctionsComplete: true, imposers: [{ imposer: "UK", active: false }, { imposer: "EU", active: true, tierLabel: "Sectoral", program: "Test", sourceUrl: "https://example.eu" }] };
    expect(countryRules("uk", base).know[0]).toBe("The UK has no country sanctions on Malta. Named people and companies still need screening.");
    expect(countryRules("fr", base).must[0].because).toBe("The EU has sanctions on Malta (sectoral).");
    expect(countryRules("uk", { ...base, sanctionsComplete: false }).know[0]).toContain("have not finished checking the UK’s");
    expect(countryRules("us", base).know[0]).toContain("have not finished checking the US’s");
  });

  it("answers for every country and home, with an official page behind every rule", () => {
    for (const country of every) for (const { id } of FIRM_HOMES) {
      const found = rules(id, country.iso2);
      for (const rule of [...found.must, ...found.business]) {
        expect(rule.url, `${country.name} ${rule.title}`).toMatch(/^https:\/\//);
        expect(rule.provision && rule.because && rule.what && rule.who).toBeTruthy();
      }
      expect(`${rulesSummary(id, country.name, found)} ${JSON.stringify(found)}`).not.toMatch(/undefined|null|—/);
    }
  });

  it("is on the page search engines read", () => {
    const html = countryRulesHtml(getCountryByIso2("IR")!);
    expect(html).toContain("Firms in France");
    expect(html).toContain("regulation 33(1)(b)");
  });
});
