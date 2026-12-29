import "../styles/own-ratings.css";
import { useId, useRef, useState, type FormEvent } from "react";
import { saveOwnRating, useOwnRatings } from "../account/ownRatingsStore.js";
import { formatDate } from "../data/countryView.js";
import type { Country } from "../data/countries.js";
import { historyFor, inForce, localToday, OWN_LEVEL_LABEL, OWN_LEVELS, REASON_MAX, REASON_MIN, reasonsToLook, reviewDateProblem, type OwnLevel } from "../data/ownRatings.js";
import { seenToday } from "../data/seenToday.js";
import { InsightDialog } from "./insight/InsightDialog.js";
import { RiskPill } from "./risk/RiskPill.js";

/** Set a firm's own rating for one country, with a reason, and see every earlier decision. */
export function OwnRatingDialog({ country, onClose }: { country: Country; onClose: () => void }) {
  const own = useOwnRatings();
  const past = historyFor(own.decisions, country.iso2);
  const current = inForce(own.decisions).get(country.iso2);
  const ours = seenToday(country.iso2);
  const look = current ? reasonsToLook(current, ours, localToday()) : [];
  const [level, setLevel] = useState<OwnLevel | "ours" | null>(null);
  const [reason, setReason] = useState("");
  const [reviewOn, setReviewOn] = useState("");
  const [busy, setBusy] = useState(false);
  const sending = useRef(false);
  const date = useRef<HTMLInputElement>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const group = useId();
  const options: Array<[OwnLevel | "ours", string]> = [...OWN_LEVELS.map((id): [OwnLevel, string] => [id, OWN_LEVEL_LABEL[id]]), ...(current ? [["ours", "Go back to the RegActions rating"] as ["ours", string]] : [])];

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (sending.current) return;
    if (!level) return setProblem("Choose a rating.");
    if (reason.trim().length < REASON_MIN) return setProblem("Say why, in a few words.");
    // A half-typed date reads as empty, so ask the field itself.
    const dated = level !== "ours" && (date.current?.validity.badInput || (reviewOn && reviewDateProblem(reviewOn, localToday())));
    if (dated) return setProblem("Choose a review date from today to ten years ahead.");
    sending.current = true;
    setBusy(true);
    setProblem(null);
    const failed = await saveOwnRating({ country: country.iso2, level: level === "ours" ? null : level, reason: reason.trim(), reviewOn: level === "ours" ? null : reviewOn || null });
    sending.current = false;
    setBusy(false);
    if (failed) return setProblem(failed);
    onClose();
  };

  return (
    <InsightDialog className="own-dialog" title={`Your own rating for ${country.name}`} lead="Use it when your firm sees the risk differently. It never changes the RegActions score." onClose={onClose}>
      <dl className="own-now">
        <div><dt>RegActions</dt><dd>{ours.score !== null && <b>{ours.score.toFixed(1)}</b>} <RiskPill band={ours.level} missing="Not scored" /></dd></div>
        <div><dt>Yours</dt><dd>{own.state === "loading" ? "Checking…" : own.state === "failed" ? "We could not read it just now" : current ? <><b>{OWN_LEVEL_LABEL[current.level!]}</b> since {formatDate(current.at.slice(0, 10))}</> : "Not set"}</dd></div>
      </dl>
      {look.length > 0 && <p className="own-look"><b>Worth another look.</b> {look.join(". ")}.</p>}
      <form onSubmit={(event) => void submit(event)} noValidate>
        <fieldset className="own-levels">
          <legend id={group}>Your rating</legend>
          {options.map(([id, label]) => (
            <label key={id} data-level={id}><input type="radio" name={group} checked={level === id} onChange={() => setLevel(id)} /><span>{label}</span></label>
          ))}
        </fieldset>
        <label className="own-field">Why?
          <textarea value={reason} maxLength={REASON_MAX} rows={3} onChange={(event) => setReason(event.target.value)} placeholder="For example: we have no staff there and cannot check documents locally." />
          <small>Leave out customer names. {reason.length} of {REASON_MAX}.</small>
        </label>
        {level !== "ours" && (
          <label className="own-field own-field--date">Look again on (optional)
            <input ref={date} type="date" value={reviewOn} min={localToday()} onChange={(event) => setReviewOn(event.target.value)} />
          </label>
        )}
        {problem && <p className="own-problem" role="alert">{problem}</p>}
        <button type="submit" className="px-button px-button--primary" aria-busy={busy}>{busy ? "Saving…" : own.state === "signed-out" ? "Sign in and save" : "Save my rating"}</button>
      </form>
      {past.length > 0 && (
        <section className="own-past" aria-labelledby={`${group}-past`}>
          <h3 id={`${group}-past`}>Every decision so far</h3>
          <ol>
            {past.map((item) => (
              <li key={item.id}>
                <time dateTime={item.at}>{formatDate(item.at.slice(0, 10))}</time>
                <div><b>{item.level ? OWN_LEVEL_LABEL[item.level] : "Back to the RegActions rating"}</b><p>{item.reason}</p>
                  <small>RegActions that day: {item.seen.score === null ? "not scored" : `${item.seen.score.toFixed(1)}, ${OWN_LEVEL_LABEL[item.seen.level!].toLowerCase()}`}. {item.seen.lists.length ? `On: ${item.seen.lists.join(", ")}.` : "On no official list."}{item.reviewOn ? ` Review by ${formatDate(item.reviewOn)}.` : ""}</small></div>
              </li>
            ))}
          </ol>
        </section>
      )}
    </InsightDialog>
  );
}

export default OwnRatingDialog;
