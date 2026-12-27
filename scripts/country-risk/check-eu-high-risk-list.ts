#!/usr/bin/env npx tsx
/**
 * Compare our EU high-risk list with the Commission's published table.
 * The list sets minimum scores, so an unnoticed amendment is a wrong score.
 * Exit 0 = same, 1 = the list changed, 2 = the page could not be read.
 */
import { fileURLToPath } from "node:url";
import { resolveCountry } from "../../src/data/countries.js";
import { EU_HIGH_RISK_LIST, EU_HIGH_RISK_SOURCE_URL } from "../../src/data/euHighRiskList.js";

const text = (html: string) => html
  .replace(/<[^>]+>/g, " ").replace(/&nbsp;|&#160;/g, " ").replace(/&#0?39;|&rsquo;|&#8217;|’/g, "'")
  .replace(/&ocirc;/g, "ô").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();

export function parseEuHighRiskTable(html: string): { iso2: string[]; unknown: string[] } {
  const iso2 = new Set<string>();
  const unknown: string[] = [];
  for (const row of html.match(/<tr[\s\S]*?<\/tr>/g) ?? []) {
    const cells = (row.match(/<t[dh][\s\S]*?<\/t[dh]>/g) ?? []).map(text);
    // Only rows that pair a name with a date belong to the list.
    if (cells.length < 2 || !/^\d{1,2} [A-Z][a-z]+ 20\d\d/.test(cells[1])) continue;
    const name = cells[0].replace(/\s*\([^)]*\)\s*/g, " ").replace(/[*\d]+$/, "").trim();
    const country = /democratic people's republic of korea/i.test(name) ? { iso2: "KP" } : resolveCountry(name);
    if (country) iso2.add(country.iso2);
    else unknown.push(name);
  }
  return { iso2: [...iso2].sort(), unknown };
}

export function compareEuHighRiskList(published: string[], held = Object.keys(EU_HIGH_RISK_LIST)) {
  return {
    added: published.filter((code) => !held.includes(code)),
    removed: held.filter((code) => !published.includes(code)).sort(),
  };
}

async function main(): Promise<number> {
  let html: string;
  try {
    const response = await fetch(EU_HIGH_RISK_SOURCE_URL, { signal: AbortSignal.timeout(30_000) });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    html = await response.text();
  } catch (error) {
    console.error(`EU high-risk list could not be read: ${error instanceof Error ? error.message : error}`);
    return 2;
  }
  const { iso2, unknown } = parseEuHighRiskTable(html);
  if (iso2.length < 10) {
    console.error(`Only ${iso2.length} countries found; the page layout has probably changed.`);
    return 2;
  }
  const { added, removed } = compareEuHighRiskList(iso2);
  if (added.length || removed.length || unknown.length) {
    console.error(`EU high-risk list changed. Added: ${added.join(", ") || "none"}. Removed: ${removed.join(", ") || "none"}. Not recognised: ${unknown.join(", ") || "none"}. Update src/data/euHighRiskList.ts.`);
    return 1;
  }
  console.log(`EU high-risk list unchanged: ${iso2.length} countries.`);
  return 0;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) process.exitCode = await main();
