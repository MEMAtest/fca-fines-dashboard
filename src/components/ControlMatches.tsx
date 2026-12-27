import type { FineRecord } from "../types.js";
import "../styles/control-matches.css";

type ControlMatch = NonNullable<FineRecord["control_matches"]>[number];

const foundIn = (match: ControlMatch) =>
  match.basis === "official_passage" ? "in the official notice" : "in our case summary";

/** One quiet line saying why a case came up, with the exact wording a click away. */
export function ControlMatches({ matches }: { matches: ControlMatch[] }) {
  const labels = [...new Set(matches.map((match) => match.label))].join(", ");
  const places = [...new Set(matches.map(foundIn))].join(" and ");
  return (
    <details className="control-why">
      <summary><span>Why this matched:</span> {labels}, {places}</summary>
      <ul>
        {matches.map((match, index) => (
          <li key={`${match.code}-${match.basis}-${index}`}>
            <b>{match.label}, {foundIn(match)}</b>
            <blockquote>{match.passage}</blockquote>
            {(match.matchedConcept || match.matchReasons?.length) ? (
              <small>{[match.matchedConcept ? `Matched on: ${match.matchedConcept}` : null, ...(match.matchReasons ?? [])].filter(Boolean).join(" · ")}</small>
            ) : null}
            {(match.respondent || match.locator) ? (
              <small>{[match.respondent ? `Respondent: ${match.respondent}` : null, match.locator ? `Location in source: ${match.locator}` : null].filter(Boolean).join(" · ")}</small>
            ) : null}
            {match.sourceUrl ? <a href={match.sourceUrl} target="_blank" rel="noreferrer">Open source document</a> : null}
          </li>
        ))}
      </ul>
    </details>
  );
}
