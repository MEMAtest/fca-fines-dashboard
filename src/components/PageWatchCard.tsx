import { useEffect, useId, useMemo, useState, type FormEvent } from "react";
import { Bell, BellRing } from "lucide-react";
import { resolvePageWatch, WATCH_TOPICS, watchTopics, type WatchTopic } from "../data/pageWatch.js";
import { setWatchState, watchState, WATCH_EVENT, type WatchState } from "../utils/pageWatchState.js";
import { InsightDialog } from "./insight/InsightDialog.js";
import { revealSection } from "./SectionTabs.js";
import "../styles/page-watch.css";

export function useWatchState(path: string): WatchState {
  const [state, setState] = useState<WatchState>("off");
  useEffect(() => {
    const read = () => setState(watchState(path));
    read();
    window.addEventListener(WATCH_EVENT, read);
    return () => window.removeEventListener(WATCH_EVENT, read);
  }, [path]);
  return state;
}

/**
 * Header shortcut to the form below; it never claims more than has happened. The form
 * arrives with the page's records, so until then, or if they fail, it opens in a window.
 */
export function PageWatchButton({ path }: { path: string }) {
  const watch = useMemo(() => resolvePageWatch(path), [path]);
  const state = useWatchState(watch?.path ?? path);
  const [inWindow, setInWindow] = useState(false);
  if (!watch) return null;
  const label = state === "on" ? "Watching" : state === "requested" ? "Confirm by email to watch" : "Watch";
  return (<>
    <button
      type="button"
      className={`cx-btn${state === "on" ? " cx-btn--on" : ""}`}
      onClick={() => {
        if (!document.getElementById("email-me")) return setInWindow(true);
        revealSection("email-me", (card) => {
          card.scrollIntoView?.({ behavior: "smooth", block: "center" });
          card.querySelector<HTMLElement>("input, button, a")?.focus({ preventScroll: true });
        });
      }}
    >
      {state === "on" ? <BellRing size={14} aria-hidden="true" /> : <Bell size={14} aria-hidden="true" />} {label}
    </button>
    {inWindow && <InsightDialog title={`Watch ${watch.label}`} onClose={() => setInWindow(false)}><PageWatchCard path={path} id="email-me-window" /></InsightDialog>}
  </>);
}

const EVERY_TOPIC = WATCH_TOPICS.map((topic) => topic.id);

/** Tick boxes for what to hear about. The last one cannot be unticked: an alert about nothing is not an alert. */
export function WatchTopics({ value, onChange }: { value: WatchTopic[]; onChange: (next: WatchTopic[]) => void }) {
  return (
    <fieldset className="page-watch__topics">
      <legend>Tell me about</legend>
      {WATCH_TOPICS.map((topic) => {
        const on = value.includes(topic.id);
        return (
          <label key={topic.id}>
            <input type="checkbox" checked={on} disabled={on && value.length === 1}
              onChange={() => onChange(on ? value.filter((id) => id !== topic.id) : EVERY_TOPIC.filter((id) => id === topic.id || value.includes(id)))} />
            <span>{topic.label}</span>
          </label>
        );
      })}
    </fieldset>
  );
}

export function PageWatchCard({ path, id = "email-me" }: { path: string; id?: string }) {
  const [topics, setTopics] = useState<WatchTopic[]>(EVERY_TOPIC);
  const watch = useMemo(() => resolvePageWatch(path, watchTopics(topics)), [path, topics]);
  const state = useWatchState(watch?.path ?? path);
  const [email, setEmail] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [sentTo, setSentTo] = useState("");
  const [again, setAgain] = useState(false);
  const inputId = useId();
  useEffect(() => { setError(""); setSentTo(""); setAgain(false); }, [path]);
  if (!watch) return null;

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setSending(true);
    setError("");
    try {
      const response = await fetch("/api/monitors/subscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind: "page_watch", email: email.trim(), scope: watch.countries.length ? { path: watch.path, topics } : { path: watch.path } }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || "We could not send the confirmation email. Please try again.");
      setSentTo(email.trim());
      if (state !== "on") setWatchState(watch.path, "requested");
    } catch (cause) {
      setError(cause instanceof Error && cause.message !== "Failed to fetch" ? cause.message : "We could not send the confirmation email. Please try again.");
    } finally {
      setSending(false);
    }
  };

  return (
    <section className="page-watch" id={id} aria-labelledby={`${inputId}-title`}>
      <h2 className="page-watch__title" id={`${inputId}-title`}>
        {state === "on" ? <BellRing size={16} aria-hidden="true" /> : <Bell size={16} aria-hidden="true" />}
        {state === "on" ? `Watching ${watch.label}` : "Email me when this changes"}
      </h2>
      {sentTo ? (
        <p className="page-watch__done" role="status">
          <strong>Check your inbox.</strong> We sent a link to {sentTo}. Emails start once you confirm it.
        </p>
      ) : (
        <>
          <p className="page-watch__promise">{watch.promise}</p>
          {state === "on" && !again ? (
            <p className="page-watch__small">Use the link in any of our emails to pause or unsubscribe. <button type="button" className="page-watch__again" onClick={() => setAgain(true)}>Use another email address</button></p>
          ) : (
            <form onSubmit={submit}>
              {watch.countries.length > 0 && <WatchTopics value={topics} onChange={setTopics} />}
              <label htmlFor={inputId}>Email address</label>
              <div className="page-watch__row">
                <input id={inputId} type="email" required autoComplete="email" maxLength={254} value={email} onChange={(event) => setEmail(event.target.value)} />
                <button type="submit" disabled={sending}>{sending ? "Sending…" : "Email me"}</button>
              </div>
              {error ? <p className="page-watch__error" role="alert">{error}</p> : null}
              <p className="page-watch__small">No account needed. {watch.countries.length > 0 ? "Change topics or unsubscribe" : "Unsubscribe"} from any email. <a href="/privacy">Privacy</a></p>
            </form>
          )}
        </>
      )}
    </section>
  );
}
