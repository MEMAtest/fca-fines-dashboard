import { useMemo } from "react";
import { Link, useParams } from "react-router-dom";
import { PageWatchCard } from "../components/PageWatchCard.js";
import { bandLabel } from "../data/countryRiskScore.js";
import { formatDate } from "../data/countryView.js";
import { buildScoreUpdates, SCORE_UPDATES_PATH, scoreUpdateSummary, type ScoreMove, type ScoreUpdate } from "../data/scoreUpdates.js";
import {
  NO_LISTING_CHANGES, SCORE_UPDATES_DESCRIPTION, SCORE_UPDATES_HEADING, SCORE_UPDATES_INTRO, SCORE_UPDATES_TITLE,
  scoreUpdateDescription, scoreUpdateHeading, scoreUpdateTitle,
} from "../data/scoreUpdatesPage.js";
import { useSEO } from "../hooks/useSEO.js";
import { NotFound } from "./NotFound.js";
import "../styles/about.css";
import "../styles/score-updates.css";

function Move({ move }: { move: ScoreMove }) {
  return (
    <li className="score-move">
      <div className="score-move__name">
        <Link to={move.href}>{move.name}</Link>
        {move.bandBefore !== move.bandAfter && <small>{bandLabel(move.bandBefore)} to {bandLabel(move.bandAfter).toLowerCase()} risk</small>}
      </div>
      <p className={`score-move__score score-move__score--${move.delta > 0 ? "up" : "down"}`}>
        <span>{move.before.toFixed(1)} to <b>{move.after.toFixed(1)}</b></span>
        <small>{move.delta > 0 ? "Up" : "Down"} {Math.abs(move.delta).toFixed(1)}</small>
      </p>
      <p className="score-move__reason">{move.reason}</p>
    </li>
  );
}

function Update({ update }: { update: ScoreUpdate }) {
  const own = update.moves.filter((move) => !move.ourChange);
  const ours = update.moves.filter((move) => move.ourChange);
  return (
    <>
      <h2>Scores that moved</h2>
      {own.length ? <ul className="score-moves">{own.map((move) => <Move key={move.iso2} move={move} />)}</ul> : <p>No country’s score moved in these weeks.</p>}
      {ours.length > 0 && <><h2>Moved because we changed our method</h2><ul className="score-moves">{ours.map((move) => <Move key={move.iso2} move={move} />)}</ul></>}
      <h2>List changes</h2>
      {update.listings.length
        ? <ul className="score-updates__list">{update.listings.map((event) => <li key={event.title}><b>{event.title}</b>, {formatDate(event.date)}</li>)}</ul>
        : <p>{NO_LISTING_CHANGES}</p>}
      {update.evaluationsWithoutMove.length > 0 && <>
        <h2>New evaluations, same score</h2>
        <ul className="score-updates__list">{update.evaluationsWithoutMove.map((event) => <li key={event.title}>{event.title.split(":")[0]}. {event.detail}</li>)}</ul>
      </>}
    </>
  );
}

export function ScoreUpdates() {
  const { month } = useParams();
  const updates = useMemo(() => buildScoreUpdates(), []);
  const update = month ? updates.find((item) => item.slug === month) : updates[0];
  useSEO({
    title: month && update ? scoreUpdateTitle(update) : SCORE_UPDATES_TITLE,
    description: month && update ? scoreUpdateDescription(update) : SCORE_UPDATES_DESCRIPTION,
    canonicalPath: month && update ? update.path : SCORE_UPDATES_PATH,
  });
  if (!update) return <NotFound />;
  const others = updates.filter((item) => item !== update);
  return (
    <div className="about-page score-updates">
      <section className="about-hero">
        <div className="about-hero__grid"><div className="about-hero__content">
          <p className="about-eyebrow">Score updates</p>
          <h1>{month ? scoreUpdateHeading(update) : SCORE_UPDATES_HEADING}</h1>
          <p>{month ? scoreUpdateSummary(update) : SCORE_UPDATES_INTRO}</p>
        </div></div>
      </section>
      <div className="score-updates__body">
        <article>
          {!month && <p className="score-updates__latest"><Link to={update.path}>{update.title}</Link> {scoreUpdateSummary(update)}</p>}
          <p className="score-updates__dates">Compares our scores on {formatDate(update.from)} and {formatDate(update.to)}.</p>
          <Update update={update} />
        </article>
        <aside>
          <PageWatchCard path={SCORE_UPDATES_PATH} />
          {others.length > 0 && <nav aria-label="Other months"><h2>Other months</h2><ul>{others.map((item) => <li key={item.month}><Link to={item.path}>{item.title}</Link> <small>{scoreUpdateSummary(item)}</small></li>)}</ul></nav>}
          <nav aria-label="Related pages"><h2>Related</h2><ul>
            <li><Link to="/watchlist">Watch your own countries</Link></li>
            <li><Link to="/countries/changes">Every change, by date</Link></li>
            <li><Link to="/countries/methodology">How we score countries</Link></li>
          </ul></nav>
        </aside>
      </div>
    </div>
  );
}
