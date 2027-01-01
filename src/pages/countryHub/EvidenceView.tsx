import { lazy, Suspense, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, BookOpen, ExternalLink, FileText, Landmark, Layers, ListChecks, MapPin, Scale, Search, ShieldCheck, Users, ChartColumn, Gavel, Settings2 } from "lucide-react";
import { AuthorityMark } from "../../components/AuthorityMark.js";
import { RiskPill } from "../../components/risk/RiskPill.js";
import { getConflictExposure } from "../../data/conflictExposure.js";
import { getCrimeExposure } from "../../data/crimeExposure.js";
import { COUNTRY_BAND_RULE, COUNTRY_CHECKS_RULE, COUNTRY_METHOD_LABEL, COUNTRY_WEIGHT_SUMMARY } from "../../data/countryRiskV3Presentation.js";
import { roleLabel } from "../../data/regulatorySignal.js";
import { unscoredStatusLabel } from "../../data/unscoredStatus.js";
import { PeersCard } from "./cards.js";
import type { OpenDetail } from "./details.js";
import { EnforcementSources, sources as localRegisters } from "./EnforcementSources.js";
import { Fact, SubTabs, TabPanel, type TabItem } from "./kit.js";
import type { HubModel } from "./model.js";
import { OfficialLists } from "./OfficialLists.js";
import { searchSources, sourceLibrary, SOURCE_USE_LABEL, type SourceUse } from "./sourceLibrary.js";
import type { Go } from "./useProfileTabs.js";

const CountryRegionalMap = lazy(() => import("../../components/CountryRegionalMap.js").then((mod) => ({ default: mod.CountryRegionalMap })));

type View = "library" | "lists" | "regulators" | "methodology" | "comparison" | "context" | "enforcement";
const VIEWS: Array<TabItem<View>> = [
  { id: "library", label: "Source library", icon: Layers },
  { id: "lists", label: "Official lists", icon: ListChecks },
  { id: "regulators", label: "Regulators", icon: Landmark },
  { id: "methodology", label: "Methodology", icon: Settings2 },
  { id: "comparison", label: "Comparison", icon: ChartColumn },
  { id: "context", label: "Context", icon: MapPin },
  { id: "enforcement", label: "Enforcement", icon: Gavel },
];
const SOURCE_ICON: Record<string, typeof Scale> = {
  "fatf-assessment": FileText, governance: Landmark, "fatf-list": Layers, sanctions: ShieldCheck, "beneficial-ownership-register": Users,
};

export function EvidenceView({ m, view: asked, go, open, active }: { m: HubModel; view: string | null; go: Go; open: OpenDetail; active: boolean }) {
  const { country, publishedScore, publishedBand, decision, publicExplanation, listNames } = m;
  const views = localRegisters.has(country.iso2) ? VIEWS : VIEWS.filter((item) => item.id !== "enforcement");
  const view = views.find((item) => item.id === asked)?.id ?? "library";
  const show = (next: View) => go("evidence", next === "library" ? undefined : next);
  return (
    <>
      <dl className="cv-facts cv-facts--bar">
        <div className="cv-fact cv-fact--score">
          <dt>Country risk score</dt>
          <dd>{publishedScore === null ? "Not scored" : <><b>{publishedScore.toFixed(1)}</b> / 10</>} <RiskPill band={publishedBand} missing={unscoredStatusLabel(country.iso2)} /></dd>
        </div>
        <Fact icon={Layers} label="Official lists" tone={listNames.length ? "alert" : undefined}>{listNames.join(", ") || "On none of the six we check"}</Fact>
        <Fact icon={ShieldCheck} label="Recommended treatment">{decision.treatmentHeadline}</Fact>
        <Fact icon={BookOpen} label="Evidence">{publicExplanation.statusLabel}</Fact>
      </dl>
      {decision.treatmentNote && <p className="cv-note">{decision.treatmentNote}</p>}

      <div className="cv-heading">
        <h2 className="cv-title">Evidence and regulators</h2>
        <p>{publicExplanation.confidenceLabel}. Sources marked “Context only” never change the score.</p>
      </div>

      <SubTabs id="cv-evidence" label="Kinds of evidence" items={views} value={view} onChange={show} />
      <TabPanel id="cv-evidence" value={view} className="cv-evidence">
        {view === "library" && <Library m={m} open={open} show={show} />}
        {view === "lists" && <OfficialLists m={m} />}
        {view === "regulators" && <Regulators m={m} open={open} />}
        {view === "methodology" && <Methodology m={m} open={open} />}
        {view === "comparison" && (
          <div className="cv-compare">
            <PeersCard m={m} />
            {active && <Suspense fallback={<div className="cv-compare__wait" />}><CountryRegionalMap iso2={country.iso2} region={country.region} /></Suspense>}
          </div>
        )}
        {view === "context" && <Context m={m} open={open} />}
        {view === "enforcement" && <EnforcementSources iso2={country.iso2} />}
      </TabPanel>

      <div className="cv-strip cv-strip--links">
        <button type="button" className="cv-link" onClick={() => open({ kind: "calculation" })}><Settings2 size={20} aria-hidden="true" /> See the calculation <ArrowRight size={16} aria-hidden="true" /></button>
        <button type="button" className="cv-link" onClick={() => show("comparison")}><Scale size={20} aria-hidden="true" /> Compare nearby countries <ArrowRight size={16} aria-hidden="true" /></button>
        <button type="button" className="cv-link" onClick={() => open({ kind: "figures" })}><ListChecks size={20} aria-hidden="true" /> View all figures <ArrowRight size={16} aria-hidden="true" /></button>
      </div>
    </>
  );
}

const PAGE = 5;

function Library({ m, open, show }: { m: HubModel; open: OpenDetail; show: (view: View) => void }) {
  const [term, setTerm] = useState("");
  const [use, setUse] = useState<SourceUse | "all">("all");
  const [page, setPage] = useState(0);
  const found = searchSources(sourceLibrary(m), term, use);
  const pages = Math.ceil(found.length / PAGE);
  const at = Math.min(page, Math.max(0, pages - 1));
  const crime = getCrimeExposure(m.country.iso2);
  const conflict = getConflictExposure(m.country.iso2);
  const authorities = m.regulatorySignal?.authorities ?? [];
  return (
    <div className="cv-library">
      <div>
        <div className="cv-filter">
          <label className="cv-search"><Search size={17} aria-hidden="true" /><input type="search" aria-label="Search the sources" placeholder="Search the sources" value={term} onChange={(event) => { setTerm(event.target.value); setPage(0); }} /></label>
          <div role="group" aria-label="Show">
            {(["all", "score", "treatment", "context"] as const).map((key) => (
              <button key={key} type="button" aria-pressed={use === key} onClick={() => { setUse(key); setPage(0); }}>{key === "all" ? "All" : SOURCE_USE_LABEL[key]}</button>
            ))}
          </div>
        </div>
        {found.length === 0 && <p className="cv-note">No source matches. Try a shorter word or choose “All”.</p>}
        <ul className="cv-sources">
          {found.slice(at * PAGE, at * PAGE + PAGE).map((item) => {
            const Icon = SOURCE_ICON[item.id] ?? BookOpen;
            return (
              <li key={item.id}>
                <button type="button" onClick={() => open({ kind: "source", id: item.id })}>
                  <i aria-hidden="true"><Icon size={22} strokeWidth={1.6} /></i>
                  <span><strong>{item.title}</strong><small>{item.finding}</small></span>
                  <em className={`cv-use cv-use--${item.use}`}>{SOURCE_USE_LABEL[item.use]}</em>
                  <ArrowRight size={17} aria-hidden="true" />
                </button>
              </li>
            );
          })}
        </ul>
        {pages > 1 && <Pager label="sources" page={at} pages={pages} total={found.length} onPage={setPage} />}
      </div>
      <aside>
        <h3>Regulators and context</h3>
        <ul className="cv-context">
          {authorities.slice(0, 2).map((item) => (
            <li key={item.name}>
              <div className="cv-authority-head">
                <AuthorityMark authority={item} />
                <span><strong>{item.name}</strong><small>{(item.mandate.length ? item.mandate : item.roles).slice(0, 2).map(roleLabel).join(" · ") || "Role not classified"}</small></span>
              </div>
              {item.website && <a href={item.website} target="_blank" rel="noopener noreferrer">Official site <ExternalLink size={13} aria-hidden="true" /></a>}
            </li>
          ))}
          <li><button type="button" className="cv-link" onClick={() => show("regulators")}>{authorities.length > 2 ? `All ${authorities.length} regulators` : "Regulator detail"} <ArrowRight size={15} aria-hidden="true" /></button></li>
          <li><button type="button" className="cv-context__row" onClick={() => open({ kind: "crime" })}><strong>Crime exposure</strong><span className="cv-state">{crime.level === "not-rated" ? "No comparable rating" : crime.label}</span><ArrowRight size={16} aria-hidden="true" /></button></li>
          <li><button type="button" className="cv-context__row" onClick={() => open({ kind: "conflict" })}><strong>Conflict</strong><span className="cv-state">{conflict.label}</span><ArrowRight size={16} aria-hidden="true" /></button></li>
        </ul>
      </aside>
    </div>
  );
}

export function Pager({ label, page, pages, total, onPage }: { label: string; page: number; pages: number; total: number; onPage: (page: number) => void }) {
  return (
    <div className="cv-pager">
      <span>Page {page + 1} of {pages} · {total} {label}</span>
      <button type="button" disabled={page === 0} onClick={() => onPage(page - 1)}>Back</button>
      <button type="button" disabled={page >= pages - 1} onClick={() => onPage(page + 1)}>Next</button>
    </div>
  );
}

const PEOPLE = 6;

function Regulators({ m, open }: { m: HubModel; open: OpenDetail }) {
  const { country, regulatory, regulatorySignal, fatfNetworkLabel, meLink, egmont } = m;
  const [page, setPage] = useState(0);
  const authorities = regulatorySignal?.authorities ?? [];
  const pages = Math.ceil(authorities.length / PEOPLE);
  return (
    <div className="cv-library">
      <div>
        <h3>Who regulates {country.name}?</h3>
        {authorities.length === 0 ? <p className="cv-note">We found no authority in the official directories. That is a gap in our evidence, not a sign there is no regulator.</p> : (
          <ul className="cv-authorities">
            {authorities.slice(page * PEOPLE, page * PEOPLE + PEOPLE).map((item) => (
              <li key={`${item.name}-${item.website ?? ""}`}>
                <div className="cv-authority-head">
                  <AuthorityMark authority={item} />
                  <div>
                    <strong>{item.name}</strong>
                    <small>{(item.mandate.length ? item.mandate : item.roles).map(roleLabel).join(" · ") || "Role not classified"}</small>
                    {item.website && <a href={item.website} target="_blank" rel="noopener noreferrer">Official site <ExternalLink size={13} aria-hidden="true" /></a>}
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
        {pages > 1 && <Pager label="regulators" page={page} pages={pages} total={authorities.length} onPage={setPage} />}
      </div>
      <aside>
        <h3>International links</h3>
        <dl className="cv-pairs">
          <div><dt>FATF network</dt><dd>{fatfNetworkLabel}</dd></div>
          {meLink && <div><dt>Last mutual evaluation</dt><dd><a href={meLink.reportUrl} target="_blank" rel="noopener noreferrer">{meLink.year} report <ExternalLink size={13} aria-hidden="true" /></a></dd></div>}
          <div><dt>Financial intelligence unit</dt><dd>{egmont ? `Egmont Group member${egmont.fiu ? ` (${egmont.fiu})` : ""}${egmont.suspended ? ", suspended since Oct 2023" : ""}` : "Not an Egmont Group member"}</dd></div>
          {regulatory.regulators.length > 0 && <div><dt>Fines we track</dt><dd>{regulatory.regulators.map((item) => <Link key={item.code} to={item.overviewPath} title={item.fullName}>{item.code}</Link>)}</dd></div>}
        </dl>
        <button type="button" className="cv-link" onClick={() => open({ kind: "regulators" })}>Full regulatory detail <ArrowRight size={16} aria-hidden="true" /></button>
      </aside>
    </div>
  );
}

function Methodology({ m, open }: { m: HubModel; open: OpenDetail }) {
  const { publicExplanation } = m;
  const steps: Array<[string, string]> = [
    ["We score four parts", "How well money laundering controls work, how closely the rules are followed, the strength of institutions and political stability. Each runs from 0 to 10, where 10 is the highest risk."],
    ["We weight and add them", COUNTRY_WEIGHT_SUMMARY],
    ["We check for a minimum", "EU listing or certain financial restrictions can set a minimum. A FATF listing can stand in for missing assessment grades, but is never counted twice."],
  ];
  return (
    <>
      <ol className="cv-steps">{steps.map(([title, text]) => <li key={title}><h3>{title}</h3><p>{text}</p></li>)}</ol>
      <p className="cv-lead">For {m.country.name}: {publicExplanation.resultKindExplanation} {publicExplanation.minimumNote}</p>
      <p className="cv-note">{COUNTRY_METHOD_LABEL}. {COUNTRY_BAND_RULE}</p>
      <p className="cv-note">{COUNTRY_CHECKS_RULE}</p>
      <div className="cv-buttons">
        <button type="button" className="cv-button cv-button--main" onClick={() => open({ kind: "calculation" })}>See this calculation</button>
        <Link className="cv-button" to="/countries/methodology">Read the full method</Link>
      </div>
    </>
  );
}

function Context({ m, open }: { m: HubModel; open: OpenDetail }) {
  const { country, countryRiskContext, cpi } = m;
  const crime = getCrimeExposure(country.iso2);
  const conflict = getConflictExposure(country.iso2);
  const research = countryRiskContext?.publications.length ?? 0;
  const rows: Array<{ title: string; state: string; text: string; detail: Parameters<OpenDetail>[0] }> = [
    { title: "Crime exposure", state: crime.level === "not-rated" ? "No comparable rating" : crime.label, text: crime.basis, detail: { kind: "crime" } },
    { title: "Conflict", state: conflict.label, text: conflict.basis, detail: { kind: "conflict" } },
    { title: "Perceived corruption", state: cpi ? `${cpi.score} out of 100` : "No result for this country", text: "Transparency International’s index of how corrupt the public sector is seen to be. 100 is very clean.", detail: { kind: "source", id: "transparency-cpi" } },
    { title: "Company ownership", state: m.boRegisterAccess.label, text: "Who can read the register of company owners, and how FATF rates the rules.", detail: { kind: "ownership" } },
    ...(countryRiskContext ? [{ title: "Reports and notices", state: research ? `${research} on file` : "None on file", text: "Official notices, police reports and research on financial crime.", detail: { kind: "research" } as const }] : []),
  ];
  return (
    <>
      <p className="cv-note">Useful background. None of it changes the score.</p>
      <ul className="cv-contexts">
        {rows.map((row) => (
          <li key={row.title}><button type="button" onClick={() => open(row.detail)}><strong>{row.title}</strong><span className="cv-state">{row.state}</span><small>{row.text}</small><ArrowRight size={17} aria-hidden="true" /></button></li>
        ))}
      </ul>
    </>
  );
}
