import { readdirSync, readFileSync } from "node:fs";
import { expect, it } from "vitest";

/** A selector list cut off after a comma only warns during the build, and the page ships without the rule. */
const brokenSelectorList = (css: string) => /,\s*(\}|\n[ \t]*\n)/.test(css.replace(/\/\*[\s\S]*?\*\//g, ""));

it("spots a selector list that was cut off", () => {
  expect(brokenSelectorList("@media (max-width: 1px) {\n  .a,\n  .b,\n\n}")).toBe(true);
  expect(brokenSelectorList(".a,\n.b {\n  color: red;\n}")).toBe(false);
});

it("no stylesheet has one", () => {
  const files = readdirSync("src/styles").filter((name) => name.endsWith(".css"));
  expect(files.length).toBeGreaterThan(20);
  expect(files.filter((name) => brokenSelectorList(readFileSync(`src/styles/${name}`, "utf8")))).toEqual([]);
});
