import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { Check, Copy, Plus, X } from "lucide-react";
import { Link } from "react-router-dom";
import { pageCountries } from "../data/countryView.js";
import { LEVEL_LABELS, LINK_TYPES, MAX_LINKS, runCustomerCheck, type CheckedLink, type CustomerCheckResult, type LinkType } from "../data/customerCheck.js";
import {
  CUSTOMER_CHECK_API_HEADING, CUSTOMER_CHECK_API_INTRO, CUSTOMER_CHECK_DESCRIPTION, CUSTOMER_CHECK_EXAMPLES, CUSTOMER_CHECK_HEADING,
  CUSTOMER_CHECK_INTRO, CUSTOMER_CHECK_PATH, CUSTOMER_CHECK_PRIVACY, CUSTOMER_CHECK_RULES, CUSTOMER_CHECK_TITLE,
} from "../data/customerCheckPage.js";
import { PLACE_NAMES, PLACES, type Place } from "../data/operatingRules.js";
import { sanctionsCheckedLabel as dateInWords } from "../data/countrySanctionsStatement.js";
import { useSEO } from "../hooks/useSEO.js";
import "../styles/about.css";
import "../styles/customer-check.css";

interface Row { id: number; type: LinkType; country: string }
const TYPES = Object.entries(LINK_TYPES) as Array<[LinkType, (typeof LINK_TYPES)[LinkType]]>;
const START: Row[] = [
  { id: 1, type: "incorporation", country: "" },
  { id: 2, type: "owner_residence", country: "" },
  { id: 3, type: "source_of_funds", country: "" },
];
const EXAMPLE: Row[] = [
  { id: 1, type: "incorporation", country: "GB" },
  { id: 2, type: "owner_residence", country: "FR" },
  { id: 3, type: "source_of_funds", country: "PA" },
];

// Kept in memory only, so Back from a country report returns to the same check. A reload clears it.
let kept: { rows: Row[]; result: CustomerCheckResult | null; place: Place | null } = { rows: START, result: null, place: null };

function flags(link: CheckedLink): string {
  return [
    link.fatf === "black-list" && "FATF black list", link.fatf === "grey-list" && "FATF grey list",
    link.euHighRiskList && "EU high-risk list", link.provisional && "Provisional score", !link.setsLevel && "Doesn’t set the level",
  ].filter(Boolean).join(" · ");
}

function Result({ result }: { result: CustomerCheckResult }) {
  return (
    <>
      <div className={`customer-check__level customer-check__level--${result.level ?? "none"}`}>
        <h2 id="customer-check-result" tabIndex={-1}>{result.level ? LEVEL_LABELS[result.level] : "No overall level"}</h2>
        <p>{result.nextStep}</p>
      </div>
      <h3>Why</h3>
      <ul>{result.reasons.map((reason) => <li key={reason}>{reason}</li>)}</ul>
      {result.rules && <><h3>What {result.rules.place} law requires because of the country</h3><ul>{result.rules.summary.map((line) => <li key={line}>{line}</li>)}</ul></>}
      {result.checks.length > 0 && <><h3>What to check</h3><ul>{result.checks.map((check) => <li key={check}>{check}</li>)}</ul></>}
      <h3>Countries checked</h3>
      <ul className="customer-check__links">
        {result.links.map((link) => (
          <li key={`${link.type}-${link.country.iso2}`}>
            <span><Link to={new URL(link.country.profileUrl).pathname}>{link.country.name}</Link><small>{link.label}{flags(link) && ` · ${flags(link)}`}</small></span>
            <b>{link.score === null ? "No score" : `${link.score.toFixed(1)} / 10`}</b>
          </li>
        ))}
      </ul>
      <details>
        <summary>Sources ({result.sources.length})</summary>
        <ul>{result.sources.map((source) => <li key={`${source.name}-${source.url}`}><a href={source.url} target="_blank" rel="noreferrer">{source.name}</a>{source.checkedAt && `, checked ${dateInWords(source.checkedAt)}`}</li>)}</ul>
      </details>
      <p className="customer-check__limits">{result.limits}</p>
    </>
  );
}

export function CustomerCheck() {
  useSEO({ title: CUSTOMER_CHECK_TITLE, description: CUSTOMER_CHECK_DESCRIPTION, canonicalPath: CUSTOMER_CHECK_PATH });
  const countries = useMemo(() => pageCountries().map(({ iso2, name }) => ({ iso2, name })).sort((a, b) => a.name.localeCompare(b.name)), []);
  const [rows, setRows] = useState<Row[]>(kept.rows);
  const [result, setResult] = useState<CustomerCheckResult | null>(kept.result);
  const [place, setPlace] = useState<Place | null>(kept.place);
  const [error, setError] = useState("");
  const [example, setExample] = useState(0);
  const [copied, setCopied] = useState(false);
  const nextId = useRef(Math.max(...kept.rows.map((row) => row.id)) + 10);
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => { kept = { rows, result, place }; }, [rows, result, place]);

  // A result never stays on screen beside countries it was not worked out from.
  function change(next: Row[]) {
    setRows(next);
    setResult(null);
    setError("");
  }

  // The pressed button goes away with its row, so the keyboard moves to the row now in its place.
  function remove(index: number) {
    change(rows.filter((_, at) => at !== index));
    requestAnimationFrame(() => {
      const left = form.current?.querySelectorAll<HTMLSelectElement>(".customer-check__row > select:first-child");
      left?.[Math.min(index, left.length - 1)]?.focus();
    });
  }

  function run(from: Row[]) {
    const links = from.filter((row) => row.country).map(({ type, country }) => ({ type, country }));
    if (!links.length) {
      setResult(null);
      setError("Choose at least one country.");
      return;
    }
    setError("");
    setResult(runCustomerCheck(links, new Date(), place));
    requestAnimationFrame(() => {
      const heading = document.getElementById("customer-check-result");
      heading?.focus({ preventScroll: true });
      // On a phone the result opens below the form; beside it on a wider screen, nothing needs to move.
      const top = heading?.getBoundingClientRect().top ?? 0;
      if (top < 110 || top > window.innerHeight - 160) heading?.closest("section")?.scrollIntoView?.({ block: "start" });
    });
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    run(rows);
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(CUSTOMER_CHECK_EXAMPLES[example].code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div className="about-page customer-check">
      <section className="about-hero">
        <div className="about-hero__grid"><div className="about-hero__content">
          <p className="about-eyebrow">Customer check</p>
          <h1>{CUSTOMER_CHECK_HEADING}</h1>
          <p>{CUSTOMER_CHECK_INTRO}</p>
        </div></div>
      </section>

      <div className="customer-check__tool">
        <form ref={form} className="customer-check__card" onSubmit={submit}>
          <h2>Countries linked to the customer</h2>
          {rows.map((row, index) => (
            <div className="customer-check__row" key={row.id}>
              <select aria-label={`Link ${index + 1}: what it is`} value={row.type} onChange={(event) => change(rows.map((item) => item.id === row.id ? { ...item, type: event.target.value as LinkType } : item))}>
                {TYPES.map(([type, rule]) => <option key={type} value={type}>{rule.label}</option>)}
              </select>
              <select aria-label={`Link ${index + 1}: country`} value={row.country} onChange={(event) => change(rows.map((item) => item.id === row.id ? { ...item, country: event.target.value } : item))}>
                <option value="">Choose a country</option>
                {countries.map((country) => <option key={country.iso2} value={country.iso2}>{country.name}</option>)}
              </select>
              <button type="button" className="customer-check__remove" aria-label={`Remove link ${index + 1}`} disabled={rows.length === 1} onClick={() => remove(index)}><X size={18} aria-hidden="true" /></button>
            </div>
          ))}
          <button type="button" className="customer-check__add" disabled={rows.length >= MAX_LINKS} onClick={() => change([...rows, { id: nextId.current++, type: "operating_market", country: "" }])}><Plus size={16} aria-hidden="true" /> Add another country</button>
          <label className="customer-check__place">Which rules does your firm follow?
            <select value={place ?? ""} onChange={(event) => { setPlace((event.target.value || null) as Place | null); setResult(null); }}>
              <option value="">Show all three</option>
              {PLACES.map((id) => <option key={id} value={id}>{PLACE_NAMES[id]}</option>)}
            </select>
          </label>
          {error && <p className="customer-check__error" role="alert">{error}</p>}
          <div className="customer-check__actions">
            <button type="submit" className="customer-check__primary">Check this customer</button>
            <button type="button" className="customer-check__secondary" onClick={() => { setRows(EXAMPLE); run(EXAMPLE); }}>Try an example</button>
            {result && <button type="button" className="customer-check__add" onClick={() => change(START)}>Start again</button>}
          </div>
          <p className="customer-check__privacy">{CUSTOMER_CHECK_PRIVACY}</p>
        </form>

        <section className="customer-check__card" aria-label="Result">
          {result ? <Result result={result} /> : <div className="customer-check__empty"><h2>Your result</h2><p>Choose the countries, then check the customer. Leave out anything you don’t know.</p></div>}
        </section>
      </div>

      <section className="about-section">
        <h2>How the check works</h2>
        <div className="customer-check__rules">
          {CUSTOMER_CHECK_RULES.map((rule) => <div key={rule.heading}><h3>{rule.heading}</h3><p>{rule.body}</p></div>)}
        </div>
      </section>

      <section className="about-section">
        <h2>{CUSTOMER_CHECK_API_HEADING}</h2>
        <p>{CUSTOMER_CHECK_API_INTRO}</p>
        <div className="customer-check__code">
          <div>
            {CUSTOMER_CHECK_EXAMPLES.map((item, index) => <button type="button" key={item.label} aria-pressed={index === example} onClick={() => { setExample(index); setCopied(false); }}>{item.label}</button>)}
            <button type="button" className="customer-check__copy" onClick={() => void copy()}>{copied ? <Check size={15} aria-hidden="true" /> : <Copy size={15} aria-hidden="true" />} {copied ? "Copied" : "Copy"}</button>
          </div>
          <pre tabIndex={0} aria-label={`${CUSTOMER_CHECK_EXAMPLES[example].label} example`}><code>{CUSTOMER_CHECK_EXAMPLES[example].code}</code></pre>
        </div>
        <p><Link to="/developers#access">Ask for a licence</Link> or <Link to="/developers#reference">read the full reference</Link>. This page is free for your own use; showing results to customers needs a licence.</p>
      </section>
    </div>
  );
}
