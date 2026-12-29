/**
 * Turns what someone pastes or uploads into a list of countries. Runs in the
 * browser: the file itself is never sent anywhere, only the countries picked
 * from it, and only when the reader asks for emails.
 */
import { COUNTRIES, getCountryByIso2, resolveCountry, type Country } from "./countries.js";

export const WATCHLIST_PATH = "/watchlist";

export interface ParsedCountryList {
  countries: Country[];
  /** Entries that look like they were meant to be a country, as written. */
  unknown: string[];
}

const COUNTRY_HEADER = /country|countries|jurisdiction|nation|territor|domicile|residen|\biso\b|incorporat/i;
const clean = (value: string) => value.replace(/^\uFEFF/, "").trim().replace(/^["'\s]+|["'\s.]+$/g, "").trim();

/** Upper-case or full names only for two and three letters, so "is", "no" and "and" in running text are not countries. */
function toCountry(value: string, strict: boolean): Country | undefined {
  const text = clean(value);
  if (strict && text.length <= 3 && text !== text.toUpperCase()) return undefined;
  return resolveCountry(text);
}

function add(into: ParsedCountryList, value: string, strict: boolean) {
  const text = clean(value);
  if (!/\p{L}/u.test(text)) return;
  const country = toCountry(text, strict);
  if (!country) {
    if (!into.unknown.includes(text)) into.unknown.push(text);
  } else if (!into.countries.includes(country)) into.countries.push(country);
}

/** Rows of cells from a spreadsheet: finds the columns holding countries and ignores the rest. */
export function parseCountryRows(rows: string[][]): ParsedCountryList {
  const result: ParsedCountryList = { countries: [], unknown: [] };
  const filled = rows.map((row) => row.map((cell) => clean(String(cell ?? "")))).filter((row) => row.some(Boolean));
  const width = Math.max(0, ...filled.map((row) => row.length));
  if (width === 1 && filled.length === 1) return parseCountryText(filled[0][0]);
  const isHeader = filled.length > 1 && filled[0].some((cell) => COUNTRY_HEADER.test(cell) && !resolveCountry(cell));
  const body = isHeader ? filled.slice(1) : filled;
  const share = (column: number) => {
    const cells = body.map((row) => row[column] ?? "").filter((cell) => /\p{L}/u.test(cell));
    return cells.length ? cells.filter((cell) => toCountry(cell, true)).length / cells.length : 0;
  };
  const columns = Array.from({ length: width }, (_, index) => index);
  const named = isHeader ? columns.filter((column) => COUNTRY_HEADER.test(filled[0][column] ?? "") && share(column) > 0) : [];
  const chosen = named.length ? named : columns.filter((column) => share(column) >= 0.5);
  for (const row of body) for (const column of width === 1 ? [0] : chosen) if (row[column]) add(result, row[column], false);
  return result;
}

export function parseCountryText(text: string): ParsedCountryList {
  const lines = text.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  // Copied from a spreadsheet.
  if (lines.some((line) => line.includes("\t"))) return parseCountryRows(lines.map((line) => line.split("\t")));
  const result: ParsedCountryList = { countries: [], unknown: [] };
  for (const line of lines) {
    // "Korea, Republic of" is one country; "GB, FR, PA" is three.
    if (resolveCountry(clean(line))) add(result, line, false);
    else {
      const cells = line.split(/[,;|]/);
      const spaced = cells.length === 1 && /^([A-Z]{2,3}\s+)+[A-Z]{2,3}$/.test(clean(line)) ? clean(line).split(/\s+/) : cells;
      for (const cell of spaced) if (!(lines.length > 1 && line === lines[0] && COUNTRY_HEADER.test(cell))) add(result, cell, false);
    }
  }
  return result;
}

const known = new Set(COUNTRIES.map((country) => country.iso2));

/** One fixed order, so the same countries always make the same address. */
export function watchlistPath(countries: ReadonlyArray<Pick<Country, "iso2">>): string {
  const codes = [...new Set(countries.map((country) => country.iso2.toUpperCase()))].filter((code) => known.has(code)).sort();
  return codes.length ? `${WATCHLIST_PATH}/${codes.join("-").toLowerCase()}` : WATCHLIST_PATH;
}

/**
 * The link that opens a list. The countries go after the #, which browsers keep
 * to themselves, so a list never reaches our server logs or visit counts.
 */
export const watchlistHref = (path: string) => path.replace(/^\/watchlist\/(.+)$/, "/watchlist#$1");

/** Null when any code in the address is not a country we cover. */
export function countriesFromWatchlistPath(path: string): Country[] | null {
  const codes = path.match(/^\/watchlist\/([a-z]{2}(?:-[a-z]{2})*)$/i)?.[1]?.toUpperCase().split("-");
  if (!codes) return null;
  const countries = [...new Set(codes)].map((code) => getCountryByIso2(code));
  if (countries.some((country) => !country)) return null;
  return (countries as Country[]).sort((a, b) => a.iso2.localeCompare(b.iso2));
}
