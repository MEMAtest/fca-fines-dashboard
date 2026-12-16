import { useState, useMemo } from "react";
import { Link } from "react-router-dom";
import { RegulatorMark } from "../components/RegulatorMark.js";
import {
  LIVE_REGULATOR_NAV_ITEMS,
  PIPELINE_REGULATOR_NAV_ITEMS,
  REGULATOR_NAV_ITEMS,
  type RegulatorCoverage,
} from "../data/regulatorCoverage.js";
import { useSEO } from "../hooks/useSEO.js";
import { isFcaFinesYearSlug } from "../data/topicClusters.js";
import { WorkspaceReturnLink } from "../components/WorkspaceReturnLink.js";
import { HONEST_REGIONAL_COVERAGE, UPCOMING_COVERAGE } from "../data/regionalCoverage.js";
import "../styles/regulators-grid.css";
import "../styles/workspace-return.css";

type RegionFilter =
  | "all"
  | "europe"
  | "americas"
  | "apac"
  | "mena_africa"
  | "offshore";

type SortMode = "actions_desc" | "actions_asc" | "name_asc";

const REGION_TABS: Array<{ key: RegionFilter; label: string }> = [
  { key: "all", label: "All" },
  { key: "europe", label: "Europe" },
  { key: "americas", label: "Americas" },
  { key: "apac", label: "APAC" },
  { key: "mena_africa", label: "MENA & Africa" },
  { key: "offshore", label: "Offshore" },
];

function matchesRegion(
  coverage: RegulatorCoverage,
  filter: RegionFilter,
): boolean {
  if (filter === "all") return true;
  switch (filter) {
    case "europe":
      return coverage.region === "UK" || coverage.region === "Europe";
    case "americas":
      return (
        coverage.region === "North America" ||
        coverage.region === "Latin America"
      );
    case "apac":
      return coverage.region === "APAC";
    case "mena_africa":
      return coverage.region === "MENA" || coverage.region === "Africa";
    case "offshore":
      return coverage.region === "Offshore";
    default:
      return true;
  }
}

function sortRegulators(
  items: RegulatorCoverage[],
  mode: SortMode,
): RegulatorCoverage[] {
  const sorted = [...items];
  switch (mode) {
    case "actions_desc":
      return sorted.sort((a, b) => b.count - a.count);
    case "actions_asc":
      return sorted.sort((a, b) => a.count - b.count);
    case "name_asc":
      return sorted.sort((a, b) => a.code.localeCompare(b.code));
    default:
      return sorted;
  }
}

const countries = [...new Map(LIVE_REGULATOR_NAV_ITEMS.map(r => [r.countryCode, r.country])).entries()]
  .sort((a, b) => a[1].localeCompare(b[1]));

function AnnualReportFinder() {
  const now = new Date().getUTCFullYear();
  const [country, setCountry] = useState("");
  const [code, setCode] = useState("");
  const [preferredYear, setYear] = useState(now);
  const options = LIVE_REGULATOR_NAV_ITEMS.filter(r => !country || r.countryCode === country)
    .sort((a, b) => a.code.localeCompare(b.code));
  const selected = options.find(r => r.code === code);
  const dashboard = selected?.dashboardEnabled ? selected.overviewPath : null;
  const supported = new Set<number>();
  for (const item of selected ? [selected] : options) {
    const [first, last = first] = item.years.split("-").map(Number);
    // The combined fines workspace only provides annual filters back to 2013.
    for (let y = Math.min(now, last); y >= (dashboard ? first : Math.max(2013, first)); y--) {
      supported.add(y);
    }
  }
  const years = [...supported].sort((a, b) => b - a);
  const year = supported.has(preferredYear) ? preferredYear : years[0];
  const params = new URLSearchParams();
  if (year) params.set("year", String(year));
  if (!dashboard && country) params.set("country", country);
  if (!dashboard && code) params.set("regulator", code);
  const base = dashboard || "/fines";
  const slug = `fca-fines-${year}`;
  const fcaReport = code === "FCA" && isFcaFinesYearSlug(slug);
  return (
    <section className="annual-finder" aria-label="Find fines by country and year">
      <h2>Find fines and enforcement actions</h2>
      <label>Country or territory<select value={country} onChange={e => { setCountry(e.target.value); setCode(""); }}>
        <option value="">All countries</option>
        {countries.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
      </select></label>
      <label>Regulator<select value={code} onChange={e => setCode(e.target.value)}>
        <option value="">All regulators</option>
        {options.map(r => <option value={r.code} key={r.code}>{r.code} — {r.fullName}</option>)}
      </select></label>
      <label>Year<select value={year || ""} onChange={e => setYear(Number(e.target.value))}>
        {!years.length && <option value="">All years</option>}
        {years.map(y => <option key={y} value={y}>{y}</option>)}
      </select></label>
      <Link className="annual-finder__primary" to={fcaReport ? `/topics/${slug}` : `${base}?${params}`}>
        {fcaReport ? "View FCA fines and charts" : "View annual summary"}
      </Link>
      <Link to={`${base}/actions?${params}`}>All enforcement actions</Link>
    </section>
  );
}

export function Regulators() {
  useSEO({
    title: "Financial Regulators and Enforcement Data by Region",
    description: "Find a financial regulator, browse enforcement records by region and see where coverage is expanding.",
    canonicalPath: "/regulators",
    ogType: "website",
  });

  const [regionFilter, setRegionFilter] = useState<RegionFilter>("all");
  const [sortMode, setSortMode] = useState<SortMode>("actions_desc");
  const [showAll, setShowAll] = useState(false);

  const allItems = REGULATOR_NAV_ITEMS;

  const filteredItems = useMemo(() => {
    const base = showAll ? allItems : LIVE_REGULATOR_NAV_ITEMS;
    const regionFiltered = base.filter((r) => matchesRegion(r, regionFilter));
    return sortRegulators(regionFiltered, sortMode);
  }, [allItems, showAll, regionFilter, sortMode]);

  const liveCount = LIVE_REGULATOR_NAV_ITEMS.length;
  const pipelineCount = PIPELINE_REGULATOR_NAV_ITEMS.length;

  return (
    <div className="reg-grid-page">
      <WorkspaceReturnLink />
      <div className="reg-grid-page__header">
        <h1 className="reg-grid-page__title">
          Financial regulators
        </h1>
        <p className="reg-grid-page__subtitle">
          Explore published enforcement records from {liveCount} regulators.
          {" "}{pipelineCount} more are listed as upcoming.
        </p>
      </div>

      <Link to={`/topics/fca-fines-${new Date().getUTCFullYear()}`} className="reg-grid__uk-workspace">
        <span><strong>FCA fines this year</strong><small>See how many fines were issued, the total and the monthly breakdown.</small></span>
        <span className="reg-grid__uk-workspace-cta">View FCA fines →</span>
      </Link>

      <AnnualReportFinder />
      <section className="reg-grid__regional-coverage" aria-label="Coverage by region">
        <h2>Coverage by region</h2>
        <Link to="/compare-jurisdictions">Compare jurisdictions →</Link>
        <Link to="/countries">Browse by country →</Link>
        <div className="reg-grid__regional-grid">
          {HONEST_REGIONAL_COVERAGE.map((summary) => (
            <article key={summary.region} className="reg-grid__regional-card">
              <h3>{summary.region}</h3>
              <div className="reg-grid__regional-counts">
                <span><strong>{summary.live}</strong> live</span>
                <span><strong>{summary.pipeline}</strong> upcoming</span>
              </div>
              <p>{summary.region === "Europe" ? "Upcoming: CONSOB and Banco de Portugal." : "Explore records from Mexico, Brazil, Argentina and Chile. Colombia and Peru are not yet covered."}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="reg-grid__regional-coverage" aria-label="Upcoming coverage">
        <h2>Upcoming coverage</h2>
        <ul className="reg-grid__uncovered-list">
          {UPCOMING_COVERAGE.map((source) => (
            <li key={source.regulator}>
              <strong>{source.regulator}</strong> · {source.country}
            </li>
          ))}
        </ul>
      </section>

      <Link to="/uk-enforcement" className="reg-grid__uk-workspace">
        <span>
          <strong>UK enforcement workspace</strong>
          <small>
            FCA, PRA, PSR, OFSI, ICO, CMA, FRC and TPR in one focused UK view.
          </small>
        </span>
        <span className="reg-grid__uk-workspace-cta">Open UK view →</span>
      </Link>

      {/* Controls */}
      <div className="reg-grid__controls">
        <div className="reg-grid__filters">
          {REGION_TABS.map((tab) => (
            <button
              key={tab.key}
              className={`reg-grid__filter-tab${regionFilter === tab.key ? " reg-grid__filter-tab--active" : ""}`}
              onClick={() => setRegionFilter(tab.key)}
              aria-pressed={regionFilter === tab.key}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <select
          className="reg-grid__sort"
          value={sortMode}
          onChange={(e) => setSortMode(e.target.value as SortMode)}
        >
          <option value="actions_desc">Actions: High → Low</option>
          <option value="actions_asc">Actions: Low → High</option>
          <option value="name_asc">Name: A → Z</option>
        </select>

        <button
          className={`reg-grid__toggle${showAll ? " reg-grid__toggle--active" : ""}`}
          onClick={() => setShowAll(!showAll)}
          aria-pressed={showAll}
        >
          {showAll ? "Live and upcoming" : "Live only"}
        </button>
      </div>

      {/* Summary stats */}
      <div className="reg-grid__stats">
        <span>
          Showing <strong>{filteredItems.length}</strong> regulators
        </span>
        <span>
          <strong>{liveCount}</strong> live
        </span>
        <span>
          Current action totals load in each live hub
        </span>
      </div>

      {/* Grid */}
      <div className="reg-grid">
        {filteredItems.map((reg) => {
          const isLive = reg.stage === "live";

          const cardContent = (
            <>
              <div className="reg-grid__card-top">
                <RegulatorMark
                  regulator={reg.code}
                  size="small"
                  country={reg.country}
                  decorative
                />
                <span className="reg-grid__card-code">{reg.code}</span>
                <span
                  className={`reg-grid__card-badge ${isLive ? "reg-grid__card-badge--live" : "reg-grid__card-badge--pipeline"}`}
                >
                  {isLive ? "Live" : "Upcoming"}
                </span>
              </div>

              <span className="reg-grid__card-count">
                {isLive ? "View enforcement records" : "Official regulator website"}
              </span>

              <span className="reg-grid__card-country">{reg.country}</span>
            </>
          );

          if (isLive) {
            return (
              <Link
                key={reg.code}
                to={reg.overviewPath}
                className="reg-grid__card"
              >
                {cardContent}
              </Link>
            );
          }

          const pipelineHref = reg.officialSources[0]?.url;
          return pipelineHref ? (
            <a
              key={reg.code}
              href={pipelineHref}
              target="_blank"
              rel="noopener noreferrer"
              className="reg-grid__card reg-grid__card--pipeline"
            >
              {cardContent}
            </a>
          ) : (
            <div
              key={reg.code}
              className="reg-grid__card reg-grid__card--pipeline"
            >
              {cardContent}
            </div>
          );
        })}
      </div>

      {/* Footer */}
      <div className="reg-grid__footer">
        <p>
          We’re adding more regulators. If you can’t find a decision here,
          check the regulator’s own website.
        </p>
        <Link to="/search" className="reg-grid__footer-cta">
          Search enforcement cases
        </Link>
      </div>
    </div>
  );
}
