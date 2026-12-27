import { AskAnalysis, Ownership, RegulatorComparison, WithoutLargest } from "./AskAnalysis.js";
import { describe, nextQuestion } from "../data/askDialogue.js";
import { relationship } from "../data/askRelationships.js";
import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ArrowUpRight, Sparkles } from "lucide-react";
import {
  askPath,
  firmSuggestion,
  examples,
  parseAsk,
  type Answer,
  type Bucket,
} from "../data/ask.js";
import { PUBLIC_REGULATOR_CODES } from "../data/regulatorCoverage.js";
import { currentNoticeUrl } from "../utils/sourceLinks.js";
import { fetchJSON } from "../api.js";
import "../styles/ask.css";

const money = (n: number) =>
  n.toLocaleString("en-GB", {
    style: "currency",
    currency: "GBP",
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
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
  useEffect(() => write(parseAsk(q).error ? q : ""), [q]);
  const p = parseAsk(q);
  const profile = relationship(p.firm);
  const scope = params.get("scope") || (p.group ? "verified" : "company");
  const [history, remember] = useState<
    { question: string; url: string; answer: string }[]
  >([]);
  const [message, say] = useState("");
  const [prompt, showPrompt] = useState({ url: "", question: "" });
  function reset() {
    write("");
    say("");
    remember([]);
    showPrompt({ url: "", question: "" });
    set({ ask: "1" });
  }
  function submit(text: string) {
    if (/^(start over|reset|new question|clear all)$/i.test(text.trim()))
      return reset();
    const turn = nextQuestion(text, params);
    if (turn.error) {
      say(turn.error);
      return;
    }
    if (turn.focus) {
      const target = document.getElementById(turn.focus);
      if (!target) {
        say(
          "I need matching records or a named firm for that. Try changing the year or company.",
        );
        return;
      }
      if (turn.focus === "ask-comparison" || turn.focus === "ask-without-largest")
        target.closest("details")?.setAttribute("open", "");
      if (turn.focus === "ask-ownership")
        target.querySelector("details")?.setAttribute("open", "");
      if (turn.focus === "ask-records")
        target.querySelector("details")?.setAttribute("open", "");
      target.focus();
      target.scrollIntoView({ block: "center" });
      say("");
      write("");
      return;
    }
    if (!turn.next) return;
    const previous = params.toString();
    if (q && a)
      remember((items) =>
        [
          ...items,
          {
            question: prompt.url === previous ? prompt.question : q,
            url: previous,
            answer:
              labels.join(" · ") +
              " · " +
              kind +
              " · " +
              a.n +
              " records" +
              (a.priced ? " · " + money(a.total) : ""),
          },
        ].slice(-10),
      );
    showPrompt({ url: turn.next.toString(), question: text.trim() });
    say("");
    write("");
    if (previous === turn.next.toString()) again((x) => x + 1);
    else set(turn.next);
  }
  const kind = params.get("kind") || (p.allActions ? "actions" : "fines");
  const year = params.get("period") || "";
  const page = Math.max(1, Number(params.get("p")) || 1);
  const key = new URLSearchParams({
    ask: q,
    askScope: scope,
    askKind: kind,
    askYear: year,
    askPage: String(page),
  }).toString();
  const [response, save] = useState<{ key: string; answer?: Answer }>();
  const [retry, again] = useState(0);
  useEffect(() => {
    if (!q || p.error || (scope === "verified" && !profile)) return;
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
  }, [key, q, p.error, retry]);
  const a = response?.key === key ? response.answer : undefined;
  const suggestion = !a?.n && scope === "company" ? firmSuggestion(p.firm) : undefined;
  function refine(field: string, value: string) {
    const next = new URLSearchParams(params);
    next.delete("p");
    if (value) next.set(field, value);
    else next.delete(field);
    set(next, { preventScrollReset: true });
  }
  const date = new Date().getUTCFullYear();
  const unavailable = scope === "verified" && !profile;
  const period = year || p.years.join(", ") || "All years";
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
    p.countries.join(" + "),
    p.controlCodes.map((code) => code.replaceAll("_", " ")).join(" or "),
    p.topics.join(" or "),
    p.industries.join(" or "),
    p.minimum ? "Over " + money(p.minimum) : "",
    period,
  ].filter(Boolean);
  const lead = a?.regulators[0];
  return (
    <div className="ask">
      <header className={q && !p.error ? "ask-compact" : ""}>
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
            if (draft.trim()) submit(draft);
          }}
        >
          <input
            type="search"
            required
            maxLength={240}
            aria-label="Ask RegActions"
            onFocus={(e) => {
              if (q === draft) e.currentTarget.select();
            }}
            placeholder={
              q ? "What about 2024?" : "Ask about a firm or regulator…"
            }
            value={draft}
            onChange={(e) => write(e.target.value)}
          />
          <button>
            Ask <ArrowUpRight size={18} />
          </button>
        </form>
        <small>
          {q && !p.error && (
            <>
              Keep going: “What about 2024?”
              {profile ? " or “Wider group”" : " or “Just AML”"}.{" "}
            </>
          )}
          Use public names only. Questions appear in the page address.
        </small>
      </header>
      {message && (
        <p role="alert" className="ask-note">
          {message}
        </p>
      )}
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
      {(!q || p.error) && (
        <section>
          {q && <p role="alert">{p.error}</p>}
          <h2>Try a question</h2>
          <p>
            Group disclosures available for Deutsche Bank, HSBC and Barclays.
            For other firms, use the full legal name in quotes.
          </p>
          {examples.map((s) => (
            <Link className="ask-example" key={s} to={askPath(s)}>
              {s}
              <ArrowUpRight size={16} />
            </Link>
          ))}
        </section>
      )}
      {q && !p.error && !message && (
        <>
          <section>
            <h2 style={{ fontSize: "1.15rem" }}>
              {prompt.url === params.toString() ? prompt.question : q}
            </h2>
            <p>{labels.join(" · ")}</p>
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
                    ["company", profile?.name ?? "Exact name"],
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
                    No documented group for this firm. Choose Exact name or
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
                    No matching records{p.firm ? " for “" + p.firm + "”" : ""} in this view.{" "}
                    {suggestion && <button type="button" onClick={() => {
                      submit("New: " + describe({...p, firm:suggestion,
                        years:year ? [Number(year)] : p.years, allActions:kind==="actions"}));
                    }}>Did you mean {suggestion}?</button>}{" "}
                    Try a different name or year. This does not mean no fines were issued.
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
                  <button key={t} onClick={() => submit(t)}>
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
          fintech or amounts over £1m. Use double quotes for exact firm names.
          For a new question, replace the text above. For the same question,
          change the year, company scope or action type.
        </p>
      </details>
    </div>
  );
}
