/** Pictures for "AML limits by country". Every limit carries its official source in src/data/papers/thresholds.ts. */
import { useState } from "react";
import { COUNTRIES } from "../../../data/countries.js";
import retention from "../../../data/papers/retention.json" with { type: "json" };
import { DATES_2027, EU_CHANGES, inPounds, LIMIT_ROWS, LIMITS, RATE_DATE, STAGE_SHARES, type LimitKey } from "../../../data/papers/thresholds.js";
import { Bars, Exhibit, FigureTable } from "../charts.js";
import type { PaperFigures } from "./index.js";

const NAMES = new Map(COUNTRIES.map((country) => [country.iso2, country.name]));
const YEARS = Object.entries(retention.years as Record<string, number>).map(([iso2, years]) => ({ name: NAMES.get(iso2) ?? iso2, years })).sort((a, b) => b.years - a.years || a.name.localeCompare(b.name));

function RetentionMap() {
  const title = "Minimum years to keep customer and payment records";
  return (
    <Exhibit wide title={title}
      chart={<>
        <img className="pf-bare-map" src="/papers/retention-map.svg" width={1000} height={490} loading="lazy" decoding="async" alt="World map of record-keeping periods. Most of South America, Mexico, Spain, Italy, China, Saudi Arabia and much of West Africa are dark green, meaning ten years or more." />
        <p className="pf-legend"><span><i className="pf-key pf-key--y5" />5 years</span><span><i className="pf-key pf-key--y6" />6 to 8 years</span><span><i className="pf-key pf-key--y10" />10 years or more</span><span><i className="pf-key pf-key--none" />No number found, or not covered</span></p>
      </>}
      table={<FigureTable caption={title} head={["Country", "Years"]} rows={YEARS.map((row) => [row.name, String(row.years)])} />}>
      <p className="ap-exhibit__lead">Check the longest period in your group, then check what must be deleted.</p>
      <p>The longest periods in our database are Botswana at 20 years and El Salvador at 15.</p>
    </Exhibit>
  );
}

function OneOffLimits() {
  const title = "One-off payment that triggers a customer check";
  const rows = LIMITS.filter((row) => row.check).map((row) => ({ ...row, pounds: inPounds(row.check!.amount, row.check!.currency) })).sort((a, b) => a.pounds - b.pounds);
  return (
    <Exhibit wide title={title}
      chart={<Bars chart={{ title, reading: "", bars: rows.map((row) => ({ label: row.name, value: row.pounds, text: row.check!.text })) }} />}
      table={<FigureTable caption={title} head={["Country", "Limit in law", "About, in pounds"]} rows={rows.map((row) => [row.name, row.check!.text, `£${(Math.round(row.pounds / 10) * 10).toLocaleString("en-GB")}`])} />}>
      <p className="ap-exhibit__lead">The bars show each limit in pounds, so you can compare them. The labels show the amount in the law itself.</p>
      <p>These are the general limits. Lower ones apply to some kinds of payment and business, and a firm must check any customer it suspects, whatever the amount.</p>
      <p>Converted at the European Central Bank's rates for {RATE_DATE}.</p>
    </Exhibit>
  );
}

function Picker({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  return <label>{label}<select value={value} onChange={(event) => onChange(event.target.value)}>{LIMITS.map((row) => <option key={row.iso2} value={row.iso2}>{row.name}</option>)}</select></label>;
}

function Compare() {
  const [pair, setPair] = useState(["GB", "US"]);
  const chosen = pair.map((code) => LIMITS.find((row) => row.iso2 === code)!);
  return (
    <figure className="pf-lookup">
      <div className="pf-lookup__head">
        <h3>Compare two countries</h3>
        <div className="pf-pickers"><Picker label="First country" value={pair[0]} onChange={(code) => setPair([code, pair[1]])} /><Picker label="Second country" value={pair[1]} onChange={(code) => setPair([pair[0], code])} /></div>
      </div>
      <div className="pf-compare" aria-live="polite">
        {(Object.keys(LIMIT_ROWS) as LimitKey[]).map((key) => (
          <div key={key}><h4>{LIMIT_ROWS[key]}</h4>{chosen.map((row, index) => <p key={index}><span>{row.name}</span>{row.facts[key]}</p>)}</div>
        ))}
      </div>
      <figcaption>
        <details className="ap-figures"><summary>See all {LIMITS.length} countries and the official sources</summary>
          <FigureTable caption="The main limits, by country" head={["Country", ...Object.values(LIMIT_ROWS)]} rows={LIMITS.map((row) => [row.name, ...(Object.keys(LIMIT_ROWS) as LimitKey[]).map((key) => row.facts[key])])} />
          <ul className="pf-sources">{LIMITS.map((row) => <li key={row.iso2}><strong>{row.name}:</strong> {row.sources.map((source, index) => <span key={source.href}>{index > 0 && ", "}<a href={source.href} target="_blank" rel="noopener noreferrer">{source.label}</a></span>)}</li>)}</ul>
        </details>
      </figcaption>
    </figure>
  );
}

function EuChanges() {
  return (
    <div className="pf-eu">
      <FigureTable caption="European Union: now, and from 10 July 2027" head={["Rule", "Now", "From 10 July 2027"]} rows={EU_CHANGES.map((row) => [row.rule, row.now, row.next])} />
    </div>
  );
}

function Dates() {
  return <ol className="pf-dates">{DATES_2027.map((item) => <li key={item.iso + item.place}><time dateTime={item.iso}>{item.day}</time><strong>{item.place}</strong><p>{item.what}</p>{item.href && <a href={item.href} target="_blank" rel="noopener noreferrer">Official text</a>}</li>)}</ol>;
}

function Stages() {
  const title = "Where the rules fall in a customer's life";
  return (
    <Exhibit title={title} chart={<Bars chart={{ title, reading: "", bars: STAGE_SHARES.map((row) => ({ label: row.label, value: row.share, text: `${row.share}%`, strong: row.label === "Ongoing checks" })) }} />}
      table={<FigureTable caption={title} head={["Stage", "Typical share of rules"]} rows={STAGE_SHARES.map((row) => [row.label, `${row.share}%`])} />}>
      <p className="ap-exhibit__lead">In a typical country, more rules cover ongoing checks than taking on a customer.</p>
      <p>This counts rules, not work. It covers the 60 countries where we have sorted at least 50 rules by stage.</p>
    </Exhibit>
  );
}

export const RULES_FIGURES: PaperFigures = {
  "One-off payments: the limits are far apart": OneOffLimits,
  "Compare the main limits": Compare,
  "Records: 42 countries ask for ten years or more": RetentionMap,
  "The EU's limits change on 10 July 2027": EuChanges,
  "Dates to plan for in 2027": Dates,
  "Most rules apply after the customer is on board": Stages,
};
