import { matchingEntries, publicationCount, rangeFor, scopeNotes } from "./LocalRegister.js";
import { PrintButton } from "../../components/PrintBrand.js";
import { useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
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
  return <div className="ofc">
    <Link to="/countries">← All country reports</Link>
    <header>
      <h1>Offshore financial centres</h1>
      <p>Compare ownership and risk across eight jurisdictions.</p>
      <Link className="ofc-hero-link" to={"/countries/"+countrySlug(base.country)+"#local-enforcement"}>Explore {base.country.name} · {publicationCount(base.code)} entries →</Link>
    </header>
    <div className="ofc-tools">
      <label>Compare with <select value={base.code} onChange={e => {
        update({ view: "offshore", base: e.target.value }); select([]);
      }}>{rows.map(r => <option key={r.code} value={r.code}>{r.country.name}</option>)}</select></label>
      <label>Sort other centres <select value={order} onChange={e => sort(e.target.value)}>
        <option value="name">A to Z</option><option value="score">Highest risk score first</option>
      </select></label>
      <PrintButton className="" />
    </div>
    <fieldset><legend>Choose centres to compare</legend>
      {rows.filter(r => r !== base).map(r => <button key={r.code} aria-pressed={selection.includes(r.code)}
        onClick={() => select(prev => prev.includes(r.code) ? prev.filter(x => x !== r.code) : [...prev,r.code])}>{r.country.name}</button>)}
      <button onClick={() => select([])}>Show all</button>
    </fieldset>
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
    <p aria-live="polite">{shown.length} centres · {base.country.name} shown first. Higher scores mean higher assessed risk. Missing information is not evidence of weakness.</p>
    <div className="ofc-grid">{shown.map(r => {
      const path = "/countries/" + countrySlug(r.country);
      return <article key={r.code}>
        <h2><Link to={path}><CountryFlag iso2={r.code} size="sm" /> {r.country.name}</Link></h2>
        <dl>
          <dt>Country risk</dt><dd>{r.score == null ? "Not scored" : r.score.toFixed(1) + " / 10" + (r.status === "provisional" ? " · Provisional" : "")}</dd>
          <dt>FATF monitoring</dt><dd>{r.fatf}</dd>
          <dt>Sanctions</dt><dd>{r.sanctions}</dd>
          <dt>Beneficial ownership</dt><dd>{r.access}</dd>
          <dt>EU tax cooperation</dt><dd>{r.tax}</dd>
        </dl>
        <a href={r.url} target="_blank" rel="noopener noreferrer">{r.authority} ↗</a>
        <details><summary>What’s covered</summary><p>{scopeNotes[r.code]}</p></details>
        <Link className="ofc-records" to={path+"#local-enforcement"}>{publicationCount(r.code)} entries · {rangeFor(r.code)} →</Link>
        <footer><Link to={path + "/decision-pack"}>Build decision pack</Link>
          {r !== base && <Link to={comparePath(base.country,r.country)}>Compare with {base.country.name} →</Link>}
        </footer>
      </article>;
    })}</div>
    <h2>Sources and limits</h2>
    <p><a href={FATF_SOURCE_URL}>FATF</a> · {formatDate(FATF_LAST_PLENARY)}. Sanctions snapshot: {snapshot ? formatDate(snapshot.slice(0,10)) : "date unavailable"}. Check current lists and screen individual parties before acting.</p>
    <p><a href={BO_REGISTERS_SOURCE_URL}>Open Ownership</a> (CC BY 4.0), summarised as at {formatDate(BO_REGISTERS_REVIEWED)}. Register access does not establish who owns a particular company.</p>
    <p><a href={EU_TAX_LIST_SOURCE_URL}>EU Council</a> · {formatDate(EU_TAX_LIST_REVIEWED)}. Annex II records cooperation with outstanding commitments, not Annex I listing. Tax status does not change the score. Regulator links cover different sectors; publication counts are not comparable.</p>
  </div>;
}
