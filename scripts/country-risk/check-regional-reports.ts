#!/usr/bin/env npx tsx
/**
 * Look for new mutual evaluation and follow-up reports on the regional bodies
 * that publish them openly. FATF's own site refuses automated reading, so it is
 * not used here. Bodies whose sites refuse or rule out automated reading
 * (MONEYVAL, EAG, MENAFATF) or cannot be reached (GABAC) are not checked.
 *
 * Exit 0 = nothing new, 1 = new reports to add, 2 = a listing could not be read.
 * --write records the check date for each body that was read and had nothing new.
 * --accept "<report>" ... marks only the named reports as handled; use it after adding
 * their ratings. --accept-all marks everything listed, for first-time setup.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const SEEN_FILE = join(HERE, "data", "fatf-regional-reports-seen.json");
const CHECKS_FILE = join(HERE, "..", "..", "src", "data", "fatfRegionalChecks.json");
const USER_AGENT = "RegActions-Country-Risk/3.0";

const clean = (value: string) => value.replace(/<[^>]+>/g, " ").replace(/&amp;/g, "&").replace(/&#8217;|&rsquo;/g, "’").replace(/\s+/g, " ").trim();
const hrefs = (html: string) => [...html.matchAll(/<a[^>]+href="([^"]+)"/g)].map((match) => clean(match[1]));
const fileName = (href: string) => decodeURIComponent(href.split("/").pop() ?? href);
/** Report names use spaces, hyphens or underscores between words. */
const words = (name: string) => name.replace(/[_-]+/g, " ");
const unique = (values: string[]) => [...new Set(values)].sort();

export interface RegionalBody {
  /** Newest first when a body splits its list over several pages. */
  urls: string[];
  /** Fewer reports than this means the page layout has changed. */
  minimum: number;
  reports: (page: string) => string[];
}

export const REGIONAL_BODIES: Record<string, RegionalBody> = {
  APG: {
    urls: [0, 1, 2].map((page) => `https://apgml.org/documents?category=139&page=${page}`), minimum: 10,
    reports: (html) => unique(hrefs(html).filter((href) => /\.pdf$/i.test(href)).map(fileName).filter((name) => /\b(mer|fur)\b|evaluation|follow ?up/i.test(words(name)))),
  },
  CFATF: {
    urls: ["https://cfatf-gafic.org/wp-sitemap-posts-wpdmpro-1.xml"], minimum: 40,
    reports: (xml) => unique([...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => match[1].replace(/\/$/, "").split("/").pop()!)
      .filter((slug) => /4mer|5mer|\d(st|nd|rd|th)-(enhanced|regular)?-?follow-up-report|mutual-evaluation-report/i.test(slug))),
  },
  ESAAMLG: {
    urls: ["https://www.esaamlg.org/index.php/all_news"], minimum: 40,
    reports: (html) => unique(hrefs(html).filter((href) => /\/reports\/.*\.pdf$/i.test(href)).map(fileName).filter((name) => /\bMER\b|FUR|TCRR|evaluation|follow/i.test(words(name)))),
  },
  GAFILAT: {
    urls: ["https://biblioteca.gafilat.org/?cat=13"], minimum: 5,
    reports: (html) => unique(hrefs(html).filter((href) => /\.pdf$/i.test(href)).map(fileName)),
  },
  GIABA: {
    urls: ["https://www.giaba.org/publications/index.html?cat=4"], minimum: 5,
    reports: (html) => unique(hrefs(html).filter((href) => href.startsWith("/mutualevaluation/")).map((href) => href.slice("/mutualevaluation/".length))
      .filter((slug) => /follow-up|mutual-evaluation-report/i.test(slug))),
  },
};

export interface RegionalCheck { body: string; listed: string[]; added: string[]; error?: string }

export async function checkBody(body: string, seen: string[], load: (url: string) => Promise<string>): Promise<RegionalCheck> {
  const { urls, minimum, reports } = REGIONAL_BODIES[body];
  try {
    const pages = (await Promise.all(urls.map(load))).map(reports);
    const listed = unique(pages.flat());
    if (listed.length < minimum) throw new Error(`only ${listed.length} reports found; the page layout has probably changed`);
    // The oldest page must reach something already handled, or reports may have moved out of view.
    if (seen.length && !pages[pages.length - 1].some((report) => seen.includes(report))) throw new Error("the list no longer reaches reports already handled; some may have been missed");
    return { body, listed, added: listed.filter((report) => !seen.includes(report)) };
  } catch (error) {
    return { body, listed: [], added: [], error: error instanceof Error ? error.message : String(error) };
  }
}

async function load(url: string): Promise<string> {
  const response = await fetch(url, { headers: { "User-Agent": USER_AGENT }, signal: AbortSignal.timeout(45_000) });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.text();
}

async function main(): Promise<number> {
  const acceptAll = process.argv.includes("--accept-all");
  const at = process.argv.indexOf("--accept");
  const accepted = at < 0 ? [] : process.argv.slice(at + 1).filter((value) => !value.startsWith("--"));
  const write = acceptAll || accepted.length > 0 || process.argv.includes("--write");
  const seen = JSON.parse(readFileSync(SEEN_FILE, "utf8")) as Record<string, string[]>;
  const checks = JSON.parse(readFileSync(CHECKS_FILE, "utf8")) as Record<string, string>;
  const results = await Promise.all(Object.keys(REGIONAL_BODIES).map((body) => checkBody(body, seen[body] ?? [], load)));
  for (const result of results) {
    const handled = result.added.filter((report) => acceptAll || accepted.includes(report));
    if (!handled.length) continue;
    console.log(`${result.body}: accepted ${handled.join(", ")}`);
    seen[result.body] = unique([...(seen[result.body] ?? []), ...handled]);
    result.added = result.added.filter((report) => !handled.includes(report));
  }
  const today = new Date().toISOString().slice(0, 10);
  for (const { body, listed, added, error } of results) {
    if (error) console.error(`${body}: could not be read (${error})`);
    else if (added.length) console.error(`${body}: new reports\n${added.map((report) => `  - ${report}`).join("\n")}`);
    else console.log(`${body}: nothing new, ${listed.length} reports listed`);
    if (error) continue;
    // An unread or unhandled report leaves the date alone, so those countries age visibly.
    if (!added.length) checks[body] = today;
  }
  if (write) writeFileSync(CHECKS_FILE, `${JSON.stringify(checks, null, 2)}\n`);
  if (write) writeFileSync(SEEN_FILE, `${JSON.stringify(seen, null, 2)}\n`);
  if (results.some(({ added }) => added.length)) return 1;
  return results.some(({ error }) => error) ? 2 : 0;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) process.exitCode = await main();
