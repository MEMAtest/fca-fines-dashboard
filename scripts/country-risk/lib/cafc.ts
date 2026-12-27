/** Verify an exact RCMP open-data vintage from stdin. Never persist or print individual rows. */
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import { Readable } from "node:stream";
import { parse } from "csv-parse";
import { isDeepStrictEqual } from "node:util";
import { cafcReports } from "../../../src/data/cafcReports.js";

export const cafcDigest = "c46f61591da71eadd91c3e47ed3e3cb8102880a8861c027ab7a35182c8bd719c";
const codes = new Map<string, string>([
  ["Afghanistan", "AF"],
  ["Antigua and Barbuda", "AG"],
  ["Armenia", "AM"],
  ["Angola", "AO"],
  ["Barbados", "BB"],
  ["Bahrain", "BH"],
  ["Burundi", "BI"],
  ["Bermuda", "BM"],
  ["Bahamas", "BS"],
  ["Central African Republic", "CF"],
  ["Chile", "CL"],
  ["Curaçao", "CW"],
  ["Algeria", "DZ"],
  ["Fiji", "FJ"],
  ["Georgia", "GE"],
  ["Guernsey", "GG"],
  ["Guyana", "GY"],
  ["Haiti", "HT"],
  ["Isle of Man", "IM"],
  ["Jamaica", "JM"],
  ["Saint Kitts and Nevis", "KN"],
  ["Kuwait", "KW"],
  ["Cayman Islands", "KY"],
  ["Libya", "LY"],
  ["Myanmar", "MM"],
  ["Macao", "MO"],
  ["Mauritius", "MU"],
  ["Maldives", "MV"],
  ["New Zealand", "NZ"],
  ["Oman", "OM"],
  ["Qatar", "QA"],
  ["Rwanda", "RW"],
  ["Saudi Arabia", "SA"],
  ["Sudan", "SD"],
  ["Suriname", "SR"],
  ["Trinidad and Tobago", "TT"],
  ["Taiwan, Province of China", "TW"],
  ["Uruguay", "UY"],
  ["Saint Vincent and the Grenadines", "VC"],
  ["Virgin Islands, British", "VG"],
  ["Vanuatu", "VU"],
  ["Yemen", "YE"],
]);

// The country column is a tag. No inferred jurisdictions, parent economies or fuzzy matches.
export async function aggregateCafc(input: Readable) {
  const digest = createHash("sha256");
  const seen = new Set<string>();
  const reports: Record<string, { reports: number; lastYear: number }> = {};
  const parser = parse({ bom: true, columns: true });
  input.on("data", chunk => digest.update(chunk));
  input.on("error", () => parser.destroy(new Error("Interrupted CAFC input")));
  input.pipe(parser);
  for await (const row of parser) {
    const id = row["Numéro d'identification / Number ID"];
    const date = row["Date Received / Date reçue"];
    if (!/^\d+$/.test(id) || seen.has(id) || !/^\d{4}-\d{2}-\d{2}$/.test(date)
      || date < "2021-01-01" || date > "2025-09-30" || !row.Country)
      throw new Error("Check CAFC schema, dates or duplicate records");
    seen.add(id);
    const iso2 = codes.get(row.Country);
    if (!iso2) continue;
    const entry = reports[iso2] ??= { reports: 0, lastYear: 0 };
    entry.reports++;
    entry.lastYear = Math.max(entry.lastYear, Number(date.slice(0, 4)));
  }
  return { hash: digest.digest("hex"), records: seen.size, reports };
}

export async function verifyCafc(input: Readable) {
  const data = await aggregateCafc(input);
  if (data.hash !== cafcDigest || data.records !== 350361 || !isDeepStrictEqual(data.reports, cafcReports))
    throw new Error("Check CAFC source vintage or aggregate mismatch before any update");
  return { hash: data.hash, records: data.records, matchedJurisdictions: Object.keys(data.reports).length };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  verifyCafc(process.stdin)
    .then(result => console.log(JSON.stringify(result)))
    .catch(() => { console.error("CAFC check failed; review source, schema, dates and totals."); process.exitCode = 1; });
}
