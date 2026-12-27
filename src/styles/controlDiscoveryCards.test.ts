import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

describe("why a case matched", () => {
  const css = readFileSync("src/styles/control-matches.css", "utf8");

  it("keeps the full passages behind a disclosure that is easy to tap on a phone", () => {
    expect(css).toMatch(/\.control-why summary\s*\{[^}]*cursor:\s*pointer/);
    expect(css).toMatch(/@media\s*\(max-width:\s*640px\)\s*\{\s*\.control-why summary\s*\{\s*min-height:\s*32px/);
  });

  it("wraps long hashes and source labels inside narrow screens", () => {
    expect(css).toMatch(/\.control-why\s*\{[^}]*min-width:\s*0/);
    expect(css).toMatch(/\.control-why li\s*\{[^}]*min-width:\s*0;[^}]*overflow-wrap:\s*anywhere/);
  });

  it("uses no coloured side stripes", () => {
    expect(css).not.toMatch(/border-left/);
    expect(readFileSync("src/styles/enforcement-explorer.css", "utf8")).not.toMatch(/border-left/);
  });
});
