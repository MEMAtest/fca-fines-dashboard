import { Waiting } from "../components/Waiting.js";
import { lazy, Suspense, useEffect, useMemo, type KeyboardEvent } from "react";
import { Link, useLocation, useSearchParams } from "react-router-dom";
import { ExternalLink, GitCompareArrows } from "lucide-react";
import { DownloadButton } from "./countries/DownloadButton.js";
import { CountryFinder } from "../components/CountryFinder.js";
import { COUNTRY_LICENCE_LINE } from "../data/termsOfUse.js";
import { COUNTRY_SCORE_AND_EXPOSURE } from "../data/countryRiskV3Presentation.js";
import { FATF_SOURCE_URL } from "../data/fatfStatus.js";
import { buildCountryIndex, type CountryIndexEntry } from "../data/countryView.js";
import "../styles/premium.css";
import "../styles/countries.css";
import "../styles/risk.css";
import { countCountries, TABS, type Tab } from "./countries/data.js";
import { MapTab } from "./countries/MapTab.js";
import { OverviewTab } from "./countries/OverviewTab.js";
import { RatingsTab, type Selection } from "./countries/RatingsTab.js";

// Opened by fewer readers, and each brings its own charts or evidence, so they load when asked for.
const CountryMovers = lazy(() => import("../components/CountryMovers.js"));
const MatrixTab = lazy(() => import("./countries/MatrixTab.js").then((module) => ({ default: module.MatrixTab })));
const OwnTab = lazy(() => import("./countries/OwnTab.js").then((module) => ({ default: module.OwnTab })));
const FatfList = lazy(() => import("./countries/FatfList.js").then((module) => ({ default: module.FatfList })));
const OffshoreCentres = lazy(() => import("./countryHub/OffshoreCentres.js").then((module) => ({ default: module.OffshoreCentres })));
const opening = <div className="co-opening"><Waiting>Opening…</Waiting></div>;

/** The default /countries page: one header, five views of the same 214 ratings and the reader's own list. */
function GlobalIndex() {
  const [params, setParams] = useSearchParams();
  const index = useMemo(() => buildCountryIndex(), []);
  const counts = useMemo(() => countCountries(index), [index]);
  const regions = useMemo(() => [...new Set(index.map((entry) => entry.country.region))].sort(), [index]);
  const sanctionsReady = useMemo(() => index.every((entry) => entry.sanctionsCoverageComplete), [index]);

  const tab: Tab = TABS.find((item) => item.id === params.get("tab"))?.id ?? "overview";
  const find = (iso2: string | null) => index.find((entry) => entry.country.iso2 === iso2?.toUpperCase());
  const selected = find(params.get("country")) ?? find("GB") ?? index[0];
  const compare = (params.get("compare") ?? "").split(",").map(find).filter((entry): entry is CountryIndexEntry => Boolean(entry)).slice(0, 2);
  const comparing = params.has("compare");

  const update = (change: (next: URLSearchParams) => void, replace = true) => setParams((current) => {
    const next = new URLSearchParams(current);
    change(next);
    return next;
  }, { replace });
  const openTab = (id: Tab) => update((next) => {
    if (id === "overview") next.delete("tab");
    else next.set("tab", id);
  }, false);
  const select = (iso2: string) => update((next) => next.set("country", iso2));

  const toggleCompare = (iso2: string) => update((next) => {
    const current = compare.map((entry) => entry.country.iso2);
    // A third pick replaces the second, so the first choice stays put.
    const picked = current.includes(iso2) ? current.filter((code) => code !== iso2) : [...current.slice(0, 1), iso2];
    next.set("compare", picked.join(","));
  });
  const selection: Selection = {
    selected, compare, comparing, toggleCompare,
    clearCompare: () => update((next) => next.delete("compare")),
  };

  const startCompare = () => update((next) => {
    if (tab !== "map") next.set("tab", "ratings");
    if (!comparing) next.set("compare", tab === "overview" ? "" : selected.country.iso2);
  }, false);

  const onTabKey = (event: KeyboardEvent<HTMLDivElement>) => {
    const at = TABS.findIndex((item) => item.id === tab);
    const to = event.key === "ArrowRight" ? at + 1 : event.key === "ArrowLeft" ? at - 1
      : event.key === "Home" ? 0 : event.key === "End" ? TABS.length - 1 : null;
    if (to === null) return;
    event.preventDefault();
    const next = TABS[(to + TABS.length) % TABS.length].id;
    openTab(next);
    document.getElementById(`co-tab-${next}`)?.focus();
  };
  // On a phone the tabs scroll sideways, so bring the open one into view.
  useEffect(() => {
    const open = document.getElementById(`co-tab-${tab}`);
    const row = open?.parentElement;
    if (open && row && row.scrollWidth > row.clientWidth) row.scrollLeft = open.offsetLeft - row.offsetLeft - 16;
  }, [tab]);
  const selects = tab === "map" || tab === "ratings";

  return (
    <div className="px-page co-page">
      <header className="co-head">
        <div className="co-head__text">
          <h1>Global Country Risk Ratings</h1>
          <p>
            Compare financial-crime and country risk across {counts.total} jurisdictions, with full information for{" "}
            {counts.complete} and some missing for {counts.partial}
            {counts.unscored ? `; ${counts.unscored} do not have enough for a score` : ""}. {COUNTRY_SCORE_AND_EXPOSURE}
          </p>
        </div>
        <div className="co-head__actions">
          <CountryFinder
            entries={index}
            placeholder="Search a country, code or name…"
            onChoose={selects ? (entry) => select(entry.country.iso2) : undefined}
          />
          <button type="button" className="px-button px-button--primary" onClick={startCompare}>
            <GitCompareArrows size={18} aria-hidden="true" /> Compare
          </button>
          <DownloadButton />
        </div>
      </header>

      <div className="px-tabs" role="tablist" aria-label="Country risk views" onKeyDown={onTabKey}>
        {TABS.map((item) => (
          <button
            key={item.id}
            id={`co-tab-${item.id}`}
            type="button"
            role="tab"
            aria-selected={tab === item.id}
            aria-controls="co-panel"
            tabIndex={tab === item.id ? 0 : -1}
            onClick={() => openTab(item.id)}
          >
            {item.label}
          </button>
        ))}
      </div>

      <div id="co-panel" role="tabpanel" aria-labelledby={`co-tab-${tab}`} className="co-panel">
        {tab === "overview" && <OverviewTab index={index} counts={counts} />}
        {tab === "map" && <MapTab index={index} regions={regions} sanctionsReady={sanctionsReady} onSelect={select} {...selection} />}
        {tab === "matrix" && <Suspense fallback={opening}><MatrixTab index={index} /></Suspense>}
        {tab === "ratings" && <RatingsTab index={index} counts={counts} regions={regions} sanctionsReady={sanctionsReady} {...selection} />}
        {tab === "movers" && <Suspense fallback={opening}><CountryMovers /></Suspense>}
        {tab === "yours" && <Suspense fallback={opening}><OwnTab index={index} /></Suspense>}
      </div>

      <div className="co-foot">
        <nav aria-label="More on country risk">
          <Link to="/customer-check">Check a customer</Link>
          <Link to="/watchlist">Watch your countries</Link>
          <Link to="/countries/score-updates">Monthly score updates</Link>
          <Link to="/countries/methodology">How scores are calculated</Link>
          <Link to="/countries/rules">UK, EU and US rules</Link>
          <Link to="/countries/changes">See what changed</Link>
          <Link to="/countries/fatf-grey-list">FATF grey and black list</Link>
          <Link to="/countries?view=offshore">Compare offshore financial centres</Link>
          <Link to="/board-pack">Board pack</Link>
          <a href="/developers#access">License this data</a>
        </nav>
        <p>
          Sources: <a href={FATF_SOURCE_URL} target="_blank" rel="noopener noreferrer">FATF <ExternalLink size={12} aria-hidden="true" /></a>
          {" "}· World Bank WGI (CC BY 4.0) · UN, UK, EU and US sanctions · Transparency International CPI (context only)
        </p>
        <p>{COUNTRY_LICENCE_LINE} <Link to="/terms">See the terms</Link></p>
      </div>
    </div>
  );
}

export function Countries() {
  const { pathname, search } = useLocation();
  if (pathname === "/countries" && new URLSearchParams(search).get("view") === "offshore") return <Suspense fallback={opening}><OffshoreCentres /></Suspense>;
  return pathname.endsWith("/fatf-grey-list") ? <Suspense fallback={opening}><FatfList /></Suspense> : <GlobalIndex />;
}

export default Countries;
