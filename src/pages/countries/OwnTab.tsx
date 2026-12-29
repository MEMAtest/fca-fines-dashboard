import "../../styles/own-ratings.css";
import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { PencilLine, RefreshCw, TriangleAlert } from "lucide-react";
import { signedInEmail } from "../../account/accountApi.js";
import { requireSignIn } from "../../account/exportAccess.js";
import { loadOwnRatings, useOwnRatings } from "../../account/ownRatingsStore.js";
import { CountryFinder } from "../../components/CountryFinder.js";
import { CountryFlag } from "../../components/CountryFlag.js";
import { OwnRatingDialog } from "../../components/OwnRatingDialog.js";
import { RiskPill } from "../../components/risk/RiskPill.js";
import type { Country } from "../../data/countries.js";
import { formatDate, type CountryIndexEntry } from "../../data/countryView.js";
import { inForce, OWN_LEVEL_LABEL, reasonsToLook } from "../../data/ownRatings.js";
import { seenToday } from "../../data/seenToday.js";
import { unscoredStatusLabel } from "../../data/unscoredStatus.js";
import { countryPath } from "./data.js";

/** The firm's own country list: only the countries it rates for itself. All others keep our rating. */
export function OwnTab({ index }: { index: CountryIndexEntry[] }) {
  const own = useOwnRatings();
  const [editing, setEditing] = useState<Country | null>(null);
  const today = new Date().toISOString().slice(0, 10);
  const rows = useMemo(() => {
    const mine = inForce(own.decisions);
    return index.flatMap((entry) => {
      const decision = mine.get(entry.country.iso2);
      return decision ? [{ entry, decision, look: reasonsToLook(decision, seenToday(entry.country.iso2), today) }] : [];
    }).sort((a, b) => Number(b.look.length > 0) - Number(a.look.length > 0) || a.entry.country.name.localeCompare(b.entry.country.name));
  }, [index, own.decisions, today]);
  const flagged = rows.filter((row) => row.look.length).length;

  return (
    <section className="own" aria-labelledby="own-title">
      <div className="own-head">
        <div>
          <h2 id="own-title">Your own country list</h2>
          <p>Rate a country yourself where your firm sees it differently, and keep the reason. We tell you here when our rating or an official list changes after you decide.</p>
        </div>
        <CountryFinder id="own-finder" entries={index} label="Rate a country" placeholder="Rate a country…" onChoose={(entry) => setEditing(entry.country)} />
      </div>

      {own.state === "loading" && <p className="own-empty" role="status">Checking your account…</p>}
      {own.state === "failed" && <p className="own-empty" role="alert">We could not read your list just now. Nothing is lost. <button type="button" className="px-link" onClick={() => void loadOwnRatings()}><RefreshCw size={15} aria-hidden="true" /> Try again</button></p>}
      {own.state === "signed-out" && <p className="own-empty">Your list is kept in a free account. Pick a country above to start, or <button type="button" className="px-link" onClick={() => void requireSignIn("rating")}>sign in to see yours</button>.</p>}
      {own.state === "ready" && rows.length === 0 && <p className="own-empty">You have not set any ratings yet, so every country keeps the RegActions rating. Pick one above to start.</p>}
      {rows.length > 0 && (
        <>
          <p className="own-count" role="status">{rows.length} {rows.length === 1 ? "country" : "countries"} rated by you. {flagged ? `${flagged} worth another look.` : "Nothing has changed since you decided."}</p>
          <table className="own-table">
            <thead><tr><th scope="col">Country</th><th scope="col">RegActions</th><th scope="col">Yours</th><th scope="col">Your reason</th><th scope="col">Decided</th><th scope="col"><span className="sr-only">Change</span></th></tr></thead>
            <tbody>
              {rows.map(({ entry, decision, look }) => (
                <tr key={entry.country.iso2} className={look.length ? "is-flagged" : undefined}>
                  <th scope="row"><Link to={countryPath(entry.country)}><CountryFlag iso2={entry.country.iso2} size="sm" /> {entry.country.name}</Link></th>
                  <td data-label="RegActions">{entry.score !== null && <b>{entry.score.toFixed(1)}</b>} <RiskPill band={entry.band} missing={unscoredStatusLabel(entry.country.iso2)} /></td>
                  <td data-label="Yours"><span className="own-level" data-level={decision.level}>{OWN_LEVEL_LABEL[decision.level!]}</span></td>
                  <td className="own-reason">{decision.reason}{look.length > 0 && <strong><TriangleAlert size={15} aria-hidden="true" /> {look.join(". ")}.</strong>}</td>
                  <td data-label="Decided">{formatDate(decision.at.slice(0, 10))}{decision.reviewOn && <small>Review by {formatDate(decision.reviewOn)}</small>}</td>
                  <td><button type="button" className="px-button" onClick={() => setEditing(entry.country)} aria-label={`Change your rating for ${entry.country.name}`}><PencilLine size={16} aria-hidden="true" /> Change</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
      {own.state === "ready" && <p className="own-note">Signed in as {signedInEmail()}. Only this account sees the list. To share it, use Download Excel: it includes your ratings, reasons and every past decision.</p>}
      {editing && <OwnRatingDialog country={editing} onClose={() => setEditing(null)} />}
    </section>
  );
}
