import { Globe2 } from "lucide-react";
import type { OriginReport, Tally } from "../../server/services/visitOrigins.js";
import { countryLabel } from "../utils/countryLabel.js";
import "../styles/ops-origins.css";

const count = (value: number) => value.toLocaleString("en-GB");
const visits = (value: number) => `${count(value)} ${value === 1 ? "visit" : "visits"}`;
const date = (value: string) => new Date(`${value}T12:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
const sentence = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
const page = (path: string) => (path === "/" ? "Home page" : path);

function Tallies({ title, items, label = (name) => name }: { title: string; items: Tally[]; label?: (name: string) => string }) {
  if (!items.length) return null;
  return <div><h4>{title}</h4><ol>{items.map((item) => <li key={item.name}><span>{label(item.name)}</span><strong>{count(item.visits)}</strong></li>)}</ol></div>;
}

/** Country, source and journey of each visit that could be a person. `null` means it could not be read, which is not the same as none. */
export function OpsOrigins({ report }: { report?: OriginReport | null }) {
  if (!report || !report.since) return (
    <section className="ops-grid ops-origins"><article className="ops-panel">
      <header><div><span>Visits</span><h2>Where people come from</h2></div><Globe2 /></header>
      <div className="ops-empty"><Globe2 />{report ? "Nothing yet. It fills up as people visit." : "The visits could not be read."}</div>
    </article></section>
  );
  const most = report.countries[0]?.visits || 1, share = (value: number) => `${report.visits ? Math.round((value / report.visits) * 100) : 0}%`;
  const known = report.countries.filter((country) => country.code).length;
  return (
    <section className="ops-grid ops-origins">
      <article className="ops-panel">
        <header><div><span>{visits(report.visits)} that could be people, since {date(report.since)}</span><h2>Where people come from</h2></div><Globe2 /></header>
        <div className="ops-origins__tiles">
          <div className="ops-metric"><span>Visits</span><strong>{count(report.visits)}</strong><small>One person on one day</small></div>
          <div className="ops-metric"><span>Countries</span><strong>{count(known)}</strong><small>{report.countries[0]?.code ? `Most from ${countryLabel(report.countries[0].code)}` : ""}</small></div>
          <div className="ops-metric"><span>Pages in a visit</span><strong>{(report.views / (report.visits || 1)).toFixed(1)}</strong><small>On average</small></div>
          <div className="ops-metric"><span>Opened or downloaded</span><strong>{share(report.used)}</strong><small>{visits(report.used)} opened evidence or took a file</small></div>
        </div>
        <div className="ops-origins__detail">
          <div>
            <h3>Countries</h3>
            <p className="ops-origins__hint">Open a country to see its towns, how people arrived and what they read.</p>
            {report.countries.map((country) => (
              <details key={country.code || "none"} className="ops-origins__country">
                <summary><span>{countryLabel(country.code)}</span><i><b style={{ width: `${(country.visits / most) * 100}%` }} /></i><strong>{count(country.visits)}</strong></summary>
                <p>{visits(country.visits)}, {count(country.views)} {country.views === 1 ? "page" : "pages"}, {count(country.used)} opened evidence or took a file</p>
                <div className="ops-origins__more">
                  <Tallies title="Towns" items={country.places} />
                  <Tallies title="How they arrived" items={country.sources} />
                  <Tallies title="What they read" items={country.pages} label={page} />
                </div>
              </details>
            ))}
          </div>
          <div className="ops-origins__side">
            <div><h3>How they arrived</h3><div className="ops-table-wrap"><table>
              <thead><tr><th>From</th><th>Type</th><th>Visits</th><th>Opened or downloaded</th></tr></thead>
              <tbody>{report.sources.map((source) => <tr key={source.name}><td>{source.name}</td><td>{source.kind}</td><td><strong>{count(source.visits)}</strong></td><td>{count(source.used)}</td></tr>)}</tbody>
            </table></div></div>
            <Tallies title="First page they saw" items={report.first} label={page} />
            <Tallies title="Device" items={report.devices} label={sentence} />
          </div>
        </div>
        {report.longest.length ? <>
          <h3 className="ops-origins__visits">Most active visits</h3>
          <div className="ops-table-wrap ops-origins__journeys"><table>
            <thead><tr><th>Day</th><th>Country</th><th>Arrived from</th><th>Time</th><th>Pages, in order</th><th>What they did</th></tr></thead>
            <tbody>{report.longest.map((visit, i) => (
              <tr key={`${visit.day}-${i}`}>
                <td>{date(visit.day)}</td><td>{countryLabel(visit.country)}</td><td>{visit.source}</td>
                <td>{visit.minutes ? `${count(visit.minutes)} min` : "Under a minute"}</td>
                <td className="ops-origins__path">{visit.pages.map(page).join(" \u2192 ")}</td><td>{sentence(visit.did.join(", ")) || "Read only"}</td>
              </tr>
            ))}</tbody>
          </table></div>
        </> : null}
        <p className="ops-origins__note">
          Country and town come from the network a visit uses, so a work network or VPN can show the wrong place. A town is named once two people visit from it on one day. Someone who returns on another day counts as a new visit, and colleagues on one office network can count as one.
          {report.hidden ? ` ${count(report.hidden)} more page ${report.hidden === 1 ? "view is" : "views are"} left out here because the browser asked not to be followed.` : ""} Your own visits are left out on any day you open this page in the same browser.
        </p>
      </article>
    </section>
  );
}
