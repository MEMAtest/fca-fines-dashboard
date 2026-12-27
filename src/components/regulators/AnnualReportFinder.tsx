import { useState } from "react";
import { Link } from "react-router-dom";
import { LIVE_REGULATOR_NAV_ITEMS } from "../../data/regulatorCoverage.js";
import { isFcaFinesYearSlug } from "../../data/topicClusters.js";

const countries = [...new Map(LIVE_REGULATOR_NAV_ITEMS.map(r => [r.countryCode, r.country])).entries()]
  .sort((a, b) => a[1].localeCompare(b[1]));

export function AnnualReportFinder() {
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
