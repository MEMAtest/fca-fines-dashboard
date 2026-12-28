import { matchingEntries, publicationCount, rangeFor, scopeNotes } from "./LocalRegister.js";
import { useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ArrowDownUp, ExternalLink, GitCompareArrows, Printer } from "lucide-react";
import { CountryFlag } from "../../components/CountryFlag.js";
import { countrySlug, getCountryByIso2 } from "../../data/countries.js";
import { buildCountryView, formatDate } from "../../data/countryView.js";
import { activeRiskFor, comparePath, sanctionsSignalFor } from "../../data/countryCompare.js";
import { beneficialOwnershipRegisterRisk } from "../../data/beneficialOwnershipRegisters.js";
import { BO_REGISTERS_REVIEWED, BO_REGISTERS_SOURCE_URL } from "../../data/boRegisters.js";
import { EU_TAX_COMMITMENTS, EU_TAX_LIST_REVIEWED, EU_TAX_LIST_SOURCE_URL, isEuTaxListed } from "../../data/euTaxList.js";
import { FATF_LAST_PLENARY, FATF_SOURCE_URL } from "../../data/fatfStatus.js";
import { SANCTIONS_APPROVED_SNAPSHOT } from "../../data/sanctionsApprovedData.js";
import { sources } from "./EnforcementSources.js";
import { SelectField } from "../../components/premium/Layout.js";
import { bandFor } from "../../data/countryRiskScore.js";
import "../../styles/countries.css";
import "./offshore.css";

function centres() {
  return Array.from(sources, ([code, [authority, scope, url]]) => {
    const country = getCountryByIso2(code)!;
    const view = buildCountryView(country);
    const { score, status } = activeRiskFor(view);
    const bo = beneficialOwnershipRegisterRisk(code);
    const access = bo.tier === "none-identified" || bo.tier === "unrecorded"
      ? "Access not established" : bo.label + (bo.fullEconomy ? "" : " (selected sectors)");
    const tax = isEuTaxListed(code) ? "Annex I · Listed" : EU_TAX_COMMITMENTS.has(code)
      ? "Annex II · Commitments pending" : "Not named in either annex";
    return { code, country, authority, scope, url, score, status, access, tax,
      listed: Boolean(view.fatf), taxFlag: isEuTaxListed(code) || EU_TAX_COMMITMENTS.has(code),
      fatf: view.fatf ? view.statusHeading : "Not on either FATF list",
      sanctions: view.sanctionsCoverageComplete ? sanctionsSignalFor(view) : "Information incomplete" };
  });
}

function PublicationMatches({code, name, term, year}: {code:string; name:string; term:string; year:string}) {
  const [limit, setLimit] = useState(0);
  const matches = matchingEntries(code,term,year).sort((a,b)=>b[0].localeCompare(a[0]));
  return <div>
    <strong>{name} · {matches.length ? matches.length+(matches.length===1?" match":" matches") : "No matches in this archive"}</strong>
    {matches.length>0&&<div>
      <button aria-expanded={limit>0} onClick={()=>setLimit(limit?0:6)}>{limit?"Hide":"View"} {name} publications</button>
      {matches.slice(0,limit).map(([date,party,kind,href,,note],i)=>
        <a key={i} href={href} target="_blank" rel="noopener noreferrer">{date ? formatDate(date) : "Undated"} · {party} · {kind}{note ? " · "+note : ""} ↗</a>)}
      {limit>0&&limit<matches.length&&<button onClick={()=>setLimit(limit+6)}>Show more from {name}</button>}
    </div>}
  </div>;
}

export function OffshoreCentres() {
  const [params, update] = useSearchParams();
  const rows = useMemo(centres, []);
  const base = rows.find(r => r.code === params.get("base")) ?? rows[0];
  const [order, sort] = useState("name");
  const [selection, select] = useState<string[]>([]);
  const [term, setTerm] = useState("");
  const [year, setYear] = useState("");
  const years = useMemo(() => [...new Set(rows.flatMap(r => matchingEntries(r.code,"","")
    .map(entry => entry[0].slice(0,4)).filter(Boolean)))].sort().reverse(), [rows]);
  const shown = rows.filter(r => !selection.length || selection.includes(r.code) || r === base)
    .sort((a,b) => a === base ? -1 : b === base ? 1 : (order === "score"
      ? (b.score ?? -1) - (a.score ?? -1) : 0) || a.country.name.localeCompare(b.country.name));
  const snapshot = SANCTIONS_APPROVED_SNAPSHOT.generatedAt;
  return <div className="px-page co-page ofc">
    <header className="co-head">
      <div className="co-head__text">
        <h1>Offshore financial centres</h1>
        <p>Compare risk, ownership rules and tax cooperation across eight centres.</p>
      </div>
      <div className="ofc-tools">
        <SelectField icon={GitCompareArrows} label="Compare with" value={base.code} onChange={(value) => {
          update({ view: "offshore", base: value }); select([]);
        }}>{rows.map(r => <option key={r.code} value={r.code}>{r.country.name}</option>)}</SelectField>
        <SelectField icon={ArrowDownUp} label="Sort other centres" value={order} onChange={sort}>
          <option value="name">A to Z</option><option value="score">Highest risk score first</option>
        </SelectField>
        <button type="button" className="px-button" onClick={() => window.print()}><Printer size={18} aria-hidden="true" /> Print / save PDF</button>
      </div>
    </header>
    <fieldset><legend>Choose centres to compare</legend>
      <button type="button" aria-pressed={!selection.length} onClick={() => select([])}>Show all</button>
      {rows.filter(r => r !== base).map(r => <button key={r.code} type="button" aria-pressed={selection.includes(r.code)}
        onClick={() => select(prev => prev.includes(r.code) ? prev.filter(x => x !== r.code) : [...prev,r.code])}>{r.country.name}</button>)}
    </fieldset>
    <p className="co-note" aria-live="polite">{shown.length} centres, {base.country.name} first. A higher score means higher risk. Missing information is not evidence of weakness.</p>
    <div className="ofc-list">{shown.map(r => {
      const path = "/countries/" + countrySlug(r.country);
      const band = r.score == null ? null : bandFor(r.score);
      return <article key={r.code}>
        <div className="ofc-name">
          <CountryFlag iso2={r.code} />
          <div>
            <h2><Link to={path}>{r.country.name}</Link></h2>
            <p>{band && <span className={`co-dot co-dot--${band}`} />}{r.score == null ? "Not scored" : <><b>{r.score.toFixed(1)}</b> / 10{r.status === "provisional" ? ", some information missing" : ""}</>}</p>
          </div>
        </div>
        <dl>
          <div><dt>FATF</dt><dd className={r.listed ? "is-flagged" : undefined}>{r.fatf}</dd></div>
          <div><dt>Sanctions</dt><dd>{r.sanctions}</dd></div>
          <div><dt>Company ownership</dt><dd>{r.access}</dd></div>
          <div><dt>EU tax cooperation</dt><dd className={r.taxFlag ? "is-flagged" : undefined}>{r.tax}</dd></div>
        </dl>
        <div className="ofc-links">
          <Link to={path+"#local-enforcement"}>{publicationCount(r.code)} <i>regulator</i> publications</Link>
          <Link to={path + "/decision-pack"}><i>Build</i> decision pack</Link>
          {r !== base && <Link to={comparePath(base.country,r.country)}>Compare <i>with {base.country.name}</i></Link>}
        </div>
        <details><summary>{r.authority}: what we hold, {rangeFor(r.code)}</summary>
          <p>{scopeNotes[r.code]} <a href={r.url} target="_blank" rel="noopener noreferrer">Open the regulator’s website <ExternalLink size={13} aria-hidden="true" /></a></p>
        </details>
      </article>;
    })}</div>
    <details className="ofc-search">
      <summary>Search publications across these {shown.length} centres</summary>
      <p>Archive at 18 December 2026. Search by name or type of action. Each authority publishes different information, and a case can appear more than once. These are not fine totals.</p>
      <div className="ofc-tools">
        <label>Search publications <input type="search" value={term} placeholder="Name or action" onChange={e=>setTerm(e.target.value)}/></label>
        <label>Register year <select value={year} onChange={e=>setYear(e.target.value)}>
          <option value="">All years</option>
          {years.map(y=><option key={y}>{y}</option>)}
        </select></label>
        <button onClick={()=>{setTerm("");setYear("")}}>Clear search</button>
      </div>
      <div className="ofc-matches" aria-live="polite">
        {shown.map(r=><PublicationMatches key={r.code+":"+term+":"+year} code={r.code} name={r.country.name} term={term} year={year}/>)}
      </div>
      <p>Some names are not indexed. Open a publication or the authority’s register to check the original.</p>
    </details>
    <div className="co-foot">
      <p><a href={FATF_SOURCE_URL}>FATF</a>, {formatDate(FATF_LAST_PLENARY)}. Sanctions checked {snapshot ? formatDate(snapshot.slice(0,10)) : "on an unknown date"}. Check current lists and screen each person or company before acting.</p>
      <p><a href={BO_REGISTERS_SOURCE_URL}>Open Ownership</a> (CC BY 4.0), as at {formatDate(BO_REGISTERS_REVIEWED)}. Access to a register does not show who owns a particular company.</p>
      <p><a href={EU_TAX_LIST_SOURCE_URL}>EU Council</a>, {formatDate(EU_TAX_LIST_REVIEWED)}. Annex II means commitments are still outstanding, not an Annex I listing. Tax status does not change the score. Regulators cover different sectors, so their publication counts are not comparable.</p>
      <nav aria-label="More on country risk"><Link to="/countries">All country ratings</Link><Link to="/countries/fatf-grey-list">FATF grey and black list</Link><Link to="/countries/methodology">How scores are calculated</Link></nav>
    </div>
  </div>;
}
