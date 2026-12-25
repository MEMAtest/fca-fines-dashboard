import { ExternalLink } from "lucide-react";
import { useSEO } from "../hooks/useSEO.js";
import {
  REGULATORY_SIGNAL_COUNTRY_COUNT,
  REGULATORY_SIGNAL_GENERATED_AT,
  REGULATORY_SIGNAL_SOURCE_DIRECTORY_URLS,
} from "../data/regulatorySignal.js";
import { listRegulatorySignalCountries } from "../data/regulatorySignal.js";
import { getCountryByIso2, countrySlug } from "../data/countries.js";
import { RegulatoryEvidenceLadder } from "../components/RegulatoryEvidenceLadder.js";
import "../styles/about.css";

export function RegulatoryTransparency() {
  useSEO({
    title: "Regulatory Ecosystem and Transparency Evidence | RegActions",
    description: `Evidence-first map of financial regulators, official publication access and RegActions enforcement coverage across ${REGULATORY_SIGNAL_COUNTRY_COUNT} jurisdictions. The Transparency Index is not scored.`,
    keywords: "financial regulators by country, regulatory ecosystem, enforcement publication transparency, regulator coverage",
    canonicalPath: "/countries/regulatory-transparency",
    ogType: "article",
  });
  const countries = listRegulatorySignalCountries();
  return (
    <div className="about-page">
      <section className="about-hero">
        <div className="about-hero__grid"><div className="about-hero__content">
          <h1>Regulatory ecosystem and enforcement visibility</h1>
          <p>
            Find each country’s financial regulators, what they oversee and where they publish their decisions.
            This directory does not measure regulator effectiveness or change country risk scores.
          </p>
          <p><strong>Transparency Index:</strong> not scored.</p>
        </div></div>
      </section>
      <section className="about-section">
        <h2>What is included</h2>
        <ul>
          <li>Directory entries for {REGULATORY_SIGNAL_COUNTRY_COUNT} jurisdictions.</li>
          <li>Official authorities across central banking, prudential supervision, securities, insurance, pensions and financial intelligence.</li>
          <li>Official websites and links to country profiles. An official link does not necessarily mean the regulator’s cases are tracked on RegActions.</li>
        </ul>
        <p>If we haven’t found published decisions, that doesn’t mean the regulator took no action.</p>
      </section>
      <section className="about-section">
        <h2>Browse jurisdiction evidence</h2>
        <div className="cx-sources">
          {countries.map((country) => {
            const resolvedCountry = getCountryByIso2(country.iso2);
            const countryHref = resolvedCountry ? `/countries/${countrySlug(resolvedCountry)}` : "/countries";
            return (
            <article key={country.iso2} className="cx-source-card cx-source-card--evidence">
              <a className="cx-source-card__link" href={countryHref}>
                <div className="cx-source-card__name">{country.name} · {country.iso2}</div>
              </a>
              <RegulatoryEvidenceLadder country={country} compact fullEvidenceHref={countryHref} />
            </article>
          );})}
        </div>
      </section>
      <section className="about-section">
        <h2>Official directory sources</h2>
        <ul>{REGULATORY_SIGNAL_SOURCE_DIRECTORY_URLS.map((url) => <li key={url}><a href={url} target="_blank" rel="noopener noreferrer" style={{ overflowWrap: "anywhere" }}>{url} <ExternalLink size={11} /></a></li>)}</ul>
        <p>Research snapshot generated {REGULATORY_SIGNAL_GENERATED_AT.slice(0, 10)}. Download per-country evidence from each country page or the read-only API.</p>
      </section>
    </div>
  );
}

export default RegulatoryTransparency;
