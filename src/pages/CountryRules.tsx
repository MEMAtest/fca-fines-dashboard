import { useMemo, useRef, useState } from "react";
import { Link, NavLink, useParams } from "react-router-dom";
import { getCountryByIso2 } from "../data/countries.js";
import { dutyCountries, PLACE_NAMES, PLACE_RULES, PLACES, RULES_CHECKED_AT, type Place } from "../data/operatingRules.js";
import {
  CRIME_AND_CONTROLS, CRIME_AND_CONTROLS_HEADING, dutyNames, placeFromSlug, placeHeading, placeIntro, placePath, placeTitle,
  RULES_DESCRIPTION, RULES_HEADING, RULES_INTRO, RULES_LIMITS, RULES_PATH, RULES_TITLE, rulesRows,
} from "../data/rulesPage.js";
import { formatDate } from "../data/countryView.js";
import { coveredLabel, coveredPath, matchCoveredPlaces, NO_POPULATION_ANSWER } from "../data/coveredPlaces.js";
import { useSEO } from "../hooks/useSEO.js";
import { NotFound } from "./NotFound.js";
import "../styles/about.css";
import "../styles/country-rules.css";

const fold = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();
/** By name, by the other names people use, or by the exact code: "UK" and "Burma" both work. */
const finds = ({ iso2, name }: { iso2: string; name: string }, query: string) => {
  const country = getCountryByIso2(iso2)!;
  const names = [name, ...(country.aliases ?? [])].map(fold);
  // Two letters are a code, or half the world matches.
  return [iso2, country.iso3].some((code) => fold(code) === query) || names.some((item) => query.length < 3 ? item === query : item.includes(query));
};

type Show = "duty" | "sanctions" | "crime" | "all";
const FIRST = 25;

function Compare() {
  return (
    <div className="country-rules__compare">
      {PLACES.map((place) => (
        <section key={place} aria-labelledby={`rules-${place}`}>
          <h2 id={`rules-${place}`}>{PLACE_NAMES[place]}</h2>
          <h3>When the rule applies</h3><p>{PLACE_RULES[place].trigger}</p>
          <h3>What you must do</h3><p>{PLACE_RULES[place].duty}</p>
          <h3>{dutyCountries(place).length} countries today</h3>
          <p>{dutyNames(place).map((country) => country.name).join(", ")}.</p>
          <p><Link to={placePath(place)}>See every country under {place} rules</Link></p>
        </section>
      ))}
    </div>
  );
}

function PlaceView({ place }: { place: Place }) {
  const rows = useMemo(() => rulesRows(place), [place]);
  const rule = PLACE_RULES[place];
  const [show, setShow] = useState<Show>("duty");
  const [find, setFind] = useState("");
  const [all, setAll] = useState(false);
  const groups: Record<Show, { label: string; keep: (row: (typeof rows)[number]) => boolean }> = {
    duty: { label: "Law requires something", keep: (row) => row.status !== "none" },
    sanctions: { label: `${place} sanctions`, keep: (row) => row.sanctioned },
    crime: { label: "High crime exposure", keep: (row) => row.crime === "high" },
    all: { label: "All countries", keep: () => true },
  };
  const body = useRef<HTMLTableSectionElement>(null);
  const query = fold(find);
  // Looking for a country by name searches every country, whichever group is open.
  const found = rows.filter((row) => query ? finds(row, query) : groups[show].keep(row));
  const visible = all || query || found.length < FIRST + 10 ? found : found.slice(0, FIRST);
  return (
    <div className="country-rules__body">
      <div className="country-rules__law">
        <div><h2>When the rule applies</h2><p>{rule.trigger}</p></div>
        <div><h2>What you must do</h2><p>{rule.duty}</p></div>
        <div><h2>What it doesn’t cover</h2><p>{rule.limit}</p></div>
      </div>
      <section aria-labelledby="rules-table">
        <h2 id="rules-table">Countries</h2>
        <div className="country-rules__filters">
          <div role="group" aria-label="Which countries to show">
            {(Object.keys(groups) as Show[]).map((id) => (
              <button key={id} type="button" aria-pressed={!query && show === id} onClick={() => { setShow(id); setFind(""); setAll(false); }}>{groups[id].label} <b>{rows.filter(groups[id].keep).length}</b></button>
            ))}
          </div>
          <input type="search" aria-label="Find a country" placeholder="Find a country" value={find} onChange={(event) => setFind(event.target.value)} />
        </div>
        <table>
          <thead><tr><th scope="col">Country</th><th scope="col">{place} law</th><th scope="col">{place} sanctions</th><th scope="col">Crime exposure</th><th scope="col">Controls</th><th scope="col">Risk score</th></tr></thead>
          <tbody ref={body}>
            {visible.map((row) => (
              <tr key={row.iso2}>
                <th scope="row"><Link to={row.href}>{row.name}</Link></th>
                <td data-label={`${place} law`} className={row.status === "none" ? undefined : "is-duty"}>{row.duty}</td>
                <td data-label={`${place} sanctions`}>{row.sanctions}</td>
                <td data-label="Crime exposure" className={row.crime === "high" ? "is-high" : undefined}>{row.crimeLabel}</td>
                <td data-label="Controls" className={row.controls === "very-weak" ? "is-high" : undefined}>{row.controlsLabel}</td>
                <td data-label="Risk score">{row.score === null ? "Not scored" : row.score.toFixed(1)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p role="status" className="country-rules__count">{found.length ? `Showing ${visible.length} of ${found.length}.` : "No country matches."}</p>
        {query.length > 2 && matchCoveredPlaces(find).slice(0, 3).map(({ place: other }) => (
          <p key={other.slug} className="country-rules__count">
            {other.kind === "no-population" ? `${other.name}: ${NO_POPULATION_ANSWER}` : <><Link to={coveredPath(other)}>{other.name}</Link>: {coveredLabel(other).replace(/^[A-Z]/, (first) => first.toLowerCase())}.</>}
          </p>
        ))}
        {visible.length < found.length && <button type="button" className="country-rules__more" onClick={() => {
          setAll(true);
          // The button goes away, so the keyboard moves to the first country it added.
          window.setTimeout(() => body.current?.querySelectorAll("a")[FIRST]?.focus());
        }}>Show all {found.length}</button>}
      </section>
    </div>
  );
}

export function CountryRules() {
  const { place: slug } = useParams();
  const place = placeFromSlug(slug);
  useSEO({
    title: place ? placeTitle[place] : RULES_TITLE,
    description: place ? placeIntro(place) : RULES_DESCRIPTION,
    canonicalPath: place ? placePath(place) : RULES_PATH,
  });
  if (slug && !place) return <NotFound />;
  const sources = (place ? [place] : PLACES).flatMap((id) => PLACE_RULES[id].sources);
  return (
    <div className="about-page country-rules">
      <section className="about-hero">
        <div className="about-hero__grid"><div className="about-hero__content">
          <p className="about-eyebrow">Rules you follow</p>
          <h1>{place ? placeHeading[place] : RULES_HEADING}</h1>
          <p>{place ? placeIntro(place) : RULES_INTRO}</p>
        </div></div>
      </section>
      <nav className="country-rules__places" aria-label="Choose your rules">
        <NavLink to={RULES_PATH} end>Compare all three</NavLink>
        {PLACES.map((id) => <NavLink key={id} to={placePath(id)}>{PLACE_NAMES[id]}</NavLink>)}
      </nav>
      {place ? <PlaceView key={place} place={place} /> : <Compare />}
      <section className="country-rules__panel" aria-labelledby="rules-crime">
        <h2 id="rules-crime">{CRIME_AND_CONTROLS_HEADING}</h2>
        {CRIME_AND_CONTROLS.map((line) => <p key={line}>{line}</p>)}
      </section>
      <section className="country-rules__foot">
        <h2>Use it on a customer</h2>
        <p>The <Link to="/customer-check">customer check</Link> takes the countries linked to one customer and applies the rules you choose.</p>
        <h2>Official sources</h2>
        <ul>{sources.map((source) => <li key={source.url}><a href={source.url} target="_blank" rel="noopener noreferrer">{source.name}</a></li>)}</ul>
        <p>As at {formatDate(RULES_CHECKED_AT)}. {RULES_LIMITS}</p>
      </section>
    </div>
  );
}
