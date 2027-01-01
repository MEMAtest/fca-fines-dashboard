import { useEffect, useId, useMemo, useRef, useState } from "react";
import { Upload, X } from "lucide-react";
import { COUNTRIES, getCountryByIso2, type Country } from "../data/countries.js";
import { parseCountryRows, parseCountryText, type ParsedCountryList } from "../data/countryList.js";
import { coveredLabel, findCoveredPlace } from "../data/coveredPlaces.js";
import { CountryFlag } from "./CountryFlag.js";
import "../styles/country-list.css";

const MAX_BYTES = 5_000_000;
const byName = [...COUNTRIES].sort((a, b) => a.name.localeCompare(b.name));

/** Excel's plain CSV is not UTF-8, which would garble names like Côte d'Ivoire. */
function decode(bytes: ArrayBuffer): string {
  const [a, b] = new Uint8Array(bytes.slice(0, 2));
  if (a === 0xff && b === 0xfe) return new TextDecoder("utf-16le").decode(bytes);
  if (a === 0xfe && b === 0xff) return new TextDecoder("utf-16be").decode(bytes);
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder("windows-1252").decode(bytes);
  }
}

/** Reads a spreadsheet or text file in the browser. Every sheet a person can see is looked at. Hidden ones hold dropdown choices. */
async function readFile(file: File): Promise<ParsedCountryList> {
  if (/\.(txt)$/i.test(file.name)) return parseCountryText(decode(await file.arrayBuffer()));
  const { read, utils } = await import("xlsx");
  const book = /\.csv$/i.test(file.name)
    ? read(decode(await file.arrayBuffer()), { type: "string", raw: true })
    : read(await file.arrayBuffer(), { type: "array" });
  const all: ParsedCountryList = { countries: [], unknown: [] };
  const leftOver: string[] = [];
  for (const [index, name] of book.SheetNames.entries()) {
    if (book.Workbook?.Sheets?.[index]?.Hidden) continue;
    const found = parseCountryRows(utils.sheet_to_json<string[]>(book.Sheets[name], { header: 1, raw: false, defval: "" }));
    for (const country of found.countries) if (!all.countries.includes(country)) all.countries.push(country);
    (found.countries.length ? all.unknown : leftOver).push(...found.unknown);
  }
  // With no country anywhere, what we could not read is the only clue to what went wrong.
  all.unknown = [...new Set(all.countries.length ? all.unknown : leftOver)];
  return all;
}

/** Paste, upload or pick countries. The list itself belongs to the page that shows it. */
export function CountryListEditor({ value, onChange }: { value: Country[]; onChange: (next: Country[]) => void }) {
  const id = useId();
  const [text, setText] = useState("");
  const [unknown, setUnknown] = useState<string[]>([]);
  const [message, setMessage] = useState("");
  const [choice, setChoice] = useState("");
  const [reading, setReading] = useState(false);
  const chips = useRef<HTMLUListElement>(null);
  const removedAt = useRef<number | null>(null);
  const picked = useMemo(() => new Set(value.map((country) => country.iso2)), [value]);

  function take(found: ParsedCountryList, source: string) {
    const added = found.countries.filter((country) => !picked.has(country.iso2));
    if (added.length) onChange([...value, ...added]);
    setUnknown(found.unknown);
    setMessage(!found.countries.length ? `We found no countries in ${source}.${source === "that file" ? " Please check it has a column headed Country." : ""}`
      : added.length ? `Added ${added.length} ${added.length === 1 ? "country" : "countries"}.`
      : "Those countries are already on your list.");
    return found.countries.length > 0;
  }

  async function upload(file: File | undefined) {
    if (!file) return;
    setUnknown([]);
    if (file.size > MAX_BYTES) return setMessage("That file is over 5 MB. Please upload only the sheet with your countries.");
    setReading(true);
    setMessage("");
    try {
      take(await readFile(file), "that file");
    } catch {
      setMessage("We could not read that file. Please use Excel, CSV or plain text, or paste the countries.");
    } finally {
      setReading(false);
    }
  }

  // The pressed button leaves with its country, so the keyboard moves to the one now in its place.
  function remove(index: number) {
    onChange(value.filter((_, at) => at !== index));
    setMessage(`${value[index].name} removed.`);
    removedAt.current = index;
  }
  useEffect(() => {
    const index = removedAt.current;
    if (index === null) return;
    removedAt.current = null;
    const left = chips.current?.querySelectorAll<HTMLButtonElement>("button");
    if (left?.length) left[Math.min(index, left.length - 1)].focus();
    else document.getElementById(`${id}-text`)?.focus();
  }, [value, id]);

  return (
    <div className="country-list">
      <label htmlFor={`${id}-text`}>Paste your countries</label>
      <textarea id={`${id}-text`} rows={4} value={text} placeholder={"Panama\nUnited Arab Emirates\nGB, FR, DE"} onChange={(event) => setText(event.target.value)} />
      <p className="country-list__hint">Names or codes, one per line or separated by commas.</p>
      <div className="country-list__actions">
        <button type="button" className="country-list__primary" disabled={!text.trim()} onClick={() => { if (take(parseCountryText(text), "what you pasted")) setText(""); }}>Add these countries</button>
        <label className="country-list__upload">
          <Upload size={16} aria-hidden="true" /> {reading ? "Reading…" : "Upload a file"}
          <input type="file" accept=".xlsx,.xls,.csv,.txt" disabled={reading} onChange={(event) => { void upload(event.target.files?.[0]); event.target.value = ""; }} />
        </label>
        <span className="country-list__one">
        <select aria-label="Choose one country" value={choice} onChange={(event) => setChoice(event.target.value)}>
          <option value="">Choose one country</option>
          {byName.filter((country) => !picked.has(country.iso2)).map((country) => <option key={country.iso2} value={country.iso2}>{country.name}</option>)}
        </select>
        <button type="button" disabled={!choice} onClick={() => { const country = getCountryByIso2(choice); setChoice(""); if (country) take({ countries: [country], unknown: [] }, ""); }}>Add</button>
        </span>
      </div>
      <p className="country-list__message" role="status">{message}</p>
      {unknown.length > 0 && (
        <p className="country-list__unknown"><b>Not recognised:</b> {unknown.slice(0, 12).join(", ")}{unknown.length > 12 ? ` and ${unknown.length - 12} more` : ""}. Check the spelling or pick the country from the list.{unknown.some(findCoveredPlace) && ` Not rated separately: ${unknown.flatMap((name) => findCoveredPlace(name) ?? []).map((place) => `${place.name} (${coveredLabel(place).replace(/^[A-Z]/, (first) => first.toLowerCase())})`).join(", ")}.`}</p>
      )}
      {value.length > 0 && (
        <ul className="country-list__chips" ref={chips} aria-label="Your countries">
          {value.map((country, index) => (
            <li key={country.iso2}><CountryFlag iso2={country.iso2} size="sm" /> {country.name}
              <button type="button" data-track="Remove a country" aria-label={`Remove ${country.name}`} onClick={() => remove(index)}><X size={15} aria-hidden="true" /></button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
