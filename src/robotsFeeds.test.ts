import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const root = process.cwd();
const rules = fs.readFileSync(path.join(root, "public/robots.txt"), "utf8").split("\n").flatMap((line) => {
  const match = line.match(/^(Allow|Disallow): (\S+)/);
  return match ? [{ allow: match[1] === "Allow", path: match[2] }] : [];
});

/** Google's rule: the longest matching line wins. */
function allowed(url: string): boolean {
  const [best] = rules.filter((rule) => url.startsWith(rule.path)).sort((a, b) => b.path.length - a.path.length || Number(b.allow) - Number(a.allow));
  return best?.allow ?? true;
}

/** Sign-in, forms, counting and tools: a public page reads in full without them. */
const NOT_NEEDED = /^\/api\/(account|alerts|badge|board-pack|contact|country-risk|customer-check|developers|digest|monitors|not-found|ops|pageview|product-events|search|watchlist)\b/;

function sourceFiles(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const file = path.join(dir, entry.name);
    if (entry.isDirectory()) return entry.name === "__tests__" ? [] : sourceFiles(file);
    return /\.tsx?$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name) ? [file] : [];
  });
}

describe("what Google may load", () => {
  it("includes every feed a public page is built from", () => {
    const feeds = new Set(sourceFiles(path.join(root, "src")).flatMap((file) =>
      [...fs.readFileSync(file, "utf8").matchAll(/["'`](\/api\/[a-z][a-zA-Z0-9/_-]+)/g)].map((match) => match[1])));
    expect(feeds.size).toBeGreaterThan(15);
    expect([...feeds].filter((feed) => !NOT_NEEDED.test(feed) && !allowed(feed))).toEqual([]);
  });

  it("leaves private and raw files closed, and keeps every feed out of search results", () => {
    for (const url of ["/api/account/session", "/api/ops/summary", "/api/country-risk/evidence/HK?format=pdf", "/api/board-pack/packs"]) expect(allowed(url), url).toBe(false);
    const { headers } = JSON.parse(fs.readFileSync(path.join(root, "vercel.json"), "utf8")) as { headers: Array<{ source: string; headers: Array<{ key: string; value: string }> }> };
    expect(headers.find((rule) => rule.source === "/api/(.*)")?.headers).toContainEqual({ key: "X-Robots-Tag", value: "noindex, nofollow" });
  });
});
