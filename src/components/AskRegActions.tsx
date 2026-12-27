import { AskAnalysis, Ownership, RegulatorComparison, WithoutLargest } from "./AskAnalysis.js";
import { describe, focusFor } from "../data/askDialogue.js";
import { directAnswer } from "../data/askAnswer.js";
import type { Choice, Understanding, Want } from "../data/askUnderstanding.js";
import { relationship } from "../data/askRelationships.js";
import { useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ArrowUpRight, Sparkles } from "lucide-react";
import {
  askPath,
  examples,
  parseAsk,
  yearsLabel,
  regions,
  type Answer,
  type Bucket,
} from "../data/ask.js";
import { getCountryByIso2 } from "../data/countries.js";
import { PUBLIC_REGULATOR_CODES } from "../data/regulatorCoverage.js";
import { currentNoticeUrl } from "../utils/sourceLinks.js";
import { fetchJSON } from "../api.js";
import { formatBreachCategory } from "../utils/labelConversion.js";
import "../styles/ask.css";

const money = (n: number) =>
  n.toLocaleString("en-GB", {
    style: "currency",
    currency: "GBP",
    minimumFractionDigits: 0,
    maximumFractionDigits: Math.abs(n) < 1000 ? 2 : 0,
  });
function Bars({
  title,
  items,
  values = false,
}: {
  title: string;
  items: Bucket[];
  values?: boolean;
}) {
  const metric = (b: Bucket) => (values ? b.total : b.n);
  const max = Math.max(...items.map(metric), 1);
  const rows = items.map((b) => (
    <div key={b.label} className="ask-row">
      <span>{b.label?.replaceAll("_", " ") || "Unknown"}</span>
      <span className="ask-track">
        <i style={{ width: (metric(b) / max) * 100 + "%" }} />
      </span>
      <b>{b.n.toLocaleString("en-GB")}</b>
      <span>{b.total ? money(b.total) : "—"}</span>
    </div>
  ));
  return (
    <section>
      <h3>{title}</h3>
      <small>Records · GBP disclosed</small>
      {rows.slice(0, 6)}
      {rows.length > 6 && (
        <details>
          <summary>See all {rows.length}</summary>
          {rows.slice(6)}
        </details>
      )}
    </section>
  );
}
export function AskRegActions() {
  const [params, set] = useSearchParams();
  const q = params.get("q") || "";
  const [draft, write] = useState(q);
  useEffect(() => write(""), [q]);
  const p = parseAsk(q);
  const profile = relationship(p.firm);
  const scope = params.get("scope") || (p.group ? "verified" : "company");
  const [history, remember] = useState<
    { question: string; url: string; answer: string }[]
  >([]);
  const [message, say] = useState("");
  const [prompt, showPrompt] = useState({ url: "", question: "" });
  function reset() {
    turnNumber.current++;
    setReading(false);
    offer([]);
    write("");
    say("");
    remember([]);
    showPrompt({ url: "", question: "" });
    set({ ask: "1" });
  }
  const [reading, setReading] = useState(false);
  const [choices, offer] = useState<Choice[]>([]);
  const [notes, note] = useState<{ q: string; notes: string[] }>({ q: "", notes: [] });
  const turnNumber = useRef(0);
  // Questions from a link or another page arrive as typed; work out what they mean first.
  const asTyped = !!q && (!!p.error || (describe(p) !== q && prompt.url !== params.toString()));
  function show(section: string) {
    const target = document.getElementById(section);
    if (!target) {
      say(q && !response
        ? "I’m still checking the records. Ask that again in a moment."
        : "I need matching records or a named firm for that. Try changing the year or company.");
      return;
    }
    if (section === "ask-comparison" || section === "ask-without-largest")
      target.closest("details")?.setAttribute("open", "");
    if (section === "ask-ownership" || section === "ask-records")
      target.querySelector("details")?.setAttribute("open", "");
    target.focus();
    target.scrollIntoView({ block: "center" });
    say("");
    write("");
  }
  function go(next: string, question: string, said: string[] = [], replace = false) {
    const previous = params.toString();
    if (q && a)
      remember((items) =>
        [
          ...items,
          {
            question: prompt.url === previous ? prompt.question : q,
            url: previous,
            answer:
              labels.join(" · ") + " · " + kind + " · " + a.n + " records" +
              (a.priced ? " · " + money(a.total) : ""),
          },
        ].slice(-10),
      );
    const url = new URLSearchParams(next).toString();
    showPrompt({ url, question });
    note({ q: new URLSearchParams(url).get("q") ?? "", notes: said });
    say("");
    offer([]);
    write("");
    if (previous === url) again((x) => x + 1);
    else set(new URLSearchParams(url), { replace });
  }
  /** A link with a question as typed may also carry a year, scope, type or page. */
  function carry(address: string) {
    const next = new URLSearchParams(address);
    for (const key of ["period", "kind", "scope", "p"]) if (params.has(key)) next.set(key, params.get(key)!);
    return next.toString();
  }
  const warmed = useRef(false);
  /** The first question after a quiet spell waits for the server to start, so start it early. */
  function warmUp() {
    if (warmed.current || q) return;
    warmed.current = true;
    void fetchJSON("/api/site/unified/search?askWarm=1").catch(() => undefined);
  }
  async function submit(text: string, replace = false) {
    const asked = text.trim();
    if (/^(start over|reset|new question|clear all)[.!]?$/i.test(asked)) return reset();
    const turn = ++turnNumber.current;
    const context = replace ? "" : params.toString();
    const focus = q && !asTyped && !replace ? focusFor(asked) : undefined;
    if (focus) return show(focus);
    setReading(true);
    say("");
    offer([]);
    try {
      const read = await fetchJSON<Understanding>(
        "/api/site/unified/search?" + new URLSearchParams({ ask: asked, askRead: context }).toString(),
      );
      if (turn !== turnNumber.current) return;
      if (read.focus) show(read.focus);
      else if (read.next) {
        go(replace ? carry(read.next) : read.next, asked, read.notes, replace);
      }
      else {
        write(asked);
        say(read.error || "I couldn’t read that question. Try naming a firm, regulator or year.");
        offer(read.choices ?? []);
      }
    } catch {
      if (turn === turnNumber.current) {
        write(asked);
        say("I couldn’t check that question just now. Please try again.");
      }
    } finally {
      if (turn === turnNumber.current) setReading(false);
    }
  }
  // Going back, or choosing something else, makes a question still being read out of date.
  useEffect(() => {
    turnNumber.current++;
    setReading(false);
    offer([]);
    say("");
    if (asTyped) void submit(q, true);
  }, [params.toString()]);
  const kind = params.get("kind") || (p.allActions ? "actions" : "fines");
  const year = params.get("period") || "";
  const page = Math.max(1, Number(params.get("p")) || 1);
  const want = (params.get("want") || "") as Want;
  const key = new URLSearchParams({
    ask: q,
    ...(want === "firms" ? { askWant: want } : {}),
    askScope: scope,
    askKind: kind,
    askYear: year,
    askPage: String(page),
  }).toString();
  const [response, save] = useState<{ key: string; answer?: Answer }>();
  const [retry, again] = useState(0);
  useEffect(() => {
    if (!q || asTyped || (scope === "verified" && !profile)) return;
    const controller = new AbortController();
    save(undefined);
    fetchJSON<Answer>("/api/site/unified/search?" + key, {
      signal: controller.signal,
    })
      .then((answer) => {
        if (!controller.signal.aborted) save({ key, answer });
      })
      .catch(() => {
        if (!controller.signal.aborted) save({ key });
      });
    return () => controller.abort();
  }, [key, q, asTyped, retry]);
  const a = response?.key === key ? response.answer : undefined;
  function refine(field: string, value: string) {
    const next = new URLSearchParams(params);
    next.delete("p");
    if (value) next.set(field, value);
    else next.delete(field);
    set(next, { preventScrollReset: true });
  }
  const date = new Date().getUTCFullYear();
  const unavailable = scope === "verified" && !profile;
  const period = year || yearsLabel(p.years) || "All years";
  const labels = [
    p.firm
      ? scope === "group"
        ? (profile?.family.brand ?? p.firm) + " · name matches"
        : scope === "verified"
          ? profile?.family.parent + " · documented group"
          : p.firm
      : "",
    p.codes.join(" + ") ||
      "All " + PUBLIC_REGULATOR_CODES.length + " regulators",
    p.countries.map((code) => (regions.includes(code) ? code : (getCountryByIso2(code)?.name ?? code))).join(" + "),
    p.controlCodes.map((code) => code.replaceAll("_", " ")).join(" or "),
    p.topics.map(formatBreachCategory).join(" or "),
    p.industries.join(" or "),
    p.minimum ? (p.atLeast ? "At least " : "Over ") + money(p.minimum) : "",
    p.maximum ? "Up to " + money(p.maximum) : "",
    period,
  ].filter(Boolean);
  const lead = a?.regulators[0];
  const known = scope === "group" ? (profile?.family.brand ?? p.firm) : p.firm;
  // Later pages hold older records, so only the first can say which is the most recent.
  const direct = a && (page === 1 || !["latest", "when"].includes(want)) ? directAnswer(want, a, { firm: known, fines: kind === "fines", byValue: p.byValue, theme: formatBreachCategory }) : "";
  return (
    <div className="ask">
      <header className={q && !asTyped ? "ask-compact" : ""}>
        <div>
          <Sparkles size={18} /> ENFORCEMENT INTELLIGENCE
        </div>
        <h1>Ask RegActions</h1>
        <p>
          Ask about a firm, compare regulators or find fines by year and topic.
          Follow up with a year, country, theme or “What stands out?”
        </p>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (draft.trim()) void submit(draft);
          }}
        >
          <input
            type="search"
            required
            maxLength={240}
            aria-label="Ask RegActions"
            onFocus={(e) => {
              if (q === draft) e.currentTarget.select();
              warmUp();
            }}
            placeholder={
              q ? "What about 2024?" : "Ask about a firm or regulator…"
            }
            value={draft}
            onChange={(e) => write(e.target.value)}
          />
          <button disabled={reading} aria-busy={reading}>
            {reading ? "Reading…" : "Ask"} <ArrowUpRight size={18} />
          </button>
        </form>
        <small>
          {q && !asTyped && (
            <>
              Keep going: “What about 2024?”
              {profile ? " or “Wider group”" : " or “Just AML”"}.{" "}
            </>
          )}
          Use public names only. Questions appear in the page address.
        </small>
      </header>
      {message && (
        <div role="alert" className="ask-note">
          <p>{message}{q && !asTyped && response ? " Your last answer is still below." : ""}</p>
          {choices.length > 0 && (
            <div className="ask-refine">
              {choices.map((choice) => (
                <button key={choice.next} onClick={() => go(asTyped ? carry(choice.next) : choice.next, new URLSearchParams(choice.next).get("q") || choice.label, choice.notes)}>
                  {choice.label} · {choice.n.toLocaleString("en-GB")} {choice.n === 1 ? "record" : "records"}
                </button>
              ))}
            </div>
          )}
        </div>
      )}
      {reading && !message && asTyped && <p role="status">Reading your question…</p>}
      {q && (
        <div className="ask-conversation">
          <button onClick={reset}>New question</button>
          {history.length > 0 && (
            <details>
              <summary>Earlier questions ({history.length})</summary>
              {history.map((t, i) => (
                <button
                  key={t.url + i}
                  onClick={() => {
                    say("");
                    write("");
                    showPrompt(t);
                    set(new URLSearchParams(t.url));
                    remember(history.slice(0, i));
                  }}
                >
                  {t.question}
                  <small>{t.answer}</small>
                </button>
              ))}
            </details>
          )}
        </div>
      )}
      {(!q || (asTyped && !reading && message)) && (
        <section>
          <h2>Try a question</h2>
          <p>
            Ask in your own words. Short names work, and I’ll check with you if
            I’m not sure which company you mean.
          </p>
          {examples.map((s) => (
            <Link className="ask-example" key={s} to={askPath(s)}>
              {s}
              <ArrowUpRight size={16} />
            </Link>
          ))}
        </section>
      )}
      {q && !asTyped && (
        <>
          <section>
            <h2 style={{ fontSize: "1.15rem" }}>
              {prompt.url === params.toString() ? prompt.question : q}
            </h2>
            <p>{labels.join(" · ")}</p>
            {notes.q === q && notes.notes.map((text) => <p key={text}>{text}</p>)}
            {a && direct && <p className="ask-direct"><strong>{direct}</strong></p>}
            {a && (
              <>
                <h2 className="ask-number" aria-live="polite">
                  {a.n.toLocaleString("en-GB")}{" "}
                  {kind === "fines" ? "fine or penalty" : "enforcement"}{" "}
                  {a.n === 1 ? "record" : "records"}
                </h2>
                <p>
                  {a.priced > 0 && (
                    <>
                      <strong>{money(a.total)}</strong> disclosed across{" "}
                      {a.priced.toLocaleString("en-GB")}{" "}
                      {a.priced === 1 ? "record" : "records"}.{" "}
                    </>
                  )}
                  {a.n > a.priced &&
                    a.n - a.priced + " without a usable GBP figure."}
                </p>
              </>
            )}
            <div className="ask-refine">
              {p.firm && (
                <div>
                  {[
                    ["company", profile?.name ?? "This name only"],
                    ...(profile ? [["verified", "Documented group"]] : []),
                    ["group", "Related names"],
                  ].map(([k, t]) => (
                    <button
                      key={k}
                      aria-pressed={scope === k}
                      onClick={() => refine("scope", k)}
                    >
                      {t}
                    </button>
                  ))}
                </div>
              )}
              <div>
                {[
                  ["fines", "Fines"],
                  ["actions", "All actions"],
                ].map(([k, t]) => (
                  <button
                    key={k}
                    aria-pressed={kind === k}
                    onClick={() => refine("kind", k)}
                  >
                    {t}
                  </button>
                ))}
              </div>
              <select
                value={year}
                aria-label="Change year"
                onChange={(e) => refine("period", e.target.value)}
              >
                <option value="">
                  {p.years.length ? "As asked" : "All years"}
                </option>
                {Array.from({ length: date - 1999 }, (_, i) => (
                  <option key={i}>{date - i}</option>
                ))}
              </select>
            </div>
            {p.firm && <Ownership firm={p.firm} scope={scope} />}
            {!a ? (
              <p role="status">
                {unavailable ? (
                  <span>
                    No documented group for this firm. Choose This name only or
                    Related names.
                  </span>
                ) : response?.key === key ? (
                  <button onClick={() => again((x) => x + 1)}>
                    Couldn’t load records. Try again
                  </button>
                ) : (
                  "Checking the records…"
                )}
              </p>
            ) : (
              <>
                {lead &&
                  a.regulators.length > 1 &&
                  (p.byValue ? lead.total : lead.n) > 0 && (
                    <p>
                      {lead.label}{" "}
                      {a.regulators[1][p.byValue ? "total" : "n"] ===
                      lead[p.byValue ? "total" : "n"]
                        ? "shares the lead"
                        : "ranks first"}{" "}
                      by{" "}
                      {p.byValue
                        ? "disclosed value (" + money(lead.total) + ")"
                        : "record count (" + lead.n + ")"}{" "}
                      among {a.regulators.length} regulators with matches.
                    </p>
                  )}
                {!a.n && (
                  <p>
                    {a.wider ? (
                      <>
                        Nothing matches every part of that question, but we hold{" "}
                        {a.wider.n.toLocaleString("en-GB")} enforcement{" "}
                        {a.wider.n === 1 ? "record" : "records"} for {known}.{" "}
                        <button onClick={() => {
                          const next = new URLSearchParams({ ask: "1", q: a.wider!.q });
                          if (scope !== "company") next.set("scope", scope);
                          go(next.toString(), "All records for " + known);
                        }}>
                          See {a.wider.n === 1 ? "it" : "them"}
                        </button>
                      </>
                    ) : (
                      "No matching records here. Try a broader name or another year. This does not mean no fines were issued."
                    )}
                  </p>
                )}
                {!!a.held && (
                  <p>
                    One possible duplicate is excluded: a 2024 record appears to
                    describe the{" "}
                    <a href="https://www.federalreserve.gov/newsevents/pressreleases/enforcement20230719a.htm">
                      July 2023 Federal Reserve decision
                    </a>
                    .
                  </p>
                )}
                {p.controlCodes.length > 0 && (
                  <p>
                    Control matches come from indexed case summaries or reviewed
                    source passages. Recent cases may not yet be included.
                  </p>
                )}
                <small>
                  One record per regulator and public case ID, not necessarily
                  one distinct event.{" "}
                  {kind === "fines" &&
                    "Based on penalty wording, classifications and FCA fine amounts. Some languages or notices may not identify a fine. "}
                  Totals exclude unconfirmed figures and may include joint
                  awards.
                </small>
              </>
            )}
          </section>
          {a && a.n > 0 && (
            <>
              <AskAnalysis a={a} p={p} year={year} />
              <details className="ask-comparison-details">
                <summary>Compare regulators and see the total without the largest amount</summary>
                <RegulatorComparison a={a} />
                <WithoutLargest a={a} />
                <a href="#ask-breakdown">Check the figures by regulator</a>
              </details>
              <div className="ask-refine">
                {[
                  "What stands out?",
                  "Show sources",
                  ...(profile ? ["Who owns it?"] : []),
                  ...(year || p.years.length ? ["All years"] : ["Last year"]),
                ].map((t) => (
                  <button key={t} onClick={() => void submit(t)}>
                    {t}
                  </button>
                ))}
              </div>
              <div id="ask-breakdown" className="ask-grid">
                <Bars
                  title="By regulator"
                  items={a.regulators}
                  values={p.byValue}
                />
                <Bars title="By year" items={a.years} />
                {!!a.themes.length && (
                  <Bars title="Top themes · may overlap" items={a.themes} />
                )}
                {!!a.names.length && (
                  <Bars title="Names on the records" items={a.names} />
                )}
              </div>
              <section id="ask-records" tabIndex={-1}>
                <h2>Matching records</h2>
                {a.records.map((r) => (
                  <details key={r.regulator + r.id}>
                    <summary>
                      {r.day} · {r.regulator} · {r.firm} —{" "}
                      {r.amount ? money(r.amount) : "Amount not included"}
                    </summary>
                    <p>
                      {r.reason}
                      {r.reason?.length === 380 ? "…" : ""}
                    </p>
                    {r.warning && <p>{r.warning}</p>}
                    {r.url && /^https?:\/\//i.test(r.url) ? (
                      <a
                        href={currentNoticeUrl(r.url)}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        Regulator source ↗
                      </a>
                    ) : (
                      "No source link available"
                    )}
                  </details>
                ))}
                {a.n > 20 && (
                  <div className="ask-refine">
                    <button
                      disabled={page === 1}
                      onClick={() => refine("p", String(page - 1))}
                    >
                      Previous
                    </button>
                    Page {page} of {Math.ceil(a.n / 20)}
                    <button
                      disabled={page * 20 >= a.n}
                      onClick={() => refine("p", String(page + 1))}
                    >
                      Next
                    </button>
                  </div>
                )}
              </section>
            </>
          )}
        </>
      )}
      <p>
        <Link to="/search">Explore individual actions and controls →</Link>
      </p>
      <details>
        <summary>What can I ask?</summary>
        <p>
          Try regulator codes, countries, years, AML, fraud, sanctions, banking,
          fintech or amounts over £1m. Ask about one firm at a time. If a name
          isn’t found, I’ll suggest close matches. Follow-ups such as “what
          about 2024?” keep the rest of your question.
        </p>
      </details>
    </div>
  );
}
