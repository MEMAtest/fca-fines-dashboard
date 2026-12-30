import { KeyInsights, Lessons, Ownership, RecurringThemes, RegulatorComparison, WithoutLargest } from "./AskAnalysis.js";
import { AskExplore, type View } from "./ask/AskExplore.js";
import { RULE_TOPICS } from "../data/askContext.js";
import { AskCountries, AskRules } from "./ask/AskContext.js";
import { AskRecords, RecordDetail } from "./ask/AskRecords.js";
import { describe, focusFor, pointsBack } from "../data/askDialogue.js";
import { directAnswer, recordWords } from "../data/askAnswer.js";
import { count, followUps, money, type Behind } from "../data/askInsights.js";
import { isKind, KINDS, type Kind, isOutcome } from "../data/askOutcomes.js";
import type { Choice, Understanding, Want } from "../data/askUnderstanding.js";
import { relationship } from "../data/askRelationships.js";
import { useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ArrowUpRight, CalendarDays, Gavel, MessageCircleQuestion, Search, Users, X } from "lucide-react";
import { askPath, examples, parseAsk, yearsLabel, regions, type Answer } from "../data/ask.js";
import { getCountryByIso2 } from "../data/countries.js";
import { ASK_REGULATOR_CODES } from "../data/askRegulators.js";
import { fetchJSON, readJSON } from "../api.js";
import { Bones, Waiting } from "./Waiting.js";
import { formatBreachCategory } from "../utils/labelConversion.js";
import { PageHead, SelectField } from "./premium/Layout.js";
import "../styles/ask.css";

/** Follow-ups answered from what is already on screen. */
type Reply = "ask-comparison" | "ask-themes" | "ask-lessons" | "ask-without-largest";
const REPLIES: Record<Reply, string> = {
  "ask-comparison": "Which regulator has taken the most actions?",
  "ask-themes": "What are the recurring control failures?",
  "ask-lessons": "What could compliance teams learn?",
  "ask-without-largest": "What if the largest amount is left out?",
};
/** The shape of an answer, shown while the question is being read. */
function Preparing({ children }: { children: string }) {
  return (
    <div className="ask-split" aria-busy="true">
      <section className="px-panel"><Waiting rows={10}>{children}</Waiting></section>
      <section className="px-panel ask-explore" aria-hidden="true"><Bones rows={12} /></section>
    </div>
  );
}
/** No question should take this long. Stop waiting and offer another try. */
const GIVE_UP_MS = 25_000;
export function AskRegActions() {
  const [params, set] = useSearchParams();
  const q = params.get("q") || "";
  const [draft, write] = useState(q);
  const p = parseAsk(q);
  const profile = relationship(p.firm);
  const scope = params.get("scope") || (p.group ? "verified" : "company");
  const [history, remember] = useState<
    { question: string; url: string; answer: string }[]
  >([]);
  const [message, say] = useState("");
  const box = useRef<HTMLInputElement>(null);
  const [prompt, showPrompt] = useState({ url: "", question: "" });
  // Going back shows the question as it was typed, not the wording it was turned into.
  const typed = useRef(new Map<string, string>());
  if (prompt.url) typed.current.set(prompt.url, prompt.question);
  const question = typed.current.get(params.toString()) ?? (describe(p) === q ? q.replaceAll('"', "").replace(/ (?:fines|actions)\b(?=[^a-z]*$)/, (said) => ({ rules: " requirements", country: " risk" })[params.get("want") ?? ""] ?? said) : q);
  // The box keeps the question that was asked; focusing it selects the lot, ready for the next one.
  // Words being typed while an answer arrives are never replaced.
  const typing = useRef(false);
  const put = (text: string) => { if (!typing.current) write(text); };
  useEffect(() => put(question), [question]);
  const [view, look] = useState<View>("regulator");
  const [reply, answerWith] = useState<{ key: string; about: Reply }>();
  const [behind, open] = useState<Behind>();
  function reset() {
    typing.current = false;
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
    if (!a?.n) {
      say(q && !response
        ? "I’m still checking the records. Ask that again in a moment."
        : "I need matching records for that. Try changing the year or company.");
      return;
    }
    say("");
    write(question);
    if (section === "ask-records" || section === "ask-largest") return open(section === "ask-largest" ? { sort: "amount" } : {});
    if (section in REPLIES) {
      if (section === "ask-comparison") look("regulator");
      if (section === "ask-themes" || section === "ask-lessons") look("theme");
      answerWith({ key, about: section as Reply });
      return;
    }
    const target = document.getElementById(section);
    if (!target) return say(section === "ask-ownership" ? "Name a firm first, and I can show how its companies are connected." : a.n === 1 ? "There is only one record here, so there is nothing to compare." : "Nothing stands out in these records. The charts and the records themselves have the detail.");
    target.closest("details")?.setAttribute("open", "");
    target.querySelector("details")?.setAttribute("open", "");
    target.focus({ preventScroll: true });
    target.scrollIntoView({ block: "center" });
  }
  // A reply is read out and brought into view, wherever the follow-up was pressed.
  useEffect(() => {
    if (!reply) return;
    const target = document.getElementById("ask-reply");
    target?.focus({ preventScroll: true });
    target?.scrollIntoView?.({ block: "center" });
  }, [reply]);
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
    if (previous === url) { write(question); again((x) => x + 1); }
    else set(new URLSearchParams(url), { replace });
  }
  /** A link with a question as typed may also carry a year, scope, type or page. */
  function carry(address: string) {
    const next = new URLSearchParams(address);
    for (const key of ["period", "kind", "scope"]) if (params.has(key)) next.set(key, params.get(key)!);
    return next.toString();
  }
  const warmed = useRef(false);
  /** The first question after a quiet spell waits for the server to start, so start it early. */
  function warmUp() {
    if (warmed.current || q) return;
    warmed.current = true;
    void readJSON("/api/site/unified/search?askWarm=1").catch(() => undefined);
  }
  async function submit(text: string, replace = false) {
    const asked = text.trim();
    if (/^(start over|reset|new question|clear all)[.!]?$/i.test(asked)) return reset();
    typing.current = false;
    // Pointing at the answer on screen does not cancel a question still being read.
    const focus = q && !asTyped && !replace ? focusFor(asked) : undefined;
    if (focus) return show(focus);
    // "Why?" cannot be answered until one of the names on offer is chosen.
    if (choices.length && pointsBack(asked)) return say("Choose one of these first, then ask that again.");
    const turn = ++turnNumber.current;
    const context = replace || asTyped ? "" : params.toString();
    setReading(true);
    say("");
    offer([]);
    const controller = new AbortController();
    const giveUp = setTimeout(() => controller.abort(), GIVE_UP_MS);
    try {
      const read = await fetchJSON<Understanding>(
        "/api/site/unified/search?" + new URLSearchParams({ ask: asked, askRead: context }).toString(),
        { signal: controller.signal },
      );
      if (turn !== turnNumber.current) return;
      if (read.focus) show(read.focus);
      else if (read.next) {
        go(replace ? carry(read.next) : read.next, asked, read.notes, replace);
      }
      else {
        put(asked);
        say(read.error || "I couldn’t read that question. Try naming a firm, regulator or year.");
        offer(read.choices ?? []);
      }
    } catch {
      if (turn === turnNumber.current) {
        put(asked);
        say("I couldn’t check that question just now. Please try again.");
      }
    } finally {
      clearTimeout(giveUp);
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
  const stated = params.get("kind");
  const kind: Kind = isKind(stated) ? stated : p.allActions ? "actions" : "fines";
  const year = params.get("period") || "";
  const want = (params.get("want") || "") as Want;
  const key = new URLSearchParams({
    ask: q,
    askScope: scope,
    askKind: kind,
    askYear: year,
    ...(want === "rules" ? { askRules: "1" } : {}),
  }).toString();
  const [response, save] = useState<{ key: string; answer?: Answer }>();
  const [retry, again] = useState(0);
  useEffect(() => {
    if (!q || asTyped || (scope === "verified" && !profile)) return;
    const controller = new AbortController();
    save(undefined);
    const giveUp = setTimeout(() => { controller.abort(); save({ key }); }, GIVE_UP_MS);
    fetchJSON<Answer>("/api/site/unified/search?" + key, {
      signal: controller.signal,
    })
      .then((answer) => {
        if (!controller.signal.aborted) save({ key, answer });
      })
      .catch(() => {
        if (!controller.signal.aborted) save({ key });
      })
      .finally(() => clearTimeout(giveUp));
    return () => { clearTimeout(giveUp); controller.abort(); };
  }, [key, q, asTyped, retry]);
  const a = response?.key === key ? response.answer : undefined;
  function refine(field: string, value: string) {
    const next = new URLSearchParams(params);
    if (value) next.set(field, value);
    else next.delete(field);
    // Changing a filter does not change what was asked.
    showPrompt({ url: next.toString(), question });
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
    // A country whose regulators we do not cover has no regulators to list.
    p.codes.join(" + ") || (want === "country" && a?.context?.places.every((place) => !place.covered) ? "" : "All " + ASK_REGULATOR_CODES.length + " regulators"),
    p.countries.map((code) => (regions.includes(code) ? code : (getCountryByIso2(code)?.name ?? code))).join(" + "),
    p.controlCodes.map((code) => RULE_TOPICS[code] ?? formatBreachCategory(code)).join(" or "),
    p.topics.map(formatBreachCategory).join(" or "),
    p.industries.join(" or "),
    p.minimum ? (p.atLeast ? "At least " : "Over ") + money(p.minimum) : "",
    p.maximum ? "Up to " + money(p.maximum) : "",
    period,
  ].filter(Boolean);
  const known = scope === "group" ? (profile?.family.brand ?? p.firm) : p.firm;
  const direct = a ? directAnswer(want, a, { firm: known, fines: kind === "fines", byValue: p.byValue, kind, years: year ? [Number(year)] : p.years }) : "";
  // A new question leaves no window open, and starts from a chart that has something to compare.
  useEffect(() => open(undefined), [key]);
  useEffect(() => {
    if (!a) return;
    const views: [View, number][] = [["regulator", a.regulators.length], ["name", a.names.length], ["sector", a.sectors?.length ?? 0], ["theme", a.themes.length], ["year", a.years.length]];
    const first: View = want === "when" || want === "latest" || want === "years" ? "year" : want === "why" ? "theme" : want === "firms" ? "name" : want === "sectors" ? "sector" : p.codes.length === 1 && !p.firm ? "year" : "regulator";
    look(views.some(([name, rows]) => name === first && rows > 1) ? first : (views.find(([, rows]) => rows > 1)?.[0] ?? first));
  }, [a, want]);
  /** Every place asked about is one whose regulators we do not cover. */
  const nowhere = !!a && !a.n && !p.firm && !!a.context?.places.length && a.context.places.every((place) => !place.covered);
  const noun = KINDS[kind].noun + (a?.n === 1 ? "" : "s");
  const answered = !!q && !asTyped;
  const checking = answered && !unavailable && response?.key !== key;
  const next = a ? followUps(a, p, { year, group: !!profile, want }) : [];
  return (
    <div className="ask px-page">
      <div className={"ask-top" + (answered ? " is-answered" : "")}>
        <PageHead icon={MessageCircleQuestion} title="Ask RegActions" lead="Evidence-backed answers incorporating country, sector, enforcement and regulatory requirements" />
        <div className="ask-top__ask">
          <form
            role="search"
            onSubmit={(e) => {
              e.preventDefault();
              if (draft.trim()) void submit(draft);
            }}
          >
            <Search size={20} aria-hidden="true" />
            <input
              type="search"
              ref={box}
              required
              maxLength={240}
              aria-label="Ask RegActions"
              onFocus={(e) => {
                if (draft && draft === question) e.currentTarget.select();
                warmUp();
              }}
              placeholder={q ? "Ask a follow-up, such as “What about 2024?”" : "Ask about a firm or regulator…"}
              value={draft}
              onChange={(e) => { typing.current = true; write(e.target.value); }}
            />
            {draft && <button type="button" className="ask-clear" aria-label="Clear the question" onClick={() => { typing.current = false; write(""); box.current?.focus(); }}><X size={16} aria-hidden="true" /></button>}
            <button className="px-button px-button--primary" aria-busy={reading}>
              {reading ? "Reading…" : "Ask"}
            </button>
          </form>
          {answered && (
            <div className="ask-scope" role="group" aria-label="Scope">
              {p.firm && (
                <SelectField icon={Users} label="Scope" disabled={reading} value={scope} onChange={(value) => refine("scope", value)}>
                  <option value="company">{profile?.name ?? "This name only"}</option>
                  {profile && <option value="verified">Documented group</option>}
                  <option value="group">All related names</option>
                </SelectField>
              )}
              <SelectField icon={CalendarDays} label="Years" disabled={reading} value={year} onChange={(value) => refine("period", value)}>
                <option value="">{p.years.length ? "As asked" : "All years"}</option>
                {Array.from({ length: date - 1999 }, (_, i) => <option key={i}>{date - i}</option>)}
              </SelectField>
              <SelectField icon={Gavel} label="Type" disabled={reading} value={kind} onChange={(value) => refine("kind", value)}>
                {Object.entries(KINDS).map(([value, { option }]) => <option key={value} value={value}>{option}</option>)}
              </SelectField>
            </div>
          )}
          <p className="px-note">
            {answered && <>Type a follow-up such as “What about 2024?”{profile ? " or “Wider group”" : " or “Just AML”"}. </>}
            Use public names only. Questions appear in the page address. We keep the ones Ask can’t fully answer for 90 days, without who asked. <Link to="/privacy">Privacy</Link>
          </p>
        </div>
      </div>
      {message && (
        <div role="alert" className="ask-note">
          <p>{message}{q && !asTyped && response ? " Your last answer is still below." : ""}</p>
          {choices.length > 0 && (
            <div className="ask-chips">
              {choices.map((choice) => (
                <button type="button" className="px-button" key={choice.next} onClick={() => { typing.current = false; go(asTyped ? carry(choice.next) : choice.next, new URLSearchParams(choice.next).get("q") || choice.label, choice.notes); }}>
                  {choice.label}{choice.n > 0 && ` · ${choice.n.toLocaleString("en-GB")} ${choice.n === 1 ? "record" : "records"}`}
                </button>
              ))}
            </div>
          )}
        </div>
      )}
      {reading && !message && asTyped && <Preparing>Reading your question…</Preparing>}
      {q && (
        <div className="ask-conversation">
          <button type="button" className="px-button px-button--small" onClick={reset}>New question</button>
          {history.length > 0 && (
            <details>
              <summary>Earlier questions ({history.length})</summary>
              {history.map((t, i) => (
                <button
                  type="button"
                  className="px-row"
                  key={t.url + i}
                  onClick={() => {
                    say("");
                    typing.current = false;
                    showPrompt(t);
                    set(new URLSearchParams(t.url));
                    remember(history.slice(0, i));
                  }}
                >
                  <span className="px-row__text"><strong>{t.question}</strong><span>{t.answer}</span></span>
                </button>
              ))}
            </details>
          )}
        </div>
      )}
      {(!q || (asTyped && !reading && message)) && (
        <section className="px-panel">
          <h2>Try a question</h2>
          <p className="ask-lead">
            Ask in your own words. Short names work, and I’ll check with you if
            I’m not sure which company you mean.
          </p>
          <div className="ask-examples">
            {examples.map((s) => (
              <Link className="px-row" key={s} to={askPath(s)} onClick={() => { typing.current = false; }}>
                <span className="px-row__text"><strong>{s}</strong></span>
                <ArrowUpRight size={18} aria-hidden="true" />
              </Link>
            ))}
          </div>
          <details>
            <summary>What can I ask?</summary>
            <p>
              Fines and other action by firm, regulator, country, year, topic, type
              of firm or amount. What the rules require, such as “What are the
              KYC requirements in the UK?”. How risky a country is, such as “How
              risky is Panama?”. Ask about one firm at a time. If a name
              isn’t found, I’ll suggest close matches. Follow-ups such as “what
              about 2024?” keep the rest of your question.
            </p>
          </details>
        </section>
      )}
      {answered && (
        <div className={"ask-split" + (a?.n || checking ? "" : " is-single") + (reading ? " is-reading" : "")} aria-busy={reading || checking}>
          <section className="px-panel ask-answer" aria-labelledby="ask-question">
            <h2 id="ask-question" className="ask-question">{question.charAt(0).toUpperCase() + question.slice(1)}</h2>
            <p className="ask-labels">{labels.join(" · ")}</p>
            {notes.q === q && notes.notes.map((text) => <p key={text} className="px-note">{text}</p>)}
            {checking ? (
              <Waiting rows={9}>Checking the records…</Waiting>
            ) : !a ? (
              <p role="status">
                {unavailable ? (
                  "No documented group for this firm. Choose This name only or All related names."
                ) : (
                  <button type="button" className="px-button" onClick={() => again((x) => x + 1)}>
                    Couldn’t load records. Try again
                  </button>
                )}
              </p>
            ) : (
              <>
                {want === "rules" && a.context && <AskRules context={a.context} asked />}
                {direct && <p className="ask-direct"><strong>{direct}</strong></p>}
                {direct && a && isOutcome(kind) && recordWords(kind, a).map((said) => (
                  <blockquote className="ask-said" key={said.id}>
                    <p>“{said.text}”</p>
                    <footer>{said.source}</footer>
                  </blockquote>
                ))}
                {(want === "rules" || want === "country") && !nowhere && <h2>{want === "rules" ? "Related enforcement" : "Enforcement by its regulators"}</h2>}
                {!nowhere && <div className={"ask-figure" + (direct || want === "rules" ? " is-small" : "")} aria-live="polite">
                  <strong>{a.n.toLocaleString("en-GB")}</strong>
                  <span>{noun}</span>
                </div>}
                {a.n > 0 && (
                  <p>
                    {a.priced > 0 && <><b>{money(a.total)}</b> disclosed{a.n > 1 ? ` across ${count(a.priced)}` : ""}. </>}
                    {a.n === 1 && a.appealed ? "The fine is still being appealed, so it has no amount here yet. " : a.n === 1 && !a.priced ? "The record gives no usable amount in pounds. " : a.n > a.priced && `${count(a.n - a.priced)} without a usable amount in pounds${a.appealed ? `, ${a.appealed === a.n - a.priced ? "" : `${a.appealed.toLocaleString("en-GB")} of them `}because ${a.appealed === 1 ? "the fine is" : "the fines are"} still being appealed` : ""}. `}
                    {a.n > 1 && (a.repeats
                      ? `${count(a.sharing ?? a.repeats + 1)} share a regulator, date and amount with another, so there may be nearer ${(a.n - a.repeats).toLocaleString("en-GB")} separate cases.`
                      : "Each is one record per regulator and case, which is not always a separate event.")}
                  </p>
                )}
                {!!a.unclear && kind === "fines" && (
                  <p className="px-note">
                    We also hold {p.firm ? <>{count(a.unclear, "other record")} under this name that do not clearly state a fine on {known}</> : <>{count(a.unclear, "other matching record")} without a clearly stated fine</>}.{" "}
                    <button type="button" className="px-link" onClick={() => refine("kind", "actions")}>See all {(a.n + a.unclear).toLocaleString("en-GB")}</button>
                  </p>
                )}
                {!!a.unsectored && (
                  <p className="px-note">
                    {count(a.unsectored, "more record")} {a.unsectored === 1 ? "matches" : "match"} the rest of your question but {a.unsectored === 1 ? "does" : "do"} not say what type of firm it was.{" "}
                    <button type="button" className="px-link" onClick={() => {
                      const next = new URLSearchParams(params);
                      next.set("q", describe({ ...p, industries: [] }));
                      go(next.toString(), "All types of firm");
                    }}>See every type of firm</button>
                  </p>
                )}
                {!a.n && !nowhere && (
                  <p>
                    {a.wider ? (
                      <>
                        Nothing matches every part of that question, but we hold{" "}
                        {a.wider.n.toLocaleString("en-GB")} enforcement{" "}
                        {a.wider.n === 1 ? "record" : "records"} for {known}.{" "}
                        <button type="button" className="px-link" onClick={() => {
                          const next = new URLSearchParams({ ask: "1", q: a.wider!.q });
                          if (scope !== "company") next.set("scope", scope);
                          typing.current = false;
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
                {reply?.key === key && (
                  <div id="ask-reply" className="ask-reply" tabIndex={-1} role="status">
                    <h3>{REPLIES[reply.about]}</h3>
                    <button type="button" className="ask-clear" aria-label="Close this reply" onClick={() => answerWith(undefined)}><X size={16} aria-hidden="true" /></button>
                    {reply.about === "ask-comparison" ? <RegulatorComparison a={a} /> : reply.about === "ask-themes" ? <RecurringThemes a={a} open={open} /> : reply.about === "ask-lessons" ? <Lessons a={a} open={open} /> : <WithoutLargest a={a} />}
                  </div>
                )}
                {a.n > 0 && <KeyInsights a={a} p={p} year={year} open={open} />}
                {next.length > 0 && (
                  <div className="ask-follow">
                    <h2>Suggested follow-ups</h2>
                    <div className="ask-chips">
                      {next.map(({ label, focus }) => (
                        <button type="button" className="px-button px-button--small" key={label} onClick={() => (focus ? show(focus) : void submit(label))}>{label}</button>
                      ))}
                    </div>
                  </div>
                )}
                <details className="ask-counted">
                  <summary>How this answer was counted</summary>
                  <p>
                    {a.n === 1 ? "This is one record" : "Each is one record"} per regulator and public case reference.{" "}
                    {kind === "fines" && "Fines are found from penalty wording, classifications and FCA fine amounts. Some languages or notices may not identify a fine. "}
                    Totals leave out unconfirmed figures and may include joint awards.
                  </p>
                  {typeof a.companyCount === "number" && (
                    <p>{count(a.companyCount)} matched {p.firm} itself. The other {(a.n - a.companyCount).toLocaleString("en-GB")} matched separately named companies in the documented group.</p>
                  )}
                  {!!a.held && (
                    <p>
                      One possible duplicate is left out: a 2024 record appears to describe the{" "}
                      <a href="https://www.federalreserve.gov/newsevents/pressreleases/enforcement20230719a.htm" target="_blank" rel="noopener noreferrer">July 2023 Federal Reserve decision</a>.
                    </p>
                  )}
                  {p.controlCodes.length > 0 && <p>Control matches come from indexed case summaries or reviewed source passages. Recent cases may not be included yet.</p>}
                  {p.firm && <Ownership firm={p.firm} scope={scope} />}
                </details>
              </>
            )}
          </section>
          {checking && <section className="px-panel ask-explore" aria-hidden="true"><Bones rows={12} /></section>}
          {a?.n === 1 && a.records[0] && (
            <section className="px-panel ask-explore" id="ask-records" tabIndex={-1} aria-label="The matching record">
              <RecordDetail record={a.records[0]} />
              <button type="button" className="px-button" onClick={() => open({})}>Open or export this record</button>
            </section>
          )}
          {a && a.n > 1 && <AskExplore a={a} firm={p.firm} byValue={p.byValue} view={view} onView={look} open={open} />}
        </div>
      )}
      {answered && a?.context && (a.context.places.length > 0 || (want !== "rules" && a.context.rules.length > 0)) && (
        <div className="ask-context">
          {want !== "rules" && a.context.rules.length > 0 && <div className="px-panel"><AskRules context={a.context} asked={false} /></div>}
          {a.context.places.length > 0 && <div className="px-panel"><AskCountries context={a.context} /></div>}
        </div>
      )}
      {a && behind && <AskRecords base={key} answer={a} scope={labels.join(" · ")} start={behind} onClose={() => open(undefined)} />}
      <p>
        <Link className="px-link" to="/search">Explore individual actions and controls</Link>
      </p>
    </div>
  );
}
