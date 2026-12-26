import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { fetchUnifiedStats } from "../api.js";
import { RegulatorMark } from "../components/RegulatorMark.js";
import {
  LIVE_REGULATOR_NAV_ITEMS,
  REGULATOR_NAV_ITEMS,
  type RegulatorCoverage,
} from "../data/regulatorCoverage.js";
import { useSEO } from "../hooks/useSEO.js";
import { isFcaFinesYearSlug } from "../data/topicClusters.js";
import { WorkspaceReturnLink } from "../components/WorkspaceReturnLink.js";
import { COVERAGE_EXTENSIONS, REGIONAL_COVERAGE, UPCOMING_COVERAGE } from "../data/regionalCoverage.js";
import "../styles/regulators-grid.css";
import "../styles/workspace-return.css";

type RegionFilter = "all" | "europe" | "americas" | "apac" | "mena_africa" | "offshore";
type SortMode = "actions_desc" | "actions_asc" | "name_asc";

const REGION_TABS: Array<{ key: RegionFilter; label: string; regions: RegulatorCoverage["region"][] }> = [
  { key: "all", label: "All", regions: [] },
  { key: "europe", label: "Europe", regions: ["UK", "Europe"] },
  { key: "americas", label: "Americas", regions: ["North America", "Latin America"] },
  { key: "apac", label: "Asia-Pacific", regions: ["APAC"] },
  { key: "mena_africa", label: "Middle East & Africa", regions: ["MENA", "Africa"] },
  { key: "offshore", label: "Offshore", regions: ["Offshore"] },
];

type ActionCounts = Record<string, number>;

/** Live totals for each regulator, or null while loading or if they cannot be read. */
function useActionCounts(): ActionCounts | null {
  const [counts, setCounts] = useState<ActionCounts | null>(null);
  useEffect(() => {
    let active = true;
    fetchUnifiedStats()
      .then((response) => {
        if (!active) return;
        const next: ActionCounts = {};
        // A regulator appears twice if it was ever saved under two full names.
        for (const row of response.byRegulator) {
          const code = row.regulator.toUpperCase();
          next[code] = (next[code] ?? 0) + Number(row.count);
        }
        setCounts(next);
      })
      .catch(() => {});
    return () => { active = false; };
  }, []);
  return counts;
}

function sortRegulators(items: RegulatorCoverage[], mode: SortMode, counts: ActionCounts | null) {
  const total = (item: RegulatorCoverage) =>
    item.stage === "live" ? counts?.[item.code.toUpperCase()] ?? item.count : -1;
  return [...items].sort((a, b) =>
    mode === "name_asc"
      ? a.code.localeCompare(b.code)
      // Regulators that are not live yet always come last.
      : Number(b.stage === "live") - Number(a.stage === "live")
        || (mode === "actions_desc" ? total(b) - total(a) : total(a) - total(b)));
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

  const counts = useActionCounts();

  const filteredItems = useMemo(() => {
    const base = showAll ? REGULATOR_NAV_ITEMS.filter((r) => r.stage !== "internal") : LIVE_REGULATOR_NAV_ITEMS;
    const { regions } = REGION_TABS.find((tab) => tab.key === regionFilter)!;
    return sortRegulators(base.filter((r) => !regions.length || regions.includes(r.region)), sortMode, counts);
  }, [showAll, regionFilter, sortMode, counts]);

  const liveCount = LIVE_REGULATOR_NAV_ITEMS.length;

  return (
    <div className="reg-grid-page">
      <WorkspaceReturnLink />
      <div className="reg-grid-page__header">
        <h1 className="reg-grid-page__title">
          Financial regulators
        </h1>
        <p className="reg-grid-page__subtitle">
          Explore published enforcement records from {liveCount} regulators.
          {" "}{UPCOMING_COVERAGE.length} more are planned.
        </p>
      </div>

      <Link to={`/topics/fca-fines-${new Date().getUTCFullYear()}`} className="reg-grid__uk-workspace">
        <span><strong>FCA fines this year</strong><small>See how many fines were issued, the total and the monthly breakdown.</small></span>
        <span className="reg-grid__uk-workspace-cta">View FCA fines →</span>
      </Link>

      <AnnualReportFinder />
      <section className="reg-grid__regional-coverage" aria-label="Coverage by region">
        <h2>Coverage by region</h2>
        <p className="reg-grid__regional-links">
          <Link to="/compare-jurisdictions">Compare countries →</Link>
          <Link to="/countries">Browse by country →</Link>
        </p>
        <div className="reg-grid__regional-grid">
          {REGIONAL_COVERAGE.map((summary) => (
            <article key={summary.region} className="reg-grid__regional-card">
              <h3>{summary.region}</h3>
              <div className="reg-grid__regional-counts">
                <span><strong>{summary.live}</strong> {summary.live === 1 ? "regulator" : "regulators"}</span>
                <span><strong>{summary.countries}</strong> {summary.countries === 1 ? "country" : "countries"}</span>
              </div>
            </article>
          ))}
        </div>
      </section>

      <section className="reg-grid__regional-coverage" aria-label="Coming next">
        <h2>Coming next</h2>
        <ul className="reg-grid__uncovered-list">
          {UPCOMING_COVERAGE.map((source) => (
            <li key={`${source.country}-${source.regulator}`}>
              <strong>{source.regulator}</strong> · {source.country}
            </li>
          ))}
        </ul>
        <p className="reg-grid__uncovered-note">
          We also plan to add further records from{" "}
          {COVERAGE_EXTENSIONS.map((item) => `${item.regulator} (${item.country})`).join(" and ")}, which are already live.
        </p>
      </section>

      <Link to="/uk-enforcement" className="reg-grid__uk-workspace">
        <span>
          <strong>UK enforcement</strong>
          <small>
            Actions from the FCA, PRA, PSR, OFSI, ICO, CMA, FRC and TPR in one place.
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
          aria-label="Sort regulators"
          value={sortMode}
          onChange={(e) => setSortMode(e.target.value as SortMode)}
        >
          <option value="actions_desc">Most actions first</option>
          <option value="actions_asc">Fewest actions first</option>
          <option value="name_asc">Name A to Z</option>
        </select>

        <button
          className={`reg-grid__toggle${showAll ? " reg-grid__toggle--active" : ""}`}
          onClick={() => setShowAll(!showAll)}
          aria-pressed={showAll}
        >
          {showAll ? "Hide planned regulators" : "Show planned regulators"}
        </button>
      </div>

      {/* Summary stats */}
      <div className="reg-grid__stats">
        <span>
          Showing <strong>{filteredItems.length}</strong> regulators
        </span>
      </div>

      {/* Grid */}
      <div className="reg-grid">
        {filteredItems.map((reg) => {
          const isLive = reg.stage === "live";
          const count = counts?.[reg.code.toUpperCase()];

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
                {isLive ? null : <span className="reg-grid__card-badge reg-grid__card-badge--pipeline">Planned</span>}
              </div>

              <span className="reg-grid__card-count">
                {!isLive ? "Official website" : count == null ? "View records" : <><b>{count.toLocaleString("en-GB")}</b> {count === 1 ? "action" : "actions"}</>}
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
