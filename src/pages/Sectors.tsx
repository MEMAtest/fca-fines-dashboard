import { useEffect, useRef, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { fetchIndustries, fetchIndustry } from "../api.js";
import { EvidenceTrigger } from "../components/EvidenceTrigger.js";
import { Waiting } from "../components/Waiting.js";
import { countrySlug, getCountryByIso2 } from "../data/countries.js";
import {
  basisLine, cases, casesHref, coverageLine, INDUSTRIES_HEADING, INDUSTRIES_INTRO, INDUSTRIES_PATH, INDUSTRIES_TITLE,
  industryFromSlug, industryHeading, industryIntro, industryPath, industryTitle, percent, READ_IT, READ_IT_HEADING, recentYears, yearsText,
} from "../data/industries.js";
import { transformUnifiedRecord } from "../hooks/useUnifiedData.js";
import { useSEO } from "../hooks/useSEO.js";
import { buildFineRecordEvidence } from "../utils/evidenceCase.js";
import { displayPartyName } from "../utils/firmName.js";
import { formatWorkspaceAmount as money } from "../utils/workspaceAnalytics.js";
import { NotFound } from "./NotFound.js";
import "../styles/about.css";
import "../styles/industries.css";

const FIRST = 10;

/** Loads again whenever `key` changes, and ignores an answer that arrives too late. */
function useLoad<T>(key: string, load: () => Promise<T>) {
  const [state, setState] = useState<{ data: T | null; failed: boolean; loading: boolean }>({ data: null, failed: false, loading: true });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let current = true;
    setState((was) => ({ data: was.data, failed: false, loading: true }));
    load().then((data) => current && setState({ data, failed: false, loading: false }), () => current && setState({ data: null, failed: true, loading: false }));
    return () => { current = false; };
  }, [key, attempt]);
  // Until the new figures arrive the old ones stay on screen, marked as updating.
  return { data: state.data, busy: state.loading, failed: state.failed, retry: () => setAttempt((value) => value + 1) };
}

function Failed({ retry }: { retry: () => void }) {
  return <p role="alert">These figures didn’t load. <button type="button" className="industries__more" onClick={retry}>Try again</button></p>;
}

function Period({ all, onChange }: { all: boolean; onChange: (all: boolean) => void }) {
  return (
    <div role="group" aria-label="Which years to count">
      <button type="button" aria-pressed={!all} onClick={() => onChange(false)}>{yearsText(recentYears())}</button>
      <button type="button" aria-pressed={all} onClick={() => onChange(true)}>All years</button>
    </div>
  );
}

function useChoices() {
  const [params, setParams] = useSearchParams();
  const set = (key: string, value: string | null) => setParams((was) => {
    const next = new URLSearchParams(was);
    if (value) next.set(key, value); else next.delete(key);
    return next;
  }, { replace: true, preventScrollReset: true });
  return { all: params.get("years") === "all", country: /^[A-Za-z]{2}$/.test(params.get("country") ?? "") ? params.get("country")!.toUpperCase() : null, set };
}

/** Keeps the reader's country and period when they move between pages. */
const choices = (country: string | null, all: boolean) => {
  const query = new URLSearchParams({ ...(country && { country }), ...(all && { years: "all" }) }).toString();
  return query && `?${query}`;
};

function ReadIt() {
  return (
    <section className="industries__panel" aria-labelledby="industries-read">
      <h2 id="industries-read">{READ_IT_HEADING}</h2>
      {READ_IT.map((line) => <p key={line}>{line}</p>)}
    </section>
  );
}

export function Sectors() {
  useSEO({ title: INDUSTRIES_TITLE, description: INDUSTRIES_INTRO, canonicalPath: INDUSTRIES_PATH });
  const { all, country, set } = useChoices();
  const { data, busy, failed, retry } = useLoad(`${country}|${all}`, () => fetchIndustries({ country, all }));
  // Headings and links describe the figures on screen, not a choice still loading.
  const shown = data?.country ?? null;
  const place = data?.countries.find((item) => item.code === shown)?.name ?? null;
  const [open, setOpen] = useState(false);
  const body = useRef<HTMLTableSectionElement>(null);
  const rows = data?.rows ?? [];
  const visible = open || rows.length <= FIRST + 3 ? rows : rows.slice(0, FIRST);
  return (
    <div className="about-page industries">
      <section className="about-hero"><div className="about-hero__grid"><div className="about-hero__content">
        <p className="about-eyebrow">Enforcement</p>
        <h1>{INDUSTRIES_HEADING}</h1>
        <p>{INDUSTRIES_INTRO}</p>
      </div></div></section>
      <div className="industries__body">
        <div className="industries__filters">
          <label>Country <select value={country ?? ""} onChange={(event) => set("country", event.target.value || null)}>
            <option value="">All countries</option>
            {data?.countries.map((item) => <option key={item.code} value={item.code}>{item.name}</option>)}
          </select></label>
          <Period all={all} onChange={(value) => set("years", value ? "all" : null)} />
        </div>
        {failed ? <Failed retry={retry} /> : !data ? <Waiting rows={8}>Counting cases…</Waiting> : !rows.length ? <p role="status">{data.cases ? `We hold ${cases(data.cases)} for ${place ?? "this country"}, but none with a known industry.` : `We hold no cases for ${place ?? "that country"}, ${yearsText(data.years)}.`}</p> : (
          <div className={busy ? "is-busy" : undefined} aria-busy={busy}>
            <h2>{place ?? "All countries"}, {yearsText(data.years)}{busy && <span role="status"> Updating…</span>}</h2>
            <table>
              <thead><tr><th scope="col">Industry</th><th scope="col" className="is-number">Cases</th><th scope="col" className="is-number">Total amount</th><th scope="col">{shown ? "Regulators" : "Where most cases are"}</th><th scope="col">Main reason recorded</th></tr></thead>
              <tbody ref={body}>
                {visible.map((row) => (
                  <tr key={row.industry}>
                    <th scope="row"><Link to={`${industryPath(row.industry)}${choices(shown, !data.years)}`}>{row.industry}</Link></th>
                    <td data-label="Cases" className="is-number"><Link to={casesHref(row.industry, { country: shown, years: data.years })}>{row.cases.toLocaleString("en-GB")}</Link></td>
                    <td data-label="Total amount" className="is-number">{row.priced ? money(row.amount) : "None published"}</td>
                    <td data-label={shown ? "Regulators" : "Where"}>{shown ? row.regulators.map((item) => item.code).join(", ") : row.countries.map((item) => `${item.name} ${percent(item.cases, row.cases)}`).join(", ")}</td>
                    <td data-label="Reason">{row.reason ?? "Not recorded"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {visible.length < rows.length && <button type="button" className="industries__more" onClick={() => {
              setOpen(true);
              // The button goes away, so the keyboard moves to the first industry it added.
              window.setTimeout(() => body.current?.querySelectorAll<HTMLElement>("th a")[FIRST]?.focus());
            }}>Show all {rows.length} industries</button>}
            <p role="status">{coverageLine(data)} {basisLine(data.basis)}</p>
          </div>
        )}
      </div>
      <ReadIt />
    </div>
  );
}

function Industry({ industry }: { industry: string }) {
  useSEO({ title: industryTitle(industry), description: industryIntro(industry), canonicalPath: industryPath(industry) });
  const { all, country, set } = useChoices();
  const { data, busy, failed, retry } = useLoad(`${industry}|${country}|${all}`, () => fetchIndustry(industry, { country, all }));
  const shown = data?.country ?? null;
  const place = shown ? getCountryByIso2(shown)?.name ?? data?.countries[0]?.name ?? null : null;
  const [open, setOpen] = useState(false);
  const body = useRef<HTMLTableSectionElement>(null);
  const visible = !data ? [] : open || data.countries.length <= FIRST + 3 ? data.countries : data.countries.slice(0, FIRST);
  return (
    <div className="about-page industries">
      <section className="about-hero"><div className="about-hero__grid"><div className="about-hero__content">
        <p className="about-eyebrow"><Link to={`${INDUSTRIES_PATH}${choices(country, all)}`}>All industries</Link></p>
        <h1>{industryHeading(industry)}</h1>
        <p>{industryIntro(industry)}</p>
      </div></div></section>
      <div className="industries__body">
        <div className="industries__filters">
          <Period all={all} onChange={(value) => set("years", value ? "all" : null)} />
          {country && <button type="button" onClick={() => set("country", null)}>See every country</button>}
        </div>
        {failed ? <Failed retry={retry} /> : !data ? <Waiting rows={8}>Counting cases…</Waiting> : !data.cases ? <p role="status">We hold no cases for {shown ? `${place ?? "that country"}, ` : ""}{yearsText(data.years)}.</p> : (
          <div className={busy ? "is-busy" : undefined} aria-busy={busy}>
            {shown && <h2>{place}, {yearsText(data.years)}{busy && <span role="status"> Updating…</span>}</h2>}
            <dl className="industries__facts">
              <div><dt>Cases</dt><dd><Link to={casesHref(industry, { country: shown, years: data.years })}>{data.cases.toLocaleString("en-GB")}</Link></dd></div>
              <div><dt>With an amount</dt><dd>{data.priced.toLocaleString("en-GB")}</dd></div>
              <div><dt>Total amount</dt><dd>{data.priced ? money(data.amount) : "None published"}</dd></div>
              {data.median !== null && <div><dt>Typical amount (median)</dt><dd>{money(data.median)}</dd></div>}
            </dl>
            {!shown && <>
            <h2>Where, {yearsText(data.years)}{busy && <span role="status"> Updating…</span>}</h2>
            <table>
              <thead><tr><th scope="col">Country</th><th scope="col" className="is-number">Cases</th><th scope="col" className="is-number">Total amount</th><th scope="col" className="is-number">Largest</th><th scope="col">Main reason recorded</th></tr></thead>
              <tbody ref={body}>
                {visible.map((row) => {
                  const page = getCountryByIso2(row.code);
                  return (
                    <tr key={row.code}>
                      <th scope="row">{page ? <Link to={`/countries/${countrySlug(page)}`}>{row.name}</Link> : row.name}</th>
                      <td data-label="Cases" className="is-number"><Link to={casesHref(industry, { country: row.code, years: data.years })} aria-label={`${cases(row.cases)} in ${row.name}`}>{row.cases.toLocaleString("en-GB")}</Link></td>
                      <td data-label="Total amount" className="is-number">{row.priced ? money(row.amount) : "None published"}</td>
                      <td data-label="Largest" className="is-number">{row.priced ? money(row.largest) : "–"}</td>
                      <td data-label="Reason">{row.reason ?? "Not recorded"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {visible.length < data.countries.length && <button type="button" className="industries__more" onClick={() => {
              setOpen(true);
              window.setTimeout(() => body.current?.querySelectorAll<HTMLElement>("tr")[FIRST]?.querySelector("a")?.focus());
            }}>Show all {data.countries.length} countries</button>}
            </>}
            {data.reasons.length > 0 && <>
              <h2>What cases are about</h2>
              <ul className="industries__reasons">
                {data.reasons.map((reason) => <li key={reason.label}><Link to={casesHref(industry, { country: shown, reason: reason.label, years: data.years })}>{reason.label}</Link> <span>{cases(reason.cases)}</span></li>)}
              </ul>
              <p>We hold a reason for {percent(data.withReason, data.cases)} of these cases. A case can have more than one.</p>
            </>}
            {data.largest.length > 0 && <>
              <h2>Largest amounts</h2>
              <ol className="industries__largest">
                {data.largest.map((record) => (
                  <li key={record.id}>
                    <EvidenceTrigger evidence={buildFineRecordEvidence(transformUnifiedRecord(record, "GBP"), "sector_hub")}>{displayPartyName(record.firm_individual, record.firm_category, record.breach_type).name}</EvidenceTrigger>
                    <span>{record.regulator}, {record.year_issued}</span>
                    <b>{money(Number(record.amount_gbp))}</b>
                  </li>
                ))}
              </ol>
            </>}
            <p>{basisLine(data.basis)}</p>
          </div>
        )}
      </div>
      <ReadIt />
    </div>
  );
}

export function SectorHub() {
  const { slug } = useParams();
  const industry = industryFromSlug(slug);
  return industry ? <Industry key={industry} industry={industry} /> : <NotFound />;
}
