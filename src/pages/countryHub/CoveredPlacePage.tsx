import { useMemo } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, ArrowRight, ExternalLink } from "lucide-react";
import { CountryFinder } from "../../components/CountryFinder.js";
import { CountryFlag } from "../../components/CountryFlag.js";
import { RiskPill } from "../../components/risk/RiskPill.js";
import { buildCountryIndex } from "../../data/countryView.js";
import { relatedRating } from "../../data/coveredPlaceRating.js";
import { coveredPageCopy, coveredPath, type CoveredPlace } from "../../data/coveredPlaces.js";
import { OCCUPIED_RULES } from "../../data/occupiedRegions.js";
import { unscoredStatusLabel } from "../../data/unscoredStatus.js";
import { useSEO } from "../../hooks/useSEO.js";
import "./covered.css";

/** The page for a place with no rating of its own. */
export function CoveredPlacePage({ place }: { place: CoveredPlace }) {
  const copy = coveredPageCopy(place);
  const rating = useMemo(() => relatedRating(place), [place]);
  const index = useMemo(() => buildCountryIndex(), []);
  useSEO({ title: copy.title, description: copy.description, canonicalPath: coveredPath(place), ogType: "website" });
  const territory = place.kind === "territory";
  return (
    <div className="px-page cp-page cv-page cov">
      <nav aria-label="Breadcrumb"><Link className="cv-link" to="/countries"><ArrowLeft size={16} aria-hidden="true" /> All countries</Link></nav>
      <header className="cp-head">
        {/* No flag for a disputed area: choosing one would take a side. */}
        {place.kind === "territory" && place.iso2 && <CountryFlag iso2={place.iso2} size="xl" />}
        <div className="cp-head__text">
          <h1>{place.name}</h1>
          <p>{copy.status}</p>
        </div>
        <div className="cp-head__actions">
          <CountryFinder id="cov-finder" entries={index} label="Go to a country" placeholder="Go to a country…" />
        </div>
      </header>

      <section className="cov-answer" aria-label="Key answer">
        {copy.paragraphs.map((text) => <p key={text}>{text}</p>)}
        {place.slug === "saint-martin" && <p>The Dutch part, <Link to="/countries/sint-maarten">Sint Maarten</Link>, has its own rating.</p>}
      </section>

      {territory ? (
        <section className="cov-rating" aria-label={`${rating.country.name}'s rating`}>
          <CountryFlag iso2={rating.country.iso2} size="lg" />
          <h2>{rating.country.name}'s rating</h2>
          <p className="cov-rating__figure">{rating.score === null ? <b>Not scored</b> : <><b>{rating.score.toFixed(1)}</b> / 10</>}</p>
          <RiskPill band={rating.band} missing={unscoredStatusLabel(rating.country.iso2)} size="lg" />
          <span className="cov-rating__status">{rating.status}</span>
          <Link className="cv-button cv-button--main" to={rating.path}>{copy.linkLabel} <ArrowRight size={16} aria-hidden="true" /></Link>
        </section>
      ) : (
        <p><Link className="cv-button" to={rating.path}>{copy.linkLabel} <ArrowRight size={16} aria-hidden="true" /></Link></p>
      )}

      {place.slug === "crimea" && (
        <section className="cov-rules" aria-labelledby="cov-rules">
          <h2 id="cov-rules">Sanctions on the occupied regions</h2>
          <dl>
            {Object.entries(OCCUPIED_RULES).map(([imposer, rule]) => (
              <div key={imposer}>
                <dt>{imposer}</dt>
                <dd>{rule.where}. <a href={rule.url} target="_blank" rel="noopener noreferrer">{rule.provision} <ExternalLink size={13} aria-hidden="true" /></a></dd>
              </div>
            ))}
          </dl>
          <p><Link className="cv-link" to="/countries/ukraine#rules">What these rules mean for a firm, on Ukraine's page <ArrowRight size={16} aria-hidden="true" /></Link></p>
        </section>
      )}
    </div>
  );
}
