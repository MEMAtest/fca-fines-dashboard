import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ArrowUpRight, Sparkles } from "lucide-react";
import {
  askPath,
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
  const scope = params.get("scope") || (p.group ? "group" : "company");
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
    if (!q || p.error) return;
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
  function refine(field: string, value: string) {
    const next = new URLSearchParams(params);
    next.delete("p");
    if (value) next.set(field, value);
    else next.delete(field);
    set(next, { preventScrollReset: true });
  }
  const date = new Date().getUTCFullYear();
  const period = year || p.years.join(", ") || "All years";
  const labels = [
    p.firm
      ? scope === "group"
        ? (p.db ? "Deutsche Bank" : p.firm) + " · wider names"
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
        </p>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (draft.trim()) {
              const follow = draft
                .trim()
                .toLowerCase()
                .replace(/[?.]+$/, "")
                .replace(
                  /^(?:and |what about |how about |show me )?(?:the )?(?:in )?/,
                  "",
                );
              if (q && !p.error) {
                if (/^(20\d\d|last year|this year)$/.test(follow)) {
                  refine(
                    "period",
                    follow === "last year"
                      ? String(date - 1)
                      : follow === "this year"
                        ? String(date)
                        : follow,
                  );
                  write("");
                  return;
                }
                if (
                  p.firm &&
                  /^(wider group|group|company|company only)$/.test(follow)
                ) {
                  refine(
                    "scope",
                    follow.includes("group") ? "group" : "company",
                  );
                  write("");
                  return;
                }
                if (/^(all actions|only fines|fines only)$/.test(follow)) {
                  refine(
                    "kind",
                    follow === "all actions" ? "actions" : "fines",
                  );
                  write("");
                  return;
                }
              }
              set({ ask: "1", q: draft.trim() });
              if (!parseAsk(draft).error) write("");
              again((x) => x + 1);
            }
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
              Follow up with “What about 2024?”
              {p.firm ? " or “Wider group”" : ""}.{" "}
            </>
          )}
          Use public names only. Questions appear in the page address.
        </small>
      </header>
      {(!q || p.error) && (
        <section>
          {q && <p role="alert">{p.error}</p>}
          <h2>Try a question</h2>
          {examples.map((s) => (
            <Link className="ask-example" key={s} to={askPath(s)}>
              {s}
              <ArrowUpRight size={16} />
            </Link>
          ))}
        </section>
      )}
      {q && !p.error && (
        <>
          <section>
            <h2 style={{ fontSize: "1.15rem" }}>{q}</h2>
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
                    ["company", p.db ? "Deutsche Bank AG" : "Exact name"],
                    ["group", p.db ? "Wider group" : "Related names"],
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
            {p.firm && (
              <p>
                {scope === "group"
                  ? "Includes records starting with the firm name, including subsidiaries, branches and joint actions. It can miss differently named affiliates or include unrelated names. This is not a verified ownership list."
                  : p.db
                    ? "Includes AG, Aktiengesellschaft, Frankfurt headquarters and Australian registration names. Excludes branches, joint notices and names without a legal suffix."
                    : "Matches the complete party name only, not mentions in other cases."}
              </p>
            )}
            {!a ? (
              <p role="status">
                {response?.key === key ? (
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
                    No matching records here. Try a broader name or another
                    year. This does not mean no fines were issued.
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
              <div className="ask-grid">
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
              <section id="ask-records">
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
