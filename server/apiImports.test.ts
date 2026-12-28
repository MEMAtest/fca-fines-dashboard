import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const root = process.cwd();
const IMPORT = /(?:from|import)\s*\(?\s*["'](\.{1,2}\/[^"']+)["']/g;

/** Every file an API route loads, following imports, with the ones that only exist as .tsx outside api/. */
function componentImports(entry: string, seen = new Set<string>()): string[] {
  if (seen.has(entry)) return [];
  seen.add(entry);
  return [...fs.readFileSync(entry, "utf8").matchAll(IMPORT)].flatMap(([, target]) => {
    const base = path.resolve(path.dirname(entry), target).replace(/\.js$/, "");
    if (fs.existsSync(`${base}.ts`)) return componentImports(`${base}.ts`, seen);
    return fs.existsSync(`${base}.tsx`) ? [`${path.relative(root, entry)} -> ${path.relative(root, base)}.tsx`] : [];
  });
}

describe("API routes on the live server", () => {
  it("never load a .tsx component, which the server cannot find and which stops the whole route", () => {
    const routes = fs.readdirSync(path.join(root, "api"), { recursive: true, encoding: "utf8" }).filter((file) => /\.tsx?$/.test(file) && !/\.test\./.test(file));
    expect(routes.length).toBeGreaterThan(20);
    expect(routes.flatMap((file) => componentImports(path.join(root, "api", file)))).toEqual([]);
  });
});
