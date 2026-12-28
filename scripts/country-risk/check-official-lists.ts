#!/usr/bin/env npx tsx
/**
 * Has the US drug list, the US terrorism list or the French tax list changed
 * since we last read it? Each is checked through an official open data feed.
 * Exit 0 = same, 1 = something changed or could not be read.
 */
import { fileURLToPath } from "node:url";
import { FRENCH_TAX_LIST } from "../../src/data/frenchTaxList.js";
import { US_DRUG_LIST, US_TERRORISM_LIST } from "../../src/data/usCountryLists.js";

const FRENCH_MONTHS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];

/** The newest order the French tax authority says changed the list, as a date. */
export function lastFrenchOrder(html: string): string | null {
  const text = html.replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/\s+/g, " ").normalize("NFC");
  const dates = [...text.matchAll(/arrêté du (\d{1,2})(?:\s?er)? (\p{L}+) (20\d\d) modifiant/gu)].flatMap(([, day, month, year]) => {
    const at = FRENCH_MONTHS.indexOf(month.toLowerCase());
    return at < 0 ? [] : [`${year}-${String(at + 1).padStart(2, "0")}-${day.padStart(2, "0")}`];
  });
  return dates.sort().reverse()[0] ?? null;
}

interface Notice { title: string; document_number: string }
export const newestNotice = (notices: Notice[], title: RegExp) => notices.find((notice) => title.test(notice.title))?.document_number ?? null;

async function json(url: string, query: Array<[string, string]>) {
  const response = await fetch(`${url}?${new URLSearchParams(query)}`, { headers: { "User-Agent": "country-list-check/1.0" }, signal: AbortSignal.timeout(30_000) });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.json();
}

const REGISTER = "https://www.federalregister.gov/api/v1/documents.json";
const FIELDS: Array<[string, string]> = [["order", "newest"], ["per_page", "20"], ["fields[]", "title"], ["fields[]", "document_number"]];

const CHECKS: Array<{ name: string; file: string; held: string; read: () => Promise<string | null> }> = [
  {
    name: "US drug list", file: "src/data/usCountryLists.ts", held: US_DRUG_LIST.documentNumber,
    read: async () => newestNotice((await json(REGISTER, [["conditions[term]", '"major drug transit or major illicit drug producing countries"'], ["conditions[type][]", "PRESDOCU"], ...FIELDS])).results ?? [], /major drug transit/i),
  },
  {
    name: "US terrorism list", file: "src/data/usCountryLists.ts", held: US_TERRORISM_LIST.lastNotice,
    read: async () => newestNotice((await json(REGISTER, [["conditions[term]", '"state sponsor of terrorism"'], ["conditions[agencies][]", "state-department"], ["conditions[type][]", "NOTICE"], ...FIELDS])).results ?? [], /state sponsors? of terrorism/i),
  },
  {
    name: "French tax list", file: "src/data/frenchTaxList.ts", held: FRENCH_TAX_LIST.lastAmendedBy,
    read: async () => lastFrenchOrder((await json("https://data.economie.gouv.fr/api/explore/v2.1/catalog/datasets/bofip-vigueur/records", [["where", 'identifiant_juridique="BOI-INT-DG-20-50-10"'], ["limit", "1"]])).results?.[0]?.contenu_html ?? ""),
  },
];

async function main(): Promise<number> {
  const results = await Promise.all(CHECKS.map(async ({ name, file, held, read }) => {
    try {
      const found = await read();
      if (!found) return `${name}: the source could not be understood; its layout may have changed.`;
      if (found !== held) return `${name}: the source now shows ${found}, we hold ${held}. Update ${file}.`;
      console.log(`${name}: unchanged (${held}).`);
      return null;
    } catch (error) {
      return `${name}: could not be read (${error instanceof Error ? error.message : error}).`;
    }
  }));
  const problems = results.filter((item): item is string => Boolean(item));
  for (const problem of problems) console.error(problem);
  return problems.length ? 1 : 0;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) process.exitCode = await main();
