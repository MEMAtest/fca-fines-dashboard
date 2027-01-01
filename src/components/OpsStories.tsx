import { useMemo, useState } from "react";
import { Footprints } from "lucide-react";
import type { StoryReport, StoryStep, VisitStory } from "../../server/services/visitStories.js";
import { countryLabel } from "../utils/countryLabel.js";
import { pageName } from "../utils/pageName.js";
import "../styles/ops-stories.css";

const FEW = 15;
const LONDON = "Europe/London";
const day = (at: number) => new Date(at).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: LONDON });
const time = (at: number) => new Date(at).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: LONDON });
const many = (value: number, one: string, more = `${one}s`) => `${value.toLocaleString("en-GB")} ${value === 1 ? one : more}`;
/** The name the page goes by, or its address when it has none. */
const nameOf = (step: StoryStep) => (step.page ? pageName(step.page) : "Page not recorded");
const isShort = (visit: VisitStory) => visit.steps.length <= 1 && !visit.steps.some((step) => step.did.length);

const TAKES_THE = /^(United|Netherlands|Philippines|Bahamas|Maldives|Cayman|British|US |Isle|Czech|Dominican Rep)/;
function who(visit: VisitStory): string {
  const country = countryLabel(visit.country);
  const from = country === "Not known" ? "Someone, country not known"
    : visit.town && visit.town !== country ? `Someone in ${visit.town}, ${country}`
    : `Someone in ${TAKES_THE.test(country) ? "the " : ""}${country}`;
  return visit.device ? `${from}, on a ${visit.device}` : from;
}

/** The pages in the order they were first opened. */
function looked(visit: VisitStory): string {
  const names = [...new Set(visit.steps.map(nameOf))], first = names.slice(0, 4).join(", ");
  return names.length > 4 ? `${first} and ${names.length - 4} more` : first;
}

const arrived = (visit: VisitStory) => (visit.source === null ? "" : visit.source.startsWith("Typed") ? "came directly, or the link was not shared" : `came from ${visit.source}`);

type Show = "longer" | "used" | "all";
const SHOWN: Record<Show, (visit: VisitStory) => boolean> = { longer: (visit) => !isShort(visit), used: (visit) => visit.used, all: () => true };

function Visit({ visit }: { visit: VisitStory }) {
  const facts = [
    `${day(visit.at)}, ${time(visit.at)}`, arrived(visit), many(visit.pages, "page"),
    visit.steps.length > 1 || visit.minutes ? (visit.minutes ? `about ${many(visit.minutes, "minute")}` : "under a minute") : "",
    visit.sittings > 1 ? `came back ${visit.sittings === 2 ? "once" : visit.sittings === 3 ? "twice" : `${visit.sittings - 1} times`}` : "",
  ].filter(Boolean);
  return (
    <details className="ops-stories__visit">
      <summary>
        <strong>{who(visit)}{visit.used ? <em>Opened evidence or took a file</em> : null}{visit.checked ? null : <em className="is-unchecked">Not checked</em>}</strong>
        <span>{facts.join(" \u00b7 ")}</span>
        <span className="ops-stories__looked">{looked(visit)}</span>
      </summary>
      <ol>
        {visit.steps.map((step, i) => (
          <li key={`${step.at}-${i}`} className={step.back ? "is-back" : undefined}>
            <time dateTime={new Date(step.at).toISOString()}>{time(step.at)}</time>
            <div>
              {step.back ? <small>Came back</small> : null}
              {/^\/(?!\/)[^:]*$/.test(step.page) ? <a href={step.page} target="_blank" rel="noreferrer">{nameOf(step)}</a> : <b>{nameOf(step)}</b>}
              {step.did.length ? <ul>{step.did.map((did, j) => <li key={j}>{did}</li>)}</ul> : null}
            </div>
          </li>
        ))}
      </ol>
      {visit.more ? <p>{many(visit.more, "later page")} not shown.</p> : null}
    </details>
  );
}

/** Each visit told page by page. `null` means the visits could not be read, which is not the same as none. */
export function OpsStories({ report }: { report?: StoryReport | null }) {
  const [show, setShow] = useState<Show>("longer"), [country, setCountry] = useState(""), [most, setMost] = useState(FEW);
  const visits = report?.visits;
  const countries = useMemo(() => [...new Set((visits ?? []).map((visit) => visit.country ?? ""))].map((code) => ({ code, name: countryLabel(code) })).sort((a, b) => a.name.localeCompare(b.name)), [visits]);
  const found = (visits ?? []).filter((visit) => SHOWN[show](visit) && (!country || (visit.country ?? "") === (country === "none" ? "" : country)));
  const unchecked = found.some((visit) => !visit.checked);
  return (
    <section className="ops-grid ops-stories">
      <article className="ops-panel">
        <header><div><span>Visit by visit, newest first</span><h2>What each visitor did</h2></div><Footprints /></header>
        {visits?.length ? <>
          <div className="ops-stories__filters">
            <label>Show<select value={show} onChange={(event) => { setShow(event.target.value as Show); setMost(FEW); }}>
              <option value="longer">Did more than open one page</option>
              <option value="used">Opened evidence or took a file</option>
              <option value="all">One-page visits too</option>
            </select></label>
            <label>Country<select value={country} onChange={(event) => { setCountry(event.target.value); setMost(FEW); }}>
              <option value="">All countries</option>
              {countries.map(({ code, name }) => <option key={code || "none"} value={code || "none"}>{name}</option>)}
            </select></label>
            <span aria-live="polite">{many(found.length, "visit")}</span>
          </div>
          {found.slice(0, most).map((visit) => <Visit key={`${visit.at}-${visit.country}-${visit.steps[0]?.page}`} visit={visit} />)}
          {found.length ? null : <p className="ops-stories__none">No visits match.</p>}
          {found.length > most ? <button type="button" className="ops-stories__more" onClick={() => setMost(most + FEW)}>Show {Math.min(FEW, found.length - most)} more</button> : null}
          <p className="ops-stories__note">
            Times are UK time. Time spent on the last page is not known, so a visit is a little longer than it says. A town is named only when somebody else came from it that day. What people type is not kept in these visits.
            {unchecked ? " Visits marked \u201cNot checked\u201d have presses but no page views to match them with, as all visits before 31 December do. They could be our own testing or a robot." : ""}
            {report?.left ? ` ${many(report.left, "older visit")} left out to keep the page quick: it holds the newest 200 that did more than open one page, and the newest 100 that did not. The panel above counts them all.` : ""}
          </p>
        </> : <div className="ops-empty"><Footprints />{report ? "Nothing yet. It fills up as people visit." : "The visits could not be read."}</div>}
      </article>
    </section>
  );
}
