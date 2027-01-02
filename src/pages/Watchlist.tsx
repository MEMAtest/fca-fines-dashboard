import { useMemo } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { CountryListEditor } from "../components/CountryListEditor.js";
import { PageWatchCard } from "../components/PageWatchCard.js";
import { getCountryByIso2, countrySlug, type Country } from "../data/countries.js";
import { countriesFromWatchlistPath, WATCHLIST_PATH, watchlistHref, watchlistPath } from "../data/countryList.js";
import { countryRiskV3BandLabel } from "../data/countryRiskV3Presentation.js";
import { isOldClaimsClause } from "../data/countrySanctionsStatement.js";
import { buildCountryHubView } from "../data/countryView.js";
import { isEuHighRiskListed } from "../data/euHighRiskList.js";
import { WATCHLIST_DESCRIPTION, WATCHLIST_HEADING, WATCHLIST_INTRO, WATCHLIST_PRIVACY, WATCHLIST_RULES, WATCHLIST_TITLE } from "../data/watchlistPage.js";
import { useSEO } from "../hooks/useSEO.js";
import "../styles/about.css";
import "../styles/watchlist.css";

const EXAMPLE = ["AE", "GB", "PA", "TR"].map((iso2) => getCountryByIso2(iso2)!);

function TodayRow({ country }: { country: Country }) {
  const view = useMemo(() => buildCountryHubView(country), [country]);
  const { score, band } = view.riskV3;
  // An old claims rule is not sanctions, so its imposer is not named here either.
  const imposers = [...new Set((view.sanctions?.programs ?? []).filter((item) => !isOldClaimsClause(item)).map((item) => item.imposer === "OFAC" ? "US" : item.imposer))];
  return (
    <tr>
      <th scope="row"><Link to={`/countries/${countrySlug(country)}`}>{country.name}</Link></th>
      <td data-label="Score">{score === null ? "Not scored" : <span><b>{score.toFixed(1)}</b> {band && countryRiskV3BandLabel(band)}</span>}</td>
      <td data-label="FATF">{view.fatf ? view.statusHeading : "Not listed"}</td>
      <td data-label="Sanctions">{!view.sanctionsCoverageComplete ? "Check not complete" : imposers.length ? imposers.join(", ") : "None"}</td>
      <td data-label="EU high-risk list">{isEuHighRiskListed(country.iso2) ? "Listed" : "Not listed"}</td>
    </tr>
  );
}

export function Watchlist() {
  // The list lives after the # in the address: it survives a reload, the link in the email opens it, and it is never sent to us.
  const { hash } = useLocation();
  const navigate = useNavigate();
  const fromAddress = useMemo(() => countriesFromWatchlistPath(`${WATCHLIST_PATH}/${hash.slice(1)}`), [hash]);
  const countries = fromAddress ?? [];
  const badAddress = !fromAddress && hash.length > 1;
  const change = (next: Country[]) => navigate(watchlistHref(watchlistPath(next)), { replace: true, preventScrollReset: true });
  useSEO({ title: WATCHLIST_TITLE, description: WATCHLIST_DESCRIPTION, canonicalPath: WATCHLIST_PATH });

  return (
    <div className="about-page watchlist">
      <section className="about-hero">
        <div className="about-hero__grid"><div className="about-hero__content">
          <p className="about-eyebrow">Country watchlist</p>
          <h1>{WATCHLIST_HEADING}</h1>
          <p>{WATCHLIST_INTRO}</p>
        </div></div>
      </section>
      <div className="watchlist__tool">
        <section className="watchlist__card" aria-label="Your countries">
          {badAddress && <p role="alert" className="watchlist__bad">That link has a country code we do not know. Please add your countries again.</p>}
          <CountryListEditor value={countries} onChange={change} />
          {countries.length === 0 && <button type="button" className="watchlist__example" onClick={() => change(EXAMPLE)}>Try an example</button>}
          <p className="watchlist__privacy">{WATCHLIST_PRIVACY}</p>
        </section>
        {countries.length > 0
          ? <PageWatchCard path={watchlistPath(countries)} />
          : <section className="watchlist__card watchlist__empty"><h2>Email me when something changes</h2><p>Add at least one country, then tell us where to send your emails.</p></section>}
      </div>
      {countries.length > 0 && (
        <section className="watchlist__today">
          <h2>Where they stand today</h2>
          <table>
            <thead><tr><th scope="col">Country</th><th scope="col">Score out of 10</th><th scope="col">FATF</th><th scope="col">Sanctions by</th><th scope="col">EU high-risk list</th></tr></thead>
            <tbody>{countries.map((country) => <TodayRow key={country.iso2} country={country} />)}</tbody>
          </table>
        </section>
      )}
      <section className="about-section">
        <h2>How it works</h2>
        <div className="watchlist__rules">{WATCHLIST_RULES.map((rule) => <div key={rule.heading}><h3>{rule.heading}</h3><p>{rule.body}</p></div>)}</div>
        <p>Checking one customer instead? Use the <Link to="/customer-check">customer check</Link>. Want every score move? Read the <Link to="/countries/score-updates">monthly score updates</Link>.</p>
      </section>
    </div>
  );
}
