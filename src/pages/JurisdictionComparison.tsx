import { Waiting } from "../components/Waiting.js";
import { useEffect, useMemo, useState, type CSSProperties } from "react";
import { useSearchParams } from "react-router-dom";
import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { fetchUnifiedOverview, type UnifiedOverviewResponse } from "../api.js";
import { LIVE_REGULATOR_NAV_ITEMS } from "../data/regulatorCoverage.js";
import { SECTOR_GROUPS } from "../data/sectorGroups.js";
import "../styles/jurisdiction-comparison.css";

const MAX_COUNTRIES = 5;
const YEARS = Array.from({ length: new Date().getFullYear() - 2012 }, (_, index) => new Date().getFullYear() - index);
const COLORS = ["#11765b", "#3267a8", "#a36519", "#7c4d9e", "#bd4e54"];
type Comparison = { code: string; name: string; data: UnifiedOverviewResponse };

const countryOptions = Array.from(new Map(LIVE_REGULATOR_NAV_ITEMS
  .filter((item) => item.dashboardEnabled && item.countryCode)
  .map((item) => [item.countryCode, { code: item.countryCode, name: item.country }])).values())
  .sort((a, b) => a.name.localeCompare(b.name));

function readYears(value: string | null) {
  return (value ?? "").split(",").map(Number).filter((year) => Number.isInteger(year) && year >= 1900 && year <= 2200).sort((a,b) => a-b);
}
function money(value: number) {
  return new Intl.NumberFormat("en-GB", { style: "currency", currency: "GBP", maximumFractionDigits: 0 }).format(value);
}

export default function JurisdictionComparison() {
  const [searchParams, setSearchParams] = useSearchParams();
  const countriesParam = searchParams.get("countries");
  const selectedCountries = useMemo(() => {
    const requested = countriesParam === null ? ["GB", "SE", "BR"] : countriesParam.split(",");
    const allowed = new Set(countryOptions.map((country) => country.code));
    const valid = Array.from(new Set(requested.filter((country) => allowed.has(country)))).slice(0, MAX_COUNTRIES);
    return valid.length ? valid : ["GB", "SE", "BR"].filter((country) => allowed.has(country));
  }, [countriesParam]);
  const years = useMemo(() => readYears(searchParams.get("year")), [searchParams]);
  const sector = SECTOR_GROUPS.find(s=>s===searchParams.get("sector")) ?? "";
  const [comparisons, setComparisons] = useState<Comparison[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [retryCount, setRetryCount] = useState(0);
  const [sort, setSort] = useState<{ key: "name" | "count" | "amount"; direction: "asc" | "desc" }>({ key: "count", direction: "desc" });

  useEffect(() => {
    if (countriesParam !== null) return;
    setSearchParams((current) => { const next = new URLSearchParams(current); next.set("countries", selectedCountries.join(",")); return next; }, { replace: true });
  }, [countriesParam, selectedCountries.join(","), setSearchParams]);

  const updateParams = (nextCountries: string[], nextYears = years, nextSector = sector) => {
    setSearchParams((current) => {
      const next = new URLSearchParams(current);
      next.set("countries", nextCountries.join(","));
      if (nextYears.length) next.set("year", nextYears.join(",")); else next.delete("year");
      if (nextSector) next.set("sector", nextSector); else next.delete("sector");
      return next;
    }, { replace: true });
  };

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    const selected = selectedCountries.map((code) => countryOptions.find((country) => country.code === code)).filter((value): value is NonNullable<typeof value> => Boolean(value));
    Promise.all(selected.map(async (country) => ({
      code: country.code,
      name: country.name,
      data: await fetchUnifiedOverview({ country: country.code, year: years.length ? years : undefined, sector: sector || undefined, currency: "GBP" }),
    }))).then((result) => { if (active) setComparisons(result); })
      .catch(() => { if (active) { setComparisons([]); setError("Comparison data could not be loaded. Please try again."); } })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [selectedCountries.join(","), years.join(","), sector, retryCount]);

  const chartData = useMemo(() => {
    const yearSet = new Set<number>();
    comparisons.forEach(({ data }) => data.yearly.forEach((point) => yearSet.add(point.year)));
    return Array.from(yearSet).sort((a,b) => a-b).map((year) => {
      const point: Record<string, number | null> = { year };
      comparisons.forEach(({ name, data }) => { point[name] = data.yearly.find((entry) => entry.year === year)?.count ?? null; });
      return point;
    });
  }, [comparisons]);
  const sortedRows = comparisons.slice().sort((a,b) => {
    const direction = sort.direction === "asc" ? 1 : -1;
    if (sort.key === "name") return direction * a.name.localeCompare(b.name);
    if (sort.key === "amount") {
      const known = Number(!!b.data.metrics.disclosedAmountCount)-Number(!!a.data.metrics.disclosedAmountCount);
      return known || direction * (a.data.metrics.total - b.data.metrics.total);
    }
    return direction * (a.data.metrics.count - b.data.metrics.count);
  });
  const sortableHeading = (label: string, key: "name" | "count" | "amount") => <button type="button" onClick={() => setSort((current) => ({ key, direction: current.key === key && current.direction === "asc" ? "desc" : "asc" }))} aria-label={`Sort by ${label}`}>{label}{sort.key === key ? (sort.direction === "asc" ? " ↑" : " ↓") : " ↕"}</button>;
  const hrefFor = (country: string) => {
    const params = new URLSearchParams();
    params.set("country", country);
    if (years.length) params.set("year", years.join(","));
    if (sector) params.set("sector", sector);
    return `/fines/actions?${params.toString()}`;
  };

  return <div className="jurisdiction-comparison">
    <header className="jc-hero"><span className="jc-eyebrow">REGULATORY INTELLIGENCE</span><h1>Compare jurisdictions</h1><p>Compare enforcement activity and disclosed fine values across countries. Counts and confirmed monetary penalties are shown separately.</p></header>
    <section className="jc-controls" aria-label="Comparison filters">
      <div><label className="jc-select-label">Jurisdictions ({selectedCountries.length}/{MAX_COUNTRIES})
        <select value="" disabled={selectedCountries.length>=MAX_COUNTRIES} onChange={e=>updateParams([...selectedCountries,e.target.value])}>
          <option disabled value="">{selectedCountries.length>=MAX_COUNTRIES?"Remove a jurisdiction to add another":"Add a jurisdiction"}</option>
          {countryOptions.filter(c=>!selectedCountries.includes(c.code)).map(c=><option key={c.code} value={c.code}>{c.name}</option>)}
        </select></label>
        <div className="jc-chips">{selectedCountries.map(code=>{
          const name = countryOptions.find(c=>c.code===code)?.name;
          return <button key={code} type="button" disabled={selectedCountries.length===1} aria-label={"Remove "+name} onClick={()=>updateParams(selectedCountries.filter(c=>c!==code))}>{name} ×</button>
        })}</div>
      </div>
      <div><label className="jc-select-label">Years
        <select value="" onChange={e=>updateParams(selectedCountries,e.target.value==="all"?[]:[...years,Number(e.target.value)].sort((a,b)=>a-b))}>
          <option disabled value="">{years.length?"Add a year":"All years"}</option>
          {years.length>0 && <option value="all">All years</option>}
          {YEARS.filter(y=>!years.includes(y)).map(y=><option key={y}>{y}</option>)}
        </select></label>
        <div className="jc-chips">{years.map(y=><button key={y} type="button" aria-label={"Remove "+y} onClick={()=>updateParams(selectedCountries,years.filter(v=>v!==y))}>{y} ×</button>)}</div>
      </div>
      <label className="jc-select-label">Sector <select value={sector} onChange={(event) => updateParams(selectedCountries, years, event.target.value)}><option value="">All sectors</option>{SECTOR_GROUPS.map((value) => <option key={value} value={value}>{value}</option>)}</select></label>
    </section>
    <div className="jc-scope" role="status"><strong>Scope</strong><span>{selectedCountries.map((code) => countryOptions.find((country) => country.code === code)?.name).filter(Boolean).join(" · ")}</span><span>{years.length ? years.join(" + ") : "All years"}</span><span>{sector || "All sectors"}</span><button type="button" onClick={() => updateParams(["GB", "SE", "BR"].filter((code) => countryOptions.some((country) => country.code === code)), [], "")}>Reset comparison</button></div>
    <p className="jc-coverage-note">Regulators and reporting periods vary. No matches does not mean no enforcement. Compare the records we track, not enforcement intensity. Broad financial institutions and mixed fintech/payment labels are grouped separately. Unclassified means the original label does not identify a clear sector.</p>
    {loading && <div className="jc-state"><Waiting>Loading jurisdiction comparisons…</Waiting></div>}
    {error && <div className="jc-state jc-state--error" role="alert">{error}<button type="button" onClick={() => setRetryCount(v=>v+1)}>Retry</button></div>}
    {!loading && !error && comparisons.length > 0 && <>
      <section className="jc-cards" aria-label="Jurisdiction summary">{comparisons.map(({ code, name, data }, index) => { const count = data.metrics.count; const priced = data.metrics.disclosedAmountCount ?? 0; return <article className="jc-card" key={code} style={{ "--jc-color": COLORS[index % COLORS.length] } as CSSProperties}><div className="jc-card__name"><span>{name}</span><small>{code}</small></div><strong>{count.toLocaleString("en-GB")}</strong><span className="jc-card__label">{count === 1 ? "action" : "actions"} · {data.metrics.regulatorsInView} {data.metrics.regulatorsInView === 1 ? "regulator" : "regulators"}</span><div className="jc-card__fine"><span>Disclosed fines (GBP)</span><strong>{priced > 0 ? money(data.metrics.total) : "Not available"}</strong><small>{priced > 0 ? `${priced.toLocaleString("en-GB")} with confirmed amounts` : "No confirmed amounts in these records"}</small></div><a href={hrefFor(code)}>Open matching actions <span aria-hidden="true">→</span></a></article>; })}</section>
      {chartData.length > 0 && <section className="jc-panel"><div className="jc-panel__heading"><div><span className="jc-eyebrow">TREND</span><h2>Actions by year</h2></div><span>Gaps indicate no matching records</span></div><div className="jc-chart"><ResponsiveContainer width="100%" height="100%"><LineChart data={chartData} margin={{ top: 12, right: 16, bottom: 4, left: 4 }}><CartesianGrid stroke="#e8edf0" strokeDasharray="3 3"/><XAxis dataKey="year"/><YAxis allowDecimals={false}/><Tooltip/><Legend/>{comparisons.map(({ code, name }, index) => <Line key={code} type="monotone" dataKey={name} name={name} stroke={COLORS[index % COLORS.length]} strokeWidth={2.5} dot={{ r: 3 }} activeDot={{ r: 5 }}/>)}</LineChart></ResponsiveContainer></div></section>}
      <section className="jc-panel"><div className="jc-panel__heading"><div><span className="jc-eyebrow">BREAKDOWN</span><h2>Jurisdiction results</h2></div><span>Sort by country, actions, or fine value</span></div><div className="jc-table-wrap"><table><thead><tr><th>{sortableHeading("Jurisdiction", "name")}</th><th>{sortableHeading("Actions", "count")}</th><th>Actions with disclosed fines</th><th>{sortableHeading("Confirmed fine value (GBP)", "amount")}</th><th></th></tr></thead><tbody>{sortedRows.map(({ code, name, data }) => { const priced = data.metrics.disclosedAmountCount ?? 0; return <tr key={code}><th scope="row">{name}</th><td>{data.metrics.count.toLocaleString("en-GB")}</td><td>{priced.toLocaleString("en-GB")}</td><td>{priced > 0 ? money(data.metrics.total) : "Not available"}</td><td><a href={hrefFor(code)}>View actions</a></td></tr>; })}</tbody></table></div><p className="jc-method-note">“Not available” means this scope has no confirmed disclosed monetary amounts; it is not a zero-value fine total.</p></section>
    </>}
  </div>;
}
