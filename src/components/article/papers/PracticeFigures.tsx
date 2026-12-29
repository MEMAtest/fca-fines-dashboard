/** Pictures for "Strong AML laws, weak practice". Plain HTML, so the built page carries every figure. */
import { useState } from "react";
import { Link } from "react-router-dom";
import { COUNTRIES, countrySlug } from "../../../data/countries.js";
import { goodMarks, GOOD_MARK_SPREAD, HUB_ROWS, MARK_NAMES, monthYear, OLDER, OUTCOME_COUNTS, outcomeName, PRACTICE_ROWS, type Mark } from "../../../data/papers/practice.js";
import { Bars, Exhibit, FigureTable } from "../charts.js";
import { MapFigure } from "./MapFigure.js";

const SHARES = [["Under a quarter", "p0"], ["A quarter to a half", "p1"], ["Half to three quarters", "p2"], ["Three quarters or more", "p3"], ["No report", "none"]] as const;

export function TwoMaps() {
  return (
    <figure className="pf-maps">
      <div>
        <MapFigure src="/papers/law-map.svg" title="On paper" note="Share of FATF's written rules met" alt="World map of written rules. Most countries are dark green, meaning they meet three quarters or more of the rules." />
        <MapFigure src="/papers/practice-map.svg" title="In practice" note="Share of FATF's practice tests with a good mark" alt="World map of practice. Most of Africa, South America and the Middle East is orange, meaning good marks on under a quarter of the tests." />
      </div>
      <p className="pf-legend">{SHARES.map(([label, key]) => <span key={key}><i className={`pf-key pf-key--${key}`} />{label}</span>)}</p>
      <figcaption>
        The same countries, measured twice. A good mark in practice means High or Substantial, FATF's top two of four. Dots are places too small to see.
        <details className="ap-figures"><summary>See every country</summary>
          <FigureTable caption="FATF marks by country" head={["Country", "Written rules met", "Good marks in practice", "Report published", "Rules last re-marked"]} rows={PRACTICE_ROWS.map((row) => [row.name, `${row.law} of ${row.rules}`, `${goodMarks(row)} of 11`, monthYear(row.assessed), row.rated > row.assessed ? monthYear(row.rated) : "Not since"])} />
        </details>
      </figcaption>
    </figure>
  );
}

export function MarkSpread() {
  const none = GOOD_MARK_SPREAD[0];
  const groups: Array<[string, number]> = [["No good marks", none], ["1 to 3 of 11", GOOD_MARK_SPREAD.slice(1, 4).reduce((a, b) => a + b)], ["4 to 6 of 11", GOOD_MARK_SPREAD.slice(4, 7).reduce((a, b) => a + b)], ["7 to 9 of 11", GOOD_MARK_SPREAD.slice(7, 10).reduce((a, b) => a + b)], ["10 or 11 of 11", GOOD_MARK_SPREAD.slice(10).reduce((a, b) => a + b)]];
  const title = "Number of countries, by good marks in practice";
  return (
    <Exhibit title={title} chart={<Bars chart={{ title, reading: "", bars: groups.map(([label, value]) => ({ label, value, text: String(value), strong: label === "No good marks" })) }} />}
      table={<FigureTable caption={title} head={["Good marks", "Countries"]} rows={GOOD_MARK_SPREAD.map((count, good) => [String(good), String(count)])} />}>
      <p className="ap-exhibit__lead">{none} of {PRACTICE_ROWS.length} countries did not get a single good mark.</p>
      <p>That is not the same as doing nothing. Many of their marks are Moderate, which means the system partly works and needs major improvements.</p>
    </Exhibit>
  );
}

const ORDER: Mark[] = ["H", "S", "M", "L"];
export function OutcomeMarks() {
  const title = "Marks for each practice test";
  return (
    <Exhibit wide title={title}
      chart={<div className="pf-stack">
        <p className="pf-legend" aria-hidden="true">{ORDER.map((mark) => <span key={mark}><i className={`pf-key pf-mark--${mark}`} />{MARK_NAMES[mark]}</span>)}</p>
        <ul>{OUTCOME_COUNTS.map((row) => (
          <li key={row.name}>
            <span>{row.name}</span>
            <div role="img" aria-label={ORDER.map((mark) => `${MARK_NAMES[mark]} ${row[mark]}`).join(", ")}>{ORDER.map((mark) => row[mark] > 0 && <i key={mark} className={`pf-mark--${mark}`} style={{ flexGrow: row[mark] }} />)}</div>
            <strong>{row.H + row.S}</strong>
          </li>
        ))}</ul>
        <p className="pf-note">The number on the right is how many of {OLDER.length} countries got a good mark.</p>
      </div>}
      table={<FigureTable caption={`${title}, ${OLDER.length} countries reviewed under the 2013 method`} head={["Test", ...ORDER.map((mark) => MARK_NAMES[mark])]} rows={OUTCOME_COUNTS.map((row) => [row.name, ...ORDER.map((mark) => String(row[mark]))])} />}>
      <p className="ap-exhibit__lead">Only {OUTCOME_COUNTS[OUTCOME_COUNTS.length - 1].H + OUTCOME_COUNTS[OUTCOME_COUNTS.length - 1].S} of {OLDER.length} countries got a good mark for how firms carry out their own checks and reports.</p>
      <p>Countries do best at helping each other. They do worst where firms, supervisors and prosecutors have to act.</p>
      <p>This chart leaves out the {PRACTICE_ROWS.length - OLDER.length} countries reviewed under FATF's newer method, because it changed what two of the tests cover.</p>
    </Exhibit>
  );
}

const START = 2014, END = 2027;
const at = (iso: string) => ({ left: `${(((Number(iso.slice(0, 4)) + (Number(iso.slice(5)) - 0.5) / 12) - START) / (END - START)) * 100}%` });
export function ReviewAges() {
  const title = "When each score was set";
  return (
    <Exhibit wide title={title}
      chart={<div className="pf-ages">
        <p className="pf-legend" aria-hidden="true"><span><i className="pf-key pf-key--review" />Full report published</span><span><i className="pf-key pf-key--law" />Written rules last re-marked</span></p>
        <ul>{HUB_ROWS.map((row) => {
          const later = row.rated > row.assessed;
          return (
            <li key={row.iso2}>
              <span>{row.name}</span>
              <div role="img" aria-label={`Full report published ${monthYear(row.assessed)}${later ? `, rules re-marked ${monthYear(row.rated)}` : ""}`}>
                {later && <b style={{ left: at(row.assessed).left, right: `calc(100% - ${at(row.rated).left})` }} />}
                {later && <i className="pf-key--law" style={at(row.rated)} />}
                <i className="pf-key--review" style={at(row.assessed)} />
              </div>
              <strong>{goodMarks(row)}<small> of 11</small></strong>
            </li>
          );
        })}</ul>
        <p className="pf-axis" aria-hidden="true">{[2015, 2018, 2021, 2024, 2027].map((year) => <span key={year} style={{ left: `${((year - START) / (END - START)) * 100}%` }}>{year}</span>)}</p>
      </div>}
      table={<FigureTable caption={title} head={["Country", "Full report published", "Rules last re-marked", "Good marks in practice", "Rules met"]} rows={HUB_ROWS.map((row) => [row.name, monthYear(row.assessed), row.rated > row.assessed ? monthYear(row.rated) : "Not since", `${goodMarks(row)} of 11`, `${row.law} of ${row.rules}`])} />}>
      <p className="ap-exhibit__lead">Spain's 10 good marks come from a report published in 2014. The United Arab Emirates' one good mark comes from 2020.</p>
      <p>A line joins the full report to the latest re-mark of the written rules. The practice marks normally did not change in that time.</p>
    </Exhibit>
  );
}

export function CountryLookup() {
  const [code, setCode] = useState("AE");
  const row = PRACTICE_ROWS.find((item) => item.iso2 === code)!;
  const country = COUNTRIES.find((item) => item.iso2 === code);
  return (
    <figure className="pf-lookup">
      <div className="pf-lookup__head">
        <h3>Look up a country</h3>
        <label>Country<select value={code} onChange={(event) => setCode(event.target.value)}>{PRACTICE_ROWS.map((item) => <option key={item.iso2} value={item.iso2}>{item.name}</option>)}</select></label>
      </div>
      <div className="pf-lookup__body" aria-live="polite">
        <div>
          <p><strong>{row.law} of {row.rules}</strong> written rules met</p>
          <div className="pf-cells" aria-hidden="true">{Array.from({ length: row.rules }, (_, index) => <i key={index} className={index < row.law ? "is-met" : undefined} />)}</div>
          <p className="pf-note">{row.rated > row.assessed ? `Last re-marked ${monthYear(row.rated)}` : `Marked ${monthYear(row.assessed)}`}</p>
          {country && <Link to={`/countries/${countrySlug(country)}`}>{row.name}: full country rating</Link>}
        </div>
        <div>
          <p><strong>{goodMarks(row)} of 11</strong> good marks in practice</p>
          <ul className="pf-tiles">{[...row.marks].map((mark, index) => <li key={index} className={`pf-mark--${mark}`}><span>{outcomeName(index, row.method)}</span><strong>{MARK_NAMES[mark as Mark]}</strong></li>)}</ul>
          <p className="pf-note">Report published {monthYear(row.assessed)}, FATF {row.method} method</p>
        </div>
      </div>
    </figure>
  );
}
