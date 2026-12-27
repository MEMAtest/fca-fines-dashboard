import { useMemo } from "react";
import { Link } from "react-router-dom";
import { GitCompareArrows } from "lucide-react";
import { CountryFinder } from "../../components/CountryFinder.js";
import { CountryFlag } from "../../components/CountryFlag.js";
import { PageWatchButton } from "../../components/PageWatchCard.js";
import { PrintButton } from "../../components/PrintBrand.js";
import { countrySlug } from "../../data/countries.js";
import { buildCountryIndex } from "../../data/countryView.js";
import { sources } from "./EnforcementSources.js";
import type { HubModel } from "./model.js";

/** Who the report is about, a way to another country, and the page's actions. */
export function HubHeader({ m }: { m: HubModel }) {
  const { country } = m;
  const index = useMemo(() => buildCountryIndex(), []);
  const path = `/countries/${countrySlug(country)}`;
  return (
    <header className="cp-head">
      <CountryFlag iso2={country.iso2} name={country.name} size="xl" />
      <div className="cp-head__text">
        <h1>{country.name}</h1>
        <p>
          Country risk profile · {country.region} · {country.subregion}
          {!country.unMember && country.parent ? " · dependent territory" : ""}
        </p>
      </div>
      <div className="cp-head__actions">
        <CountryFinder key={country.iso2} id="cp-finder" entries={index} label="Go to a country" placeholder="Go to a country…" />
        <Link className="cx-btn" to={`/countries?tab=ratings&country=${country.iso2}&compare=${country.iso2}`}>
          <GitCompareArrows size={16} aria-hidden="true" /> <span className="cp-compare__text">Compare</span>
        </Link>
        <PageWatchButton path={path} />
      </div>
    </header>
  );
}

/** The report's other actions. They sit on the tab row, and below the report on a phone. */
export function HubLinks({ m }: { m: HubModel }) {
  const { country } = m;
  const path = `/countries/${countrySlug(country)}`;
  return (
    <nav className="cp-head__links" aria-label="Use this report">
      <Link to={`${path}/decision-pack`}>Build decision pack</Link>
      <Link to="/developers#access">API evidence exports</Link>
      {sources.has(country.iso2) && <a href="#local-enforcement">View enforcement records</a>}
      <PrintButton className="cp-linkbutton" />
    </nav>
  );
}
