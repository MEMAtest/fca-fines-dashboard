import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { getPublicBlogArticles, getPublicYearlyArticles } from "./blogArticles.js";
import { ART_SPACING, RESEARCH_ART, artForList, artKeyFor, cardArtFor, heroArtFor } from "./researchArt.js";

const slugs = [...getPublicBlogArticles(), ...getPublicYearlyArticles()].map((article) => article.slug);

/** Width and height from the webp header. */
function webpSize(path: string) {
  const bytes = readFileSync(path);
  const kind = bytes.toString("ascii", 12, 16);
  if (kind === "VP8X") return [bytes.readUIntLE(24, 3) + 1, bytes.readUIntLE(27, 3) + 1];
  if (kind === "VP8 ") return [bytes.readUInt16LE(26) & 0x3fff, bytes.readUInt16LE(28) & 0x3fff];
  const bits = bytes.readUInt32LE(21);
  return [(bits & 0x3fff) + 1, ((bits >> 14) & 0x3fff) + 1];
}

describe("research art", () => {
  it("has every listed file, at the listed size, with words for it", () => {
    for (const art of Object.values(RESEARCH_ART)) {
      const path = join("public", art.file);
      expect(existsSync(path), art.file).toBe(true);
      expect(webpSize(path), art.file).toEqual([art.width, art.height]);
      expect(art.alt.length).toBeGreaterThan(10);
    }
    expect(readdirSync("public/research-art")).toHaveLength(Object.keys(RESEARCH_ART).length);
  });

  it("gives every article a picture", () => {
    for (const slug of slugs) {
      expect(RESEARCH_ART[artKeyFor(slug)], slug).toBeDefined();
      expect(heroArtFor(slug).width, slug).toBeGreaterThanOrEqual(500);
    }
    expect(artForList(slugs).every(Boolean)).toBe(true);
  });

  it("never repeats a picture close by, in any order", () => {
    for (const list of [slugs, [...slugs].reverse(), [...slugs].sort()]) {
      const files = artForList(list).map((art) => art.file);
      files.forEach((file, index) => expect(files.slice(Math.max(0, index - ART_SPACING), index)).not.toContain(file));
    }
  });

  it("never shows a picture twice on an article page", () => {
    for (const slug of slugs) {
      const onPage = [heroArtFor(slug), RESEARCH_ART.riskBased];
      const cards = cardArtFor(slugs.filter((other) => other !== slug).slice(0, 3), onPage).map((art) => art.file);
      expect(new Set([...cards, ...onPage.map((art) => art.file)]).size, slug).toBe(3 + new Set(onPage).size);
    }
  });

  it("has a copy of every picture that the sharing images can read", () => {
    for (const art of Object.values(RESEARCH_ART)) expect(existsSync(art.file.replace("/research-art/", "scripts/og-art/").replace(/\.webp$/, ".jpg")), art.file).toBe(true);
  });

  it("uses the obvious picture where the subject is clear", () => {
    expect(artKeyFor("sanctions-compliance-enforcement")).toBe("sanctions");
    expect(artKeyFor("aml-kyc-enforcement-trends")).toBe("dueDiligence");
    expect(artKeyFor("consumer-duty-three-years-enforcement")).toBe("consumers");
  });
});
