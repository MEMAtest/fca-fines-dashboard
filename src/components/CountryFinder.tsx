import { useMemo, useState } from "react";
import { Search, X } from "lucide-react";
import { useNavigate } from "react-router-dom";
import type { CountryIndexEntry } from "../data/countryView.js";
import { countryRiskV3BandLabel } from "../data/countryRiskV3Presentation.js";
import { countrySlug } from "../data/countries.js";
import { coveredLabel, coveredPath, matchCoveredPlaces, NO_POPULATION_ANSWER, type CoveredPlace } from "../data/coveredPlaces.js";
import { CountryFlag } from "./CountryFlag.js";
import "../styles/risk.css";
import "../styles/country-finder.css";

function normalise(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLocaleLowerCase("en-GB")
    .replace(/[.,'’]/g, "")
    .replace(/\s+/g, " ");
}

export function findCountryMatches(
  entries: CountryIndexEntry[],
  rawQuery: string,
  limit = 8,
): CountryIndexEntry[] {
  const query = normalise(rawQuery);
  if (!query) return [];

  return entries
    .map((entry) => {
      const country = entry.country;
      const name = normalise(country.name);
      const iso2 = normalise(country.iso2);
      const iso3 = normalise(country.iso3);
      const aliases = (country.aliases ?? []).map(normalise);
      const exact = [name, iso2, iso3, ...aliases].includes(query);
      const starts = name.startsWith(query) || aliases.some((alias) => alias.startsWith(query));
      const includes = name.includes(query) || aliases.some((alias) => alias.includes(query));
      if (!exact && !starts && !includes) return null;
      return { entry, rank: exact ? 0 : starts ? 1 : 2 };
    })
    .filter((match): match is { entry: CountryIndexEntry; rank: number } => match !== null)
    .sort((a, b) => a.rank - b.rank || a.entry.country.name.localeCompare(b.entry.country.name))
    .slice(0, limit)
    .map(({ entry }) => entry);
}

type Match = { entry: CountryIndexEntry; place?: undefined } | { place: CoveredPlace; entry?: undefined };

const matchKey = (match: Match) => match.entry?.country.iso2 ?? match.place!.slug;

/** Rated countries and places with no rating of their own, the closest names first. */
function findMatches(entries: CountryIndexEntry[], query: string, limit = 8): Match[] {
  const places = matchCoveredPlaces(query);
  const rated = findCountryMatches(entries, query, limit);
  // A place named exactly comes before countries that only contain the words.
  const exact = places.filter((item) => item.rank === 0).map((item) => ({ place: item.place }));
  const rest = places.filter((item) => item.rank > 0).map((item) => ({ place: item.place }));
  const countries = rated.map((entry) => ({ entry }));
  const ratedExact = findCountryMatches(entries, query, 1).filter((entry) => {
    const country = entry.country;
    return [country.name, country.iso2, country.iso3, ...(country.aliases ?? [])].map(normalise).includes(normalise(query));
  });
  const ordered: Match[] = ratedExact.length ? [...countries, ...exact, ...rest] : [...exact, ...countries, ...rest];
  return ordered.slice(0, limit);
}

export function CountryFinder({
  entries,
  onChoose,
  label = "Find a country risk report",
  placeholder = "Search a country, code or common name…",
  id = "country-finder",
}: {
  entries: CountryIndexEntry[];
  /** Pick a country without leaving the page. Without it, the report opens. */
  onChoose?: (entry: CountryIndexEntry) => void;
  label?: string;
  placeholder?: string;
  id?: string;
}) {
  const navigate = useNavigate();
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const matches = useMemo(() => findMatches(entries, query), [entries, query]);
  const listboxId = `${id}-results`;

  const choose = ({ entry, place }: Match) => {
    // Nobody lives there, so the line in the list is the whole answer.
    if (place?.kind === "no-population") return;
    setOpen(false);
    // A place with no rating is never handed to onChoose, which expects one.
    if (place) {
      setQuery(place.name);
      navigate(coveredPath(place));
      return;
    }
    if (onChoose) {
      setQuery("");
      onChoose(entry);
      return;
    }
    setQuery(entry.country.name);
    navigate(`/countries/${countrySlug(entry.country)}`);
  };

  const activeMatch = matches[Math.min(activeIndex, Math.max(matches.length - 1, 0))];

  return (
    <div
      className="cx-country-finder"
      role="search"
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setOpen(false);
      }}
    >
      <label htmlFor={`${id}-input`} className="cx-country-finder__label">
        {label}
      </label>
      <div className={`cx-country-finder__control${open && query.trim() ? " cx-country-finder__control--open" : ""}`}>
        <Search size={18} aria-hidden="true" />
        <input
          id={`${id}-input`}
          type="text"
          inputMode="search"
          value={query}
          placeholder={placeholder}
          autoComplete="off"
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={open && Boolean(query.trim())}
          aria-controls={listboxId}
          aria-activedescendant={open && activeMatch ? `${id}-${matchKey(activeMatch)}` : undefined}
          onFocus={() => query.trim() && setOpen(true)}
          onChange={(event) => {
            setQuery(event.target.value);
            setActiveIndex(0);
            setOpen(true);
          }}
          onKeyDown={(event) => {
            if (event.key === "ArrowDown") {
              event.preventDefault();
              setOpen(true);
              setActiveIndex((index) => Math.min(index + 1, Math.max(matches.length - 1, 0)));
            } else if (event.key === "ArrowUp") {
              event.preventDefault();
              setActiveIndex((index) => Math.max(index - 1, 0));
            } else if (event.key === "Enter" && open && activeMatch) {
              event.preventDefault();
              choose(activeMatch);
            } else if (event.key === "Escape") {
              setOpen(false);
            }
          }}
        />
        {query ? (
          <button
            type="button"
            className="cx-country-finder__clear"
            aria-label="Clear country search"
            onClick={() => {
              setQuery("");
              setOpen(false);
            }}
          >
            <X size={16} aria-hidden="true" />
          </button>
        ) : null}
      </div>

      {open && query.trim() ? (
        <ul id={listboxId} className="cx-country-finder__results" role="listbox">
          {matches.length ? matches.map((match, index) => {
            const { entry, place } = match;
            return (
              <li
                id={`${id}-${matchKey(match)}`}
                key={matchKey(match)}
                role="option"
                aria-selected={index === activeIndex}
                aria-disabled={place?.kind === "no-population" || undefined}
                className={index === activeIndex ? "cx-country-finder__option--active" : undefined}
              >
                <button
                  type="button"
                  onMouseEnter={() => setActiveIndex(index)}
                  onClick={() => choose(match)}
                >
                  {entry ? <CountryFlag iso2={entry.country.iso2} /> : place.kind !== "outside-control" && place.iso2 ? <CountryFlag iso2={place.iso2} /> : <span />}
                  <span className="cx-country-finder__identity">
                    <strong>{entry ? entry.country.name : place.name}</strong>
                    <small>{entry ? `${entry.country.iso3} · ${entry.country.region}` : place.kind === "no-population" ? NO_POPULATION_ANSWER : coveredLabel(place)}</small>
                  </span>
                  {!entry ? <span /> : entry.score !== null && entry.band ? (
                    <span className={`risk-pill risk-pill--sm risk-pill--${entry.band}`}>
                      {entry.score.toFixed(1)} · {countryRiskV3BandLabel(entry.band)}
                    </span>
                  ) : (
                    <span className="cx-country-finder__unrated">No score</span>
                  )}
                </button>
              </li>
            );
          }) : (
            <li className="cx-country-finder__empty">No country matches “{query.trim()}”.</li>
          )}
        </ul>
      ) : null}
    </div>
  );
}
