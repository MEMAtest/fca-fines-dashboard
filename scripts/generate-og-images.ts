/**
 * Generate unique OG images (1200x630) for each blog article.
 *
 * Uses satori to render a branded card with title overlay,
 * then converts SVG to PNG via @resvg/resvg-js.
 *
 * Output: dist/og/{slug}.png
 */

import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import type { ReactNode } from "react";
import satori from "satori";
import { Resvg } from "@resvg/resvg-js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const ROOT = join(__dirname, "..");
const DIST = join(ROOT, "dist");
const OG_DIR = join(DIST, "og");

import { getPublishedAllArticles } from "../src/data/blogArticles.js";
import { heroArtFor } from "../src/data/researchArt.js";

const WIDTH = 1200;
const HEIGHT = 630;

async function main() {
  // Load font
  const fontPath = join(__dirname, "fonts", "SpaceGrotesk-Bold.ttf");
  if (!existsSync(fontPath)) {
    console.error("ERROR: SpaceGrotesk-Bold.ttf not found at", fontPath);
    process.exit(1);
  }
  const fontBuffer = readFileSync(fontPath);
  const fontData = fontBuffer.buffer.slice(
    fontBuffer.byteOffset,
    fontBuffer.byteOffset + fontBuffer.byteLength,
  );

  // Ensure output directory exists
  if (!existsSync(OG_DIR)) {
    mkdirSync(OG_DIR, { recursive: true });
  }

  const allArticles = getPublishedAllArticles().map((article) => ({
    slug: article.slug,
    title: article.title,
    category: article.category,
  }));

  console.log(`Generating ${allArticles.length} OG images...`);

  const picture = (path: string, type: string) => `data:image/${type};base64,${readFileSync(join(ROOT, path)).toString("base64")}`;
  const mark = picture("public/regactions-mark.svg", "svg+xml");
  const pictures = new Map<string, string>();

  for (const article of allArticles) {
    const art = heroArtFor(article.slug);
    const file = art.file.replace("/research-art/", "scripts/og-art/").replace(/\.webp$/, ".jpg");
    if (!pictures.has(file)) pictures.set(file, picture(file, "jpeg"));
    const box = (style: Record<string, unknown>, children: unknown) => ({ type: "div", props: { style: { display: "flex", ...style }, children } });
    const image = (src: string, width: number, height: number, style = {}) => ({ type: "img", props: { src, width, height, style } });
    const size = article.title.length > 75 ? 38 : article.title.length > 55 ? 44 : 50;

    // The same ivory page, green and drawing as the article itself.
    const svg = await satori(
      box({ width: WIDTH, height: HEIGHT, background: "#FAF8F2", fontFamily: "Space Grotesk", borderTop: "10px solid #0B8560" }, [
        box({ flexDirection: "column", justifyContent: "space-between", width: 640, padding: "46px 30px 46px 60px" }, [
          box({ alignItems: "center", gap: 14 }, [
            image(mark, 46, 46),
            box({ fontSize: 30, letterSpacing: "-0.5px" }, [box({ color: "#0B1F2A" }, "Reg"), box({ color: "#0B8560" }, "Actions")]),
          ]),
          box({ flexDirection: "column" }, [
            box({ color: "#0B8560", fontSize: 20, marginBottom: 18 }, article.category),
            box({ color: "#0B1F2A", fontSize: size, lineHeight: 1.16, letterSpacing: "-0.8px" }, article.title),
          ]),
          box({ color: "#4A5B66", fontSize: 22 }, "regactions.com"),
        ]),
        box({ alignItems: "center", justifyContent: "center", width: 560, paddingRight: 50 }, [
          image(pictures.get(file)!, 510, Math.round(510 * art.height / art.width), { borderRadius: 18 }),
        ]),
      ]) as unknown as ReactNode,
      { width: WIDTH, height: HEIGHT, fonts: [{ name: "Space Grotesk", data: fontData, weight: 700, style: "normal" }] },
    );

    const resvg = new Resvg(svg, {
      fitTo: { mode: "width", value: WIDTH },
    });
    const png = resvg.render().asPng();

    const outPath = join(OG_DIR, `${article.slug}.png`);
    writeFileSync(outPath, png);
  }

  console.log(`  Created ${allArticles.length} OG images in dist/og/`);
}

main().catch((error) => {
  console.error("OG image generation failed:", error);
  process.exit(1);
});
