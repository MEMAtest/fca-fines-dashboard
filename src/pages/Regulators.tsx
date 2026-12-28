import { useRef, useState } from "react";
import { BarChart3, BookOpen, ChevronRight, Gavel, Globe2, Landmark, Scale, SquareArrowOutUpRight } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import { LIVE_REGULATOR_NAV_ITEMS, REGULATOR_NAV_ITEMS } from "../data/regulatorCoverage.js";
import { COVERAGE_EXTENSIONS, REGIONAL_COVERAGE, UPCOMING_COVERAGE } from "../data/regionalCoverage.js";
import { useSEO } from "../hooks/useSEO.js";
import { useWorkspaceOverview } from "../hooks/useWorkspaceOverview.js";
import { subjectThemes } from "../utils/periodInsight.js";
import { WorkspaceReturnLink } from "../components/WorkspaceReturnLink.js";
import { IconTile, PageHead, Panel, SelectField } from "../components/premium/Layout.js";
import { useMediaQuery } from "../components/explorer/useMediaQuery.js";
import { SectionTabs } from "../components/SectionTabs.js";
import { RankedBars } from "../components/premium/Charts.js";
import { AnnualReportFinder } from "../components/regulators/AnnualReportFinder.js";
import { RegulatorDirectory } from "../components/regulators/RegulatorDirectory.js";
import { RegulatorMap } from "../components/regulators/RegulatorMap.js";
import { RegulatorSearch } from "../components/regulators/RegulatorSearch.js";
import { SelectedRegulator } from "../components/regulators/SelectedRegulator.js";
import { countOf, guidePath, REGIONS, useActionCounts, type RegionFilter } from "../components/regulators/model.js";
import "../styles/regulators-grid.css";
import "../styles/workspace-return.css";
import "../styles/flat.css";

const PLANNED = REGULATOR_NAV_ITEMS.filter((item) => item.stage === "pipeline");

export function Regulators() {
  useSEO({
    title: "Financial Regulators and Enforcement Data by Region",
    description: "Find a financial regulator, browse enforcement records by region and see where coverage is expanding.",
    canonicalPath: "/regulators",
    ogType: "website",
  });

  const navigate = useNavigate();
  const counts = useActionCounts();
  const [region, setRegion] = useState<RegionFilter>("all");
  const [code, setCode] = useState("FCA");
  const [planned, setPlanned] = useState(false);
  const selected = LIVE_REGULATOR_NAV_ITEMS.find((item) => item.code === code) ?? LIVE_REGULATOR_NAV_ITEMS[0];
  const overview = useWorkspaceOverview({ regulator: selected.code, currency: "GBP", includeSourceCheck: false });
  const data = overview.loading || overview.error ? null : overview.data;
  const subjects = data ? subjectThemes(data.themes, 7) : [];
  const guide = guidePath(selected);
  const card = useRef<HTMLDivElement>(null);
  const phone = useMediaQuery("(max-width: 640px)");
  /** Choosing from further down the page brings the card back into view. */
  const pick = (next: string) => {
    setCode(next);
    if (card.current && card.current.getBoundingClientRect().top < 0) card.current.scrollIntoView?.({ block: "start" });
  };

  const directory = <RegulatorDirectory counts={counts} region={region} selected={selected.code} onSelect={pick} />;
  const subjectsPanel = (
          <Panel className="reg-subjects" icon={BarChart3} title="What it fines firms for" sub={`${selected.code} actions by subject. One case can count under more than one.`}>
            {!data
              ? overview.loading
                ? <div className="explorer-skeleton explorer-skeleton--chart" role="status"><span className="sr-only">Loading subjects</span></div>
                : <p className="px-note">These figures are not available right now.</p>
              : subjects.length === 0
                ? <p className="px-note">The {selected.code} records we hold do not name a subject we can group.</p>
                : (
                  <>
                    <RankedBars
                      label={`${selected.code} actions by subject`}
                      items={subjects.map((item) => ({ key: item.label, label: item.name, value: item.count }))}
                      format={(value) => value.toLocaleString("en-GB")}
                      onSelect={(theme) => navigate(`/search?regulator=${encodeURIComponent(selected.code)}&theme=${encodeURIComponent(theme)}`)}
                    />
                    <p className="px-note">Choose a subject to see the cases.</p>
                  </>
                )}
          </Panel>
  );
  const coveragePanel = (
        <section className="px-panel px-6" aria-label="Coverage by region">
          <h2>Coverage by region</h2>
          <table className="reg-regions">
            <thead><tr><th scope="col">Region</th><th scope="col">Regulators</th><th scope="col">Countries</th></tr></thead>
            <tbody>
              {REGIONAL_COVERAGE.map((summary) => (
                <tr key={summary.region}><th scope="row">{summary.region}</th><td>{summary.live}</td><td>{summary.countries}</td></tr>
              ))}
            </tbody>
          </table>
          <p className="reg-links">
            <Link className="px-link" to="/compare-jurisdictions">Compare countries</Link>
            <Link className="px-link" to="/countries">Browse by country</Link>
          </p>
        </section>
  );
  const comingPanel = (
        <section className="px-panel px-6" aria-label="Coming next">
          <h2>Coming next</h2>
          <ul className="reg-next-list">
            {UPCOMING_COVERAGE.map((source) => (
              <li key={`${source.country}-${source.regulator}`} className="px-tag"><b>{source.regulator}</b>&nbsp;· {source.country}</li>
            ))}
          </ul>
          <p className="px-note">
            We also plan to add further records from{" "}
            {COVERAGE_EXTENSIONS.map((item) => `${item.regulator} (${item.country})`).join(" and ")}, which are already live.
          </p>
          {PLANNED.length > 0 ? (
            <>
              <p className="reg-links"><button type="button" className="px-link" aria-expanded={planned} onClick={() => setPlanned((value) => !value)}>{planned ? "Hide planned regulators" : "Show planned regulators"}</button></p>
              <ul className="reg-next-list" hidden={!planned}>
                {PLANNED.map((item) => (
                  <li key={item.code} className="px-tag">
                    {item.officialSources[0]?.url
                      ? <a href={item.officialSources[0].url} target="_blank" rel="noopener noreferrer"><b>{item.code}</b>&nbsp;· {item.country}</a>
                      : <span><b>{item.code}</b>&nbsp;· {item.country}</span>}
                  </li>
                ))}
              </ul>
            </>
          ) : null}
        </section>
  );

  return (
    <div className="px-page reg-page">
      <WorkspaceReturnLink />
      <PageHead icon={Landmark} title="Financial regulators" lead="Find a regulator and see what it fines firms for.">
        <RegulatorSearch onPick={pick} />
        <SelectField icon={Globe2} label="Region" value={region} onChange={(value) => setRegion(value as RegionFilter)}>
          <option value="all">All</option>
          {REGIONS.map((item) => <option key={item.key} value={item.key}>{item.label}</option>)}
        </SelectField>
        <Link className="px-button" to="/compare-jurisdictions"><Scale size={18} aria-hidden="true" /> Compare</Link>
      </PageHead>

      <div className="px-grid reg-top">
        <Panel className="px-4 reg-map-panel" title="Where we have records" info="One dot for each country with a regulator we cover. A bigger dot means more actions in our records. It is not a measure of how strict a regulator is.">
          <RegulatorMap counts={counts} selected={selected} onSelect={pick} />
          <p className="px-note">{LIVE_REGULATOR_NAV_ITEMS.length} regulators. Bigger dots hold more actions.</p>
        </Panel>
        <div className="px-5 reg-card-cell" ref={card}>
          <SelectedRegulator key={selected.code} regulator={selected} count={countOf(counts, selected.code)} overview={overview.data} loading={overview.loading || Boolean(overview.error && !overview.data)} />
        </div>
        <nav className="px-3 px-panel px-panel--mint reg-next" aria-label={`Go further with ${selected.code}`}>
          <Link className="px-row" to={`${selected.overviewPath}/actions`}>
            <IconTile icon={Gavel} />
            <span className="px-row__text"><strong>See its enforcement actions</strong><span>Every {selected.code} case we hold.</span></span>
            <ChevronRight size={18} aria-hidden="true" />
          </Link>
          <Link className="px-row" to={guide ?? "/blog"}>
            <IconTile icon={BookOpen} />
            <span className="px-row__text"><strong>{guide ? "Read the guide" : "Read our analysis"}</strong><span>{guide ? `How to read ${selected.code} enforcement.` : "Articles on enforcement trends."}</span></span>
            <ChevronRight size={18} aria-hidden="true" />
          </Link>
          <Link className="px-row" to={selected.overviewPath}>
            <IconTile icon={SquareArrowOutUpRight} />
            <span className="px-row__text"><strong>Open full profile</strong><span>Figures, charts and sources for {selected.code}.</span></span>
            <ChevronRight size={18} aria-hidden="true" />
          </Link>
        </nav>
      </div>

      {phone ? (
        <SectionTabs name="view" label="Regulator information" tabs={[
          { id: "directory", label: "Directory", content: directory },
          { id: "subjects", label: "What it fines", content: subjectsPanel },
          { id: "annual", label: "By year", content: <AnnualReportFinder /> },
          { id: "coverage", label: "Coverage", content: <>{coveragePanel}{comingPanel}</> },
        ]} />
      ) : (
        <>
          <div className="px-grid reg-middle">
            <div className="px-7">{directory}</div>
            <div className="px-5 reg-side">
              {subjectsPanel}
              <AnnualReportFinder />
            </div>
          </div>
          <div className="px-grid">
            {coveragePanel}
            {comingPanel}
          </div>
        </>
      )}

      <div className="px-grid reg-uk">
        <Link to={`/topics/fca-fines-${new Date().getUTCFullYear()}`} className="px-row px-6">
          <IconTile icon={Gavel} />
          <span className="px-row__text"><strong>FCA fines this year</strong><span>How many fines, the total and the monthly breakdown.</span></span>
          <ChevronRight size={18} aria-hidden="true" />
        </Link>
        <Link to="/uk-enforcement" className="px-row px-6">
          <IconTile icon={Landmark} />
          <span className="px-row__text"><strong>UK enforcement</strong><span>FCA, PRA, PSR, OFSI, ICO, CMA, FRC and TPR in one place.</span></span>
          <ChevronRight size={18} aria-hidden="true" />
        </Link>
      </div>

      <p className="reg-foot">
        We’re adding more regulators. If you can’t find a decision here, check the regulator’s own website.{" "}
        <Link className="px-link" to="/search">Search enforcement cases</Link>
      </p>
    </div>
  );
}
