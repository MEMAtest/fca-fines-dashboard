import { describe, expect, it } from "vitest";
import { pageName } from "./pageName.js";

describe("naming a page from its address", () => {
  it.each([
    ["/", "Home page"], ["/fines/", "Fines"], ["/search", "Search and Ask"], ["/regulators/jfsc", "JFSC"], ["/regulators/jfsc/compare", "JFSC comparison"],
    ["/countries/isle-of-man", "Isle of Man"], ["/countries/brazil/decision-pack", "Brazil decision pack"], ["/countries/compare/laos-vs-vietnam", "Laos compared with Vietnam"],
    ["/blog/occ-fines-enforcement-guide", "Article: OCC fines enforcement guide"], ["/topics/fca-fines-2018", "Topic: FCA fines 2018"], ["/blog/fca-fines-july-2026", "Article: FCA fines July 2026"], ["/blog/what-you-may-do", "Article: What you may do"], ["/years/2019", "Fines in 2019"], ["/countries/rules/united-kingdom", "Rules in United Kingdom"],
  ])("%s", (path, name) => expect(pageName(path)).toBe(name));
  it.each(["/something-new", "/countries/a/b", "/countries/compare/one", "/constructor", "/blog/a/b"])("shows an address it does not know as it is: %s", (path) => expect(pageName(path)).toBe(path));
  it("copes with a broken address", () => expect(pageName("/blog/%E0%A4%A")).toBe("Article: %E0%A4%A"));
});
