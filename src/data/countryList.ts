/**
 * Turns what someone pastes or uploads into a list of countries. Runs in the
 * browser: the file itself is never sent anywhere, only the countries picked
 * from it, and only when the reader asks for emails.
 */
import { COUNTRIES, getCountryByIso2, type Country } from "./countries.js";
import { findCountry } from "./countryNames.js";

export const WATCHLIST_PATH = "/watchlist";

export interface ParsedCountryList {
  countries: Country[];
  /** Entries that look like they were meant to be a country, as written. */
  unknown: string[];
}

/** A heading that names a country, but not a person or a number about one ("Country manager", "Country risk"). */
const COUNTRY_HEADER = /\b(countr(?:y|ies)|nations?|nationality|jurisdictions?|territor(?:y|ies)|domicile)\b/i;
const NOT_A_COUNTRY = /\b(manager|head|lead|officer|director|contact|owner|desk|team|risk|score|rating|phone|dial\w*|register|report|list|name of)\b/i;
/** Headings that may hold countries, believed only when most of the column does. */
const MAYBE_HEADER = /residen|incorporat|\biso\b|location|\bbased\b|registered|origin|destination|citizen/i;
const OTHER_PLACE = /\b(state|province|county|city|town|region|address|post ?code)\b/i;
const BLANKS = /^(n\/a|n\.a\.?|none|nil|unknown|tbc|tbd|not (known|applicable|available)|other)$/i;
const YES_NO = /^(yes|no|y|n|true|false)$/i;
/** Codes that are also American states or titles, so a column of them proves nothing. */
const LOOKALIKES = new Set("AL AK AZ AR CA CO CT DE FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY DC MR DR SR JR".split(" "));

const clean = (value: string) => value.replace(/^\uFEFF/, "").trim().replace(/^(?:[-*•·–—]|\d+[.)])\s+/, "").replace(/^["'\s]+|["'\s]+$/g, "").replace(/([^.]{4,})\.$/, "$1").trim();
const hasLetters = (value: string) => /\p{L}/u.test(value);

/** Two and three letters count only in capitals here, so "is", "no" and "and" in running text are not countries. */
const looksLikeCountry = (value: string) => !(value.length <= 3 && value !== value.toUpperCase()) && Boolean(findCountry(value));

function add(into: ParsedCountryList, value: string) {
  const text = clean(value);
  if (!hasLetters(text) || BLANKS.test(text)) return;
  const country = findCountry(text);
  if (!country) {
    if (!into.unknown.includes(text)) into.unknown.push(text);
  } else if (!into.countries.includes(country)) into.countries.push(country);
}

/** One line or one cell: "Korea, Republic of" is one country, "GB, FR/PA" is three. */
function addEntry(into: ParsedCountryList, entry: string) {
  const text = clean(entry);
  if (BLANKS.test(text) || findCountry(text)) return add(into, text);
  if (/^([A-Z]{2,3}\s+)+[A-Z]{2,3}$/.test(text)) return text.split(/\s+/).forEach((code) => add(into, code));
  for (const group of text.split(/[;|/\n]/)) {
    const pieces = group.split(",").map(clean).filter(Boolean);
    for (let at = 0; at < pieces.length;) {
      // A name written the other way round takes its next piece or two with it, unless each is a country already.
      const size = [3, 2].find((length) => {
        const part = pieces.slice(at, at + length);
        return part.length === length && part.some((piece) => !findCountry(piece)) && findCountry(part.join(", "));
      }) ?? 1;
      add(into, pieces.slice(at, at + size).join(", "));
      at += size;
    }
  }
}

/** Rows of cells from a spreadsheet: finds the columns holding countries and ignores the rest. */
export function parseCountryRows(rows: string[][]): ParsedCountryList {
  const result: ParsedCountryList = { countries: [], unknown: [] };
  const filled = rows.map((row) => row.map((cell) => clean(String(cell ?? "")))).filter((row) => row.some(Boolean));
  const width = Math.max(0, ...filled.map((row) => row.length));
  const columns = Array.from({ length: width }, (_, index) => index);
  const below = (row: number, column: number) => filled.slice(row).map((cells) => cells[column] ?? "").filter((cell) => hasLetters(cell) && !BLANKS.test(cell));
  const share = (cells: string[]) => cells.length ? cells.filter((cell) => {
    const found: ParsedCountryList = { countries: [], unknown: [] };
    if (looksLikeCountry(cell)) return true;
    if (cell.length > 3) addEntry(found, cell);
    return found.countries.length > 0 && !found.unknown.length;
  }).length / cells.length : 0;

  // The heading is not always in the first row: titles and notes often sit above it.
  let start = 0;
  let chosen: number[] = [];
  const heading = (row: number, column: number) => { const cell = filled[row][column] ?? ""; return cell.length <= 60 && !findCountry(cell) ? cell : ""; };
  const search = (accept: (row: number, column: number) => boolean) => {
    for (let row = 0; row < Math.min(20, filled.length) && !chosen.length; row += 1) {
      chosen = columns.filter((column) => accept(row, column));
      if (chosen.length) start = row + 1;
    }
  };
  const isCountry = (row: number, column: number) => COUNTRY_HEADER.test(heading(row, column)) && !NOT_A_COUNTRY.test(heading(row, column));
  search((row, column) => isCountry(row, column) && share(below(row + 1, column)) > 0);
  search((row, column) => {
    const name = heading(row, column);
    const cells = below(row + 1, column);
    return MAYBE_HEADER.test(name) && !OTHER_PLACE.test(name) && !NOT_A_COUNTRY.test(name) && share(cells) >= 0.5 && !cells.every((cell) => YES_NO.test(cell));
  });
  if (!chosen.length && width === 1) chosen = [0];
  // No heading helps, so the contents must speak for themselves.
  if (!chosen.length) {
    chosen = columns.filter((column) => {
      const cells = below(0, column);
      const codes = cells.every((cell) => cell.length <= 3);
      return codes ? share(cells) >= 0.9 && cells.some((cell) => !LOOKALIKES.has(cell) && !YES_NO.test(cell)) : share(cells) >= 0.6 && cells.some((cell) => cell.length > 3 && looksLikeCountry(cell));
    });
  }
  // Nothing matched, but a column says it holds countries: report what is in it.
  if (!chosen.length) search((row, column) => filled[row].filter(Boolean).length > 1 && isCountry(row, column));

  for (const column of chosen) {
    const cells = below(start, column);
    const mostlyNames = cells.filter((cell) => cell.length > 3).length > cells.length / 2;
    for (const cell of cells) {
      // Among full names, "NA" and "NO" are far more often an answer than Namibia or Norway.
      if (mostlyNames && /^(na|no)$/i.test(cell)) { if (!result.unknown.includes(cell)) result.unknown.push(cell); } else addEntry(result, cell);
    }
  }
  return result;
}

export function parseCountryText(text: string): ParsedCountryList {
  const lines = text.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  // Copied from a spreadsheet, or a CSV file pasted as text.
  if (lines.some((line) => line.includes("\t"))) return parseCountryRows(lines.map((line) => line.split("\t")));
  const first = lines[0]?.split(",") ?? [];
  if (lines.length > 1 && first.length > 1 && first.some((cell) => COUNTRY_HEADER.test(cell)) && !first.some((cell) => findCountry(clean(cell)))) return parseCountryRows(lines.map((line) => line.split(",")));
  const result: ParsedCountryList = { countries: [], unknown: [] };
  lines.forEach((line, index) => { if (index || lines.length === 1 || findCountry(clean(line)) || !(COUNTRY_HEADER.test(line) && line.length <= 60)) addEntry(result, line); });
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
