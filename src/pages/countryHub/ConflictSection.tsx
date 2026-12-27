import { ExternalLink, Info } from "lucide-react";
import {
  CONFLICT_LIMITS,
  CONFLICT_RULE,
  getConflictExposure,
  UCDP_CITATION,
  UCDP_SOURCE_URL,
} from "../../data/conflictExposure.js";
import "./crimeExposure.css";

/** People killed in organised violence, shown beside the score and never part of it. */
export function ConflictSection({ iso2, name }: { iso2: string; name: string }) {
  const conflict = getConflictExposure(iso2);
  return (
    <section className="cx-open" id="cx-sec-conflict" aria-labelledby="conflict-heading">
      <h2 className="cx-open__title" id="conflict-heading">Conflict</h2>
      <div className="cx-card cx-crime cx-conflict">
        <div className="cx-crime__rating">
          <span className={`cx-crime__pill cx-crime__pill--${conflict.level}`}>{conflict.label}</span>
          <p>{conflict.basis}</p>
        </div>
        {conflict.facts.length > 0 && (
          <div className="cx-crime__facts">
            <ul aria-label={`Conflict facts for ${name}`}>
              {conflict.facts.map((fact) => <li key={fact}>{fact}</li>)}
            </ul>
          </div>
        )}
        <p className="cx-crime__note">
          <Info size={12} aria-hidden="true" /> This is separate from the risk score and does not change it.
        </p>
        <details className="cx-meth__details cx-crime__how">
          <summary>How we rate this, and the source</summary>
          <p>{CONFLICT_RULE}</p>
          <p>{CONFLICT_LIMITS}</p>
          <p>
            <a href={UCDP_SOURCE_URL} target="_blank" rel="noopener noreferrer">{UCDP_CITATION} <ExternalLink size={11} aria-hidden="true" /></a>{" "}
            (<a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener noreferrer">CC BY 4.0</a>; the ratings are ours).
          </p>
        </details>
      </div>
    </section>
  );
}
