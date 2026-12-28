import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const root = path.resolve(process.cwd());

describe("regulator comparison deep-link contract", () => {
  it("matches the client route and bypasses the intentional non-SPA 404 fallback", () => {
    const routerSource = fs.readFileSync(path.join(root, "src/router.tsx"), "utf8");
    const vercel = JSON.parse(fs.readFileSync(path.join(root, "vercel.json"), "utf8")) as {
      rewrites: Array<{ source: string; destination: string }>;
    };

    expect(routerSource).toContain('path: "/regulators/:regulatorCode/compare"');

    const compareRewrite = vercel.rewrites.find(
      (rewrite) => rewrite.source === "/regulators/:regulatorCode/compare",
    );
    const notFoundRewriteIndex = vercel.rewrites.findIndex(
      (rewrite) => rewrite.destination === "/api/not-found",
    );

    expect(compareRewrite).toEqual({
      source: "/regulators/:regulatorCode/compare",
      destination: "/app-shell.html",
    });
    expect(vercel.rewrites.indexOf(compareRewrite!)).toBeLessThan(notFoundRewriteIndex);
  });

  it("opens a comparison that has no page of its own, so shared and emailed links work", () => {
    const vercel = JSON.parse(fs.readFileSync(path.join(root, "vercel.json"), "utf8")) as { rewrites: Array<{ source: string; destination: string }> };
    const index = vercel.rewrites.findIndex((rewrite) => rewrite.source === "/countries/compare/:pair([a-z-]+-vs-[a-z-]+)");
    expect(vercel.rewrites[index]?.destination).toBe("/app-shell.html");
    expect(index).toBeLessThan(vercel.rewrites.findIndex((rewrite) => rewrite.destination === "/api/not-found"));
  });

  it("serves the protected operations SPA before the intentional 404 fallback", () => {
    const routerSource = fs.readFileSync(path.join(root, "src/router.tsx"), "utf8");
    const vercel = JSON.parse(fs.readFileSync(path.join(root, "vercel.json"), "utf8")) as {
      rewrites: Array<{ source: string; destination: string }>;
    };
    expect(routerSource).toContain('path: "/ops"');
    const opsRewrite = vercel.rewrites.find((rewrite) => rewrite.source === "/ops");
    const notFoundRewriteIndex = vercel.rewrites.findIndex((rewrite) => rewrite.destination === "/api/not-found");
    expect(opsRewrite).toEqual({ source: "/ops", destination: "/app-shell.html" });
    expect(vercel.rewrites.indexOf(opsRewrite!)).toBeLessThan(notFoundRewriteIndex);
  });
});
