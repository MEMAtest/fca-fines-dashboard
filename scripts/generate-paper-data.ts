/**
 * Figures and maps for the long research papers. Run by hand when a paper is revised:
 *   npx tsx scripts/generate-paper-data.ts --write
 * The papers are dated, so their figures are a snapshot and do not move with the live country data.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { geoNaturalEarth1, geoPath } from "d3-geo";
import { feature } from "topojson-client";
import { iso2ForFeature } from "../src/data/atlasResolve.js";
import { COUNTRIES } from "../src/data/countries.js";
import { FATF_ASSESSMENT_RECORDS } from "../src/data/fatfAssessmentData.js";
import { SMALL_PLACE_COORDS } from "../src/data/smallPlaceCoords.js";
import retention from "../src/data/papers/retention.json" with { type: "json" };

export interface PracticeRow {
  iso2: string; name: string;
  /** Written rules rated Compliant or Largely Compliant, out of those rated. */
  law: number; rules: number;
  /** One letter for each of the 11 practice outcomes: H, S, M or L. */
  marks: string;
  /** Month the full report was published, and month of the latest rating change. */
  assessed: string; rated: string; method: string;
}

const NAMES = new Map(COUNTRIES.map((country) => [country.iso2, country.name]));
const good = (marks: string) => [...marks].filter((mark) => mark === "H" || mark === "S").length;

export function practiceRows(): PracticeRow[] {
  return Object.values(FATF_ASSESSMENT_RECORDS).map((record) => {
    const law = Object.values(record.technicalCompliance);
    return {
      iso2: record.iso2, name: NAMES.get(record.iso2) ?? record.country,
      law: law.filter((mark) => mark === "C" || mark === "LC").length, rules: law.length,
      marks: Array.from({ length: 11 }, (_, index) => record.effectiveness[`IO${index + 1}`]?.[0] ?? "-").join(""),
      assessed: record.assessmentDate ?? "", rated: record.ratingsDate ?? "", method: record.methodology,
    };
  }).sort((a, b) => a.name.localeCompare(b.name));
}

/** A world map as one small picture. Places too small to see get a dot, so nobody disappears. */
function worldMap(colourOf: (iso2: string) => string | null, title: string): string {
  const topology = JSON.parse(readFileSync("public/world-countries-110m.json", "utf8"));
  const { features } = feature(topology, topology.objects.countries) as unknown as { features: Array<{ id?: string; properties: { name: string } }> };
  const land = features.filter((shape) => shape.properties.name !== "Antarctica");
  const projection = geoNaturalEarth1().fitExtent([[4, 4], [996, 486]], { type: "FeatureCollection", features: land } as never);
  const path = geoPath(projection).digits(1);
  const drawn = new Set<string>();
  const shapes = land.map((shape) => {
    const iso2 = iso2ForFeature(shape) ?? "";
    if (iso2) drawn.add(iso2);
    return `<path fill="${colourOf(iso2) ?? "#e4e2d8"}" d="${path(shape as never)}"/>`;
  });
  const dots = Object.entries(SMALL_PLACE_COORDS).filter(([iso2]) => !drawn.has(iso2) && colourOf(iso2)).map(([iso2, { lat, lng }]) => {
    const [x, y] = projection([lng, lat])!;
    return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="4.2" fill="${colourOf(iso2)}"/>`;
  });
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 490" role="img"><title>${title}</title><g stroke="#fdfbf6" stroke-width=".7" stroke-linejoin="round">${shapes.join("")}${dots.join("")}</g></svg>\n`;
}

const step = (value: number, limits: number[], colours: string[]) => colours[limits.filter((limit) => value >= limit).length];
export const PRACTICE_COLOURS = ["#c8762c", "#efd7a6", "#93b8a2", "#1f5140"];
export const LAW_COLOURS = PRACTICE_COLOURS;
export const RETENTION_COLOURS = ["#cfddd0", "#7fa78f", "#1f5140"];

function main() {
  const rows = practiceRows();
  const byCode = new Map(rows.map((row) => [row.iso2, row]));
  const files: Record<string, string> = {
    "src/data/papers/practice.json": `[\n${rows.map((row) => JSON.stringify(row)).join(",\n")}\n]\n`,
    "public/papers/law-map.svg": worldMap((iso2) => { const row = byCode.get(iso2); return row ? step(row.law / row.rules, [0.25, 0.5, 0.75], LAW_COLOURS) : null; }, "Share of FATF's written rules each country meets"),
    "public/papers/practice-map.svg": worldMap((iso2) => { const row = byCode.get(iso2); return row ? step(good(row.marks) / 11, [0.25, 0.5, 0.75], PRACTICE_COLOURS) : null; }, "Share of FATF's practice tests each country does well on"),
    "public/papers/retention-map.svg": worldMap((iso2) => { const years = (retention.years as Record<string, number>)[iso2]; return years ? step(years, [6, 10], RETENTION_COLOURS) : null; }, "How long anti-money laundering records must be kept"),
  };
  for (const [file, text] of Object.entries(files)) {
    if (process.argv.includes("--write")) writeFileSync(file, text);
    console.log(file, `${Math.round(text.length / 1024)} KB`);
  }
}
if (process.argv[1]?.endsWith("generate-paper-data.ts")) main();
