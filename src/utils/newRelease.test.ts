import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { isMissingFile, nextReloadWait } from "./newRelease.js";

const memory = () => {
  const held = new Map<string, string>();
  return { getItem: (key: string) => held.get(key) ?? null, setItem: (key: string, value: string) => void held.set(key, value) };
};

describe("a page opened during a release", () => {
  it("tries three times, waiting longer each time, then stops", () => {
    const store = memory();
    expect([0, 1, 2, 3].map((i) => nextReloadWait(store, 1_000 + i * 6_000))).toEqual([0, 2_000, 5_000, null]);
    expect(nextReloadWait(store, 90_000)).toBe(0);
  });
  it("knows a missing file from a real fault", () => {
    expect(isMissingFile(new TypeError("Failed to fetch dynamically imported module: https://regactions.com/assets/Search-x.js"))).toBe(true);
    expect(isMissingFile(new TypeError("Importing a module script failed."))).toBe(true);
    expect(isMissingFile(new Error("Cannot read properties of undefined"))).toBe(false);
  });
  it("covers the first file too, which loads before any of our code", () => {
    const shell = readFileSync("index.html", "utf8");
    expect(shell).toContain('"page-reloads"');
    expect(shell.indexOf('"page-reloads"')).toBeLessThan(shell.indexOf('src="/src/main.tsx"'));
  });
});
