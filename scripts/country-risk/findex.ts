import { parse } from "csv-parse/sync";
import { getCountryByIso3 } from "../../src/data/countries.js";

export type Survey = { request: number | null; sent: number | null; pin: number | null };
const aggregates = new Set(["LMY","EAP","ECA","MNA","SSA","LAC","SAS","LIC","LMC","UMC"]);
function share(value: string) {
  if (value === "NA") return null;
  if (!value?.trim() || !Number.isFinite(Number(value)) || +value < 0 || +value > 1)
    throw Error("Invalid Findex proportion");
  return +value;
}
export function surveyRows(csv: string): Record<string,Survey> {
  const result: Record<string,Survey> = {};
  const seen = new Set<string>();
  const rows = parse(csv, { columns:true, bom:true, skip_empty_lines:true }) as Record<string,string>[];
  for (const row of rows) {
    if (row.year !== "2024" || row.group !== "all" || row.group2 !== "all") continue;
    const request = share(row.con21), sent = share(row.con22), pin = share(row.fin13e);
    if (request === null && pin === null && sent === null) continue;
    if (aggregates.has(row.codewb)) continue;
    const iso = getCountryByIso3(row.codewb)?.iso2;
    if (!iso || seen.has(iso)) throw Error("Review Findex economy " + row.codewb);
    if (sent !== null && (request === null || sent > request)) throw Error("Review Findex denominator " + iso);
    seen.add(iso);
    result[iso] = { request, sent, pin };
  }
  return Object.fromEntries(Object.entries(result).sort(([a],[b])=>a.localeCompare(b)));
}
