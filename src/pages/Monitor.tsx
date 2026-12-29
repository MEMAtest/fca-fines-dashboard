import { useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Bell, Pause, Play, Trash2 } from "lucide-react";
import { CountryListEditor } from "../components/CountryListEditor.js";
import { watchlistHref, watchlistPath } from "../data/countryList.js";
import type { Country } from "../data/countries.js";
import { WatchTopics } from "../components/PageWatchCard.js";
import { resolvePageWatch, WATCH_TOPICS, watchTopics } from "../data/pageWatch.js";
import { useSEO } from "../hooks/useSEO.js";
import { setWatchState } from "../utils/pageWatchState.js";
import "../styles/content-page.css";

interface ManagedMonitor {
  label: string;
  scope: { path?: string; topics?: unknown };
  frequency: "daily" | "weekly" | "monthly";
  status: string;
  last_run_at: string | null;
  last_result_count: number;
  new_item_count: number;
}

const STATUS_WORDS: Record<string, string> = { active: "On", paused: "Paused", pending: "Waiting for you to confirm", unsubscribed: "Unsubscribed" };

const TRY_AGAIN = "Something went wrong at our end. Please try again.";
class LinkProblem extends Error { constructor(public unknownLink: boolean) { super("link"); } }

export function Monitor() {
  useSEO({ title: "Manage your email updates | RegActions", description: "Pause, change or stop RegActions email updates." });
  const [params] = useSearchParams();
  const token = params.get("token") || "";
  const status = params.get("status");
  const oneClickUnsubscribe = params.get("action") === "unsubscribe";
  const [monitor, setMonitor] = useState<ManagedMonitor | null>(null);
  const [failed, setFailed] = useState(false);
  const [message, setMessage] = useState(status === "verified" ? "Confirmed. You will get an email when something changes." : "");
  const [editing, setEditing] = useState<Country[] | null>(null);
  const unsubscribed = useRef(false);
  const listArea = useRef<HTMLDivElement>(null);
  const endpoint = `/api/monitors/manage?token=${encodeURIComponent(token)}`;

  const show = (next: ManagedMonitor) => {
    setMonitor(next);
    if (next.scope?.path) setWatchState(next.scope.path, next.status === "active" ? "on" : "off");
  };

  const refresh = async () => {
    const response = await fetch(endpoint);
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new LinkProblem(response.status === 400 || response.status === 404);
    show(data.monitor);
    return data.monitor as ManagedMonitor;
  };

  const unsubscribe = async (current: ManagedMonitor) => {
    const response = await fetch(endpoint, { method: "DELETE" }).catch(() => null);
    if (!response?.ok) return setMessage("We could not unsubscribe you yet. Please use the Unsubscribe button below.");
    show({ ...current, status: "unsubscribed" });
    setMessage("You are unsubscribed. We will not email you about this again.");
  };

  useEffect(() => {
    if (!token) return;
    void refresh().then((current) => {
      if (oneClickUnsubscribe && !unsubscribed.current && current.status !== "unsubscribed") {
        unsubscribed.current = true;
        return unsubscribe(current);
      }
    }).catch((cause) => {
      setFailed(true);
      setMessage(cause instanceof LinkProblem && cause.unknownLink ? "This link no longer works. Sign up again from the page you want to watch." : TRY_AGAIN);
    });
  }, [token]);

  const chooseTopics = async (next: string[]) => {
    if (!monitor) return;
    // Shown at once; put back if it could not be saved.
    setMonitor({ ...monitor, scope: { ...monitor.scope, topics: next } });
    if (!(await update({ topics: next }))) setMonitor(monitor);
  };

  const update = async (payload: Record<string, string | string[]>) => {
    const response = await fetch(endpoint, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) }).catch(() => null);
    if (!response?.ok) {
      const problem = response?.status === 409 ? await response.json().catch(() => null) as { error?: string } | null : null;
      setMessage(problem?.error ? `${problem.error}.` : "We could not save that. Please try again.");
      return false;
    }
    await refresh().then(() => setMessage("Saved."), () => setMessage(TRY_AGAIN));
    return true;
  };

  if (!token) {
    const expired = status === "invalid";
    return (
      <div className="content-page">
        <h1>{expired ? "This link has expired or was already replaced" : "Open the link in your email"}</h1>
        <p>{expired ? "Sign up again from the page you want to watch and we will send a new link." : "Every RegActions update email has a link to pause or unsubscribe."}</p>
        <Link to="/countries">Country risk reports</Link>
      </div>
    );
  }

  const topics = watchTopics(monitor?.scope?.topics);
  const watch = resolvePageWatch(monitor?.scope?.path ?? "", topics);
  const countryWatch = Boolean(watch?.countries.length);
  const ownSchedule = countryWatch || watch?.kind === "scores";
  // The pressed button disappears each time, so the keyboard moves to what took its place.
  const edit = (next: typeof editing) => {
    setEditing(next);
    window.setTimeout(() => (listArea.current?.querySelector<HTMLElement>("textarea") ?? listArea.current?.querySelector("button"))?.focus());
  };
  const saveList = async () => { if (editing?.length && (await update({ list: watchlistPath(editing) }))) edit(null); };
  return (
    <div className="content-page">
      <header>
        <span className="eyebrow"><Bell size={15} aria-hidden="true" /> Email updates</span>
        <h1>{(monitor && (monitor.label.charAt(0).toUpperCase() + monitor.label.slice(1))) || (failed ? "Your email updates" : "Loading…")}</h1>
        {watch ? <p>{watch.promise}</p> : null}
      </header>
      {message ? <p role="status"><strong>{message}</strong></p> : null}
      {monitor ? (
        <section>
          <dl>
            <div><dt>Status</dt><dd>{STATUS_WORDS[monitor.status] ?? monitor.status}</dd></div>
            <div><dt>Last run</dt><dd>{monitor.last_run_at ? new Date(monitor.last_run_at).toLocaleString("en-GB") : "First check is tomorrow morning"}</dd></div>
            {ownSchedule ? null : <>
              <div><dt>Latest results</dt><dd>{monitor.last_result_count}</dd></div>
              <div><dt>New items</dt><dd>{monitor.new_item_count}</dd></div>
            </>}
          </dl>
          {monitor.scope?.path ? <p><Link to={watchlistHref(monitor.scope.path)}>{watch ? "Open the page" : "Open saved evidence scope"}</Link></p> : null}
          {watch?.kind === "list" && monitor.status !== "unsubscribed" && <div ref={listArea}>{editing ? (
            <section aria-label="Change your list">
              <CountryListEditor value={editing} onChange={setEditing} />
              <div className="workspace-page__heading-actions">
                <button className="workspace-button" type="button" disabled={!editing.length} onClick={() => void saveList()}>Save my list</button>
                <button className="workspace-button" type="button" onClick={() => edit(null)}>Cancel</button>
              </div>
            </section>
          ) : <>
            <p>{watch.countries.map((country) => country.name).join(", ")}</p>
            <p><button className="workspace-button" type="button" onClick={() => edit(watch.countries)}>Change my list</button></p>
          </>}</div>}
          {countryWatch && monitor.status !== "unsubscribed" && (
            <WatchTopics value={topics ?? WATCH_TOPICS.map((topic) => topic.id)} onChange={(next) => void chooseTopics(next)} />
          )}
          {ownSchedule || monitor.status === "unsubscribed" ? null : (
            <label>Frequency <select value={monitor.frequency} onChange={(event) => update({ frequency: event.target.value })}>
              <option value="daily">Daily</option><option value="weekly">Weekly</option><option value="monthly">Monthly</option>
            </select></label>
          )}
          <div className="workspace-page__heading-actions">
            {monitor.status === "unsubscribed" ? (
              <button className="workspace-button" type="button" onClick={() => update({ status: "active" })}><Play size={15} aria-hidden="true" /> Start again</button>
            ) : <>
              <button className="workspace-button" type="button" onClick={() => update({ status: monitor.status === "paused" ? "active" : "paused" })}>
                {monitor.status === "paused" ? <Play size={15} aria-hidden="true" /> : <Pause size={15} aria-hidden="true" />} {monitor.status === "paused" ? "Resume" : "Pause"}
              </button>
              <button className="workspace-button" type="button" onClick={() => unsubscribe(monitor)}><Trash2 size={15} aria-hidden="true" /> Unsubscribe</button>
            </>}
          </div>
        </section>
      ) : null}
    </div>
  );
}
