import { ExternalLink, Info } from "lucide-react";
import type { CountryRiskContextEvidence } from "../../data/countryRiskContext.js";
import {
  CRIME_EXPOSURE_LIMITS,
  CRIME_EXPOSURE_RULE,
  FBI_SOURCE_URL,
  FBI_YEAR,
  getCrimeExposure,
  WCI_SOURCE_URL,
  WCI_SURVEY_YEAR,
} from "../../data/crimeExposure.js";
import "./crimeExposure.css";

/** A separate rating, shown beside the country-risk score and never part of it. */
export function CrimeExposureSection({ iso2, name, context }: { iso2: string; name: string; context?: CountryRiskContextEvidence }) {
  const exposure = getCrimeExposure(iso2);
  return (
    <section className="cx-open" id="cx-sec-crime" aria-labelledby="crime-exposure-heading">
      <h2 className="cx-open__title" id="crime-exposure-heading">Crime exposure</h2>
      <div className="cx-card cx-crime">
        <div className="cx-crime__rating">
            <span className={`cx-crime__pill cx-crime__pill--${exposure.level}`}>{exposure.level==="not-rated" ? "No comparable rating" : exposure.label}</span>
          <p>{exposure.basis}</p>
        </div>
        <div className="cx-crime__facts">
          {exposure.facts.length > 0 ? (
            <ul aria-label={`Crime exposure facts for ${name}`}>
              {exposure.facts.map((fact) => <li key={fact}>{fact}</li>)}
            </ul>
          ) : context?.source && context.value ? (
            <>
              <strong>{context.label}</strong>
              <p>{context.value.label}</p>
              <p><a href={context.source.url} target="_blank" rel="noopener noreferrer">
                {context.source.provider} · {context.source.effectiveAt}
              </a></p>
              <p>{context.limitation}</p>
            </>
          ) : <p>There is no comparable fraud figure for {name} in these sources.</p>}
        </div>
        <p className="cx-crime__note">
          <Info size={12} aria-hidden="true" /> This is separate from the risk score and does not change it.
        </p>
        <details className="cx-meth__details cx-crime__how">
          <summary>How we rate this, and the sources</summary>
          <p>{CRIME_EXPOSURE_RULE}</p>
          <p>{CRIME_EXPOSURE_LIMITS}</p>
          <p>
            <a href={WCI_SOURCE_URL} target="_blank" rel="noopener noreferrer">World Cybercrime Index, Bruce and others, {WCI_SURVEY_YEAR} survey <ExternalLink size={11} aria-hidden="true" /></a>{" "}
            (<a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener noreferrer">CC BY 4.0</a>; the High and Medium ratings are ours).{" "}
            <a href={FBI_SOURCE_URL} target="_blank" rel="noopener noreferrer">FBI Internet Crime Report {FBI_YEAR}, page 24 <ExternalLink size={11} aria-hidden="true" /></a>.
          </p>
        </details>
      </div>
    </section>
  );
}
