import { useMemo } from "react";
import { Link } from "react-router-dom";
import { Bell, BellRing, GitCompareArrows } from "lucide-react";
import { CountryFinder } from "../../components/CountryFinder.js";
import { CountryFlag } from "../../components/CountryFlag.js";
import { useWatchState } from "../../components/PageWatchCard.js";
import { useOwnRatings } from "../../account/ownRatingsStore.js";
import { inForce, OWN_LEVEL_LABEL } from "../../data/ownRatings.js";
import { PrintButton } from "../../components/PrintBrand.js";
import { countrySlug } from "../../data/countries.js";
import { buildCountryIndex } from "../../data/countryView.js";
import { sources } from "./EnforcementSources.js";
import type { HubModel } from "./model.js";

/** Who the report is about, a way to another country, and the page's actions. */
export function HubHeader({ m, onWatch, onOwn }: { m: HubModel; onWatch: () => void; onOwn: () => void }) {
  const { country } = m;
  const index = useMemo(() => buildCountryIndex(), []);
  const own = useOwnRatings();
  const mine = inForce(own.decisions).get(country.iso2);
  const watch = useWatchState(`/countries/${countrySlug(country)}`);
  return (
    <header className="cp-head">
      <CountryFlag iso2={country.iso2} name={country.name} size="xl" />
      <div className="cp-head__text">
        <h1>{country.name}</h1>
        <p>
          Country risk profile · {country.region} · {country.subregion}
          {!country.unMember && country.parent ? " · dependent territory" : ""}
        </p>
        <button type="button" className="cv-link cp-own" onClick={onOwn}>{mine ? <>Your rating: <b>{OWN_LEVEL_LABEL[mine.level!]}</b></> : "Set your own rating"}</button>
      </div>
      <div className="cp-head__actions">
        <CountryFinder key={country.iso2} id="cp-finder" entries={index} label="Go to a country" placeholder="Go to a country…" />
        <Link className="cx-btn" to={`/countries?tab=ratings&country=${country.iso2}&compare=${country.iso2}`}>
          <GitCompareArrows size={16} aria-hidden="true" /> <span className="cp-compare__text">Compare</span>
        </Link>
        <button type="button" className={`cx-btn cv-watchbtn${watch === "on" ? " cx-btn--on" : ""}`} onClick={onWatch}>
          {watch === "on" ? <BellRing size={16} aria-hidden="true" /> : <Bell size={16} aria-hidden="true" />} {watch === "on" ? "Watching" : watch === "requested" ? "Confirm by email" : "Watch"}
        </button>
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
      {sources.has(country.iso2) && <Link to={`${path}?tab=evidence&view=enforcement`}>View enforcement records</Link>}
      <PrintButton className="cp-linkbutton" />
    </nav>
  );
}
