import { describe, expect, it } from "vitest";
import type { VercelRequest, VercelResponse } from "@vercel/node";
import badge, { escapeXml, parseBadgeIso2 } from "./[iso2].js";

it.each([
  ["NG", "6.7", false],
  ["BY", "5", false],
  ["IR", "8.5", true],
] as const)("publishes one versioned badge for %s", (iso2, score, provisional) => {
  const request = { method: "GET", query: { iso2 } } as unknown as VercelRequest;
  let svg = "";
  const response = {
    setHeader() {},
    status(code: number) { expect(code).toBe(200); return this; },
    send(body: string) { svg = body; },
  } as unknown as VercelResponse;
  badge(request, response);
  expect(svg).toContain(`(${score}/10)`);
  expect(svg).toContain("Methodology 4.0.0");
  expect(svg.includes("Provisional rating")).toBe(provisional);
});

describe("badge input hardening", () => {
  it("rejects hostile or malformed codes before any lookup", () => {
    for (const bad of ["GB/../..", "%00", "AAA", "", "1B", "G B", "İR", "gb.svg.svg", "<svg>"]) {
      expect(parseBadgeIso2(bad), bad).toBeNull();
    }
  });

  it("accepts real codes in any case, with or without .svg", () => {
    expect(parseBadgeIso2("gb")).toBe("GB");
    expect(parseBadgeIso2("IR.svg")).toBe("IR");
    expect(parseBadgeIso2("ci.SVG")).toBe("CI");
  });

  it("escapes every XML-significant character", () => {
    expect(escapeXml(`Côte d'Ivoire & <friends> "quoted"`)).toBe(
      "Côte d&apos;Ivoire &amp; &lt;friends&gt; &quot;quoted&quot;",
    );
  });
});
