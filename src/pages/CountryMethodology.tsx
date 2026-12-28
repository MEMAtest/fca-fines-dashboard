import { useEffect, type ReactNode } from "react";
import { Link, useLocation } from "react-router-dom";
import { ArrowLeft, ExternalLink } from "lucide-react";
import { useSEO } from "../hooks/useSEO.js";
import {
  COUNTRY_RISK_V3_METHODOLOGY_VERSION,
  COUNTRY_RISK_V3_PILLAR_WEIGHTS,
} from "../data/countryRiskV3.js";
import { COUNTRY_RISK_V3_PILLAR_LABELS } from "../data/countryRiskV3Presentation.js";
import { CONFLICT_LIMITS, CONFLICT_RULE, UCDP_CITATION, UCDP_SOURCE_URL } from "../data/conflictExposure.js";
import { CRIME_EXPOSURE_LIMITS, CRIME_EXPOSURE_RULE, FBI_SOURCE_URL, FBI_YEAR, WCI_SOURCE_URL } from "../data/crimeExposure.js";
import { EU_HIGH_RISK_AND_BROAD_SANCTIONS_MINIMUM, EU_HIGH_RISK_MINIMUM } from "../data/countryRiskMinimumScore.js";
import { EU_HIGH_RISK_SOURCE_URL } from "../data/euHighRiskList.js";
import { countryRiskSourcesForMethodology } from "../data/countryRiskSources.js";
import "../styles/premium.css";
import "../styles/methodology.css";

const percent = (value: number) => `${Math.round(value * 100)}%`;
const CURRENT_COUNTRY_RISK_SOURCES = countryRiskSourcesForMethodology("v3");

/** A closed section with its question on the lid. A link to its #id opens it. */
function Section({ title, id, children }: { title: string; id?: string; children: ReactNode }) {
  return (
    <details className="meth__section" id={id}>
      <summary><h2>{title}</h2></summary>
      <div className="meth__body">{children}</div>
    </details>
  );
}

export function CountryMethodology() {
  useSEO({
    title: "Country Risk Score v3 Methodology | RegActions",
    description:
      "How RegActions calculates country risk from FATF evaluations and World Bank governance data, when a minimum score applies, and how crime exposure is rated separately.",
    keywords: "country risk methodology, AML country risk, FATF effectiveness, beneficial ownership, sanctions overlay",
    canonicalPath: "/countries/methodology",
    ogType: "article",
  });

  const { hash } = useLocation();
  useEffect(() => {
    const target = hash ? document.getElementById(hash.slice(1)) : null;
    if (!(target instanceof HTMLDetailsElement)) return;
    target.open = true;
    target.scrollIntoView?.({ block: "start" });
  }, [hash]);

  return (
    <div className="px-page meth">
      <Link to="/countries" className="meth__back"><ArrowLeft size={16} /> Countries</Link>
      <header className="meth__header">
        <h1>Country Risk Score</h1>
        <p>
          The score estimates underlying jurisdiction risk on a 0–10 scale. Higher means greater
          risk. Legal restrictions such as sanctions are shown separately because they answer a
          transaction question, not the same question as intrinsic country risk.
        </p>
        <p className="meth__version">Current methodology · {COUNTRY_RISK_V3_METHODOLOGY_VERSION}</p>
      </header>

      <section className="meth__summary">
        <h2>What the score considers</h2>
        <div className="meth__rows">
          {(Object.keys(COUNTRY_RISK_V3_PILLAR_LABELS) as Array<keyof typeof COUNTRY_RISK_V3_PILLAR_LABELS>).map((key) => (
            <div className="meth__row" key={key}>
              <div className="meth__name">{COUNTRY_RISK_V3_PILLAR_LABELS[key]} · {percent(key === "icrg" ? 0.65 : COUNTRY_RISK_V3_PILLAR_WEIGHTS[key])}</div>
              <div className="meth__desc">
                {key === "effectiveness" && "FATF evidence of how effectively the national system prevents money laundering and terrorist financing across the 11 Immediate Outcomes."}
                {key === "safeguards" && "FATF technical compliance across Recommendations 1–40, excluding recommendations explicitly marked not applicable."}
                {key === "governance" && "The six inverted World Bank governance dimensions: control of corruption, rule of law, regulatory quality, government effectiveness, political stability, and voice and accountability."}
                {key === "icrg" && "A FATF public determination used only where the jurisdiction has no mutual evaluation. It substitutes for the missing FATF effectiveness and safeguards pillars; it is not an additional overlay."}
              </div>
            </div>
          ))}
        </div>
      </section>

      <Section title="How the parts are combined">
        <p className="meth__p">
          Pillar values are combined using unrounded values and rounded only for publication. If
          one pillar is unavailable, the remaining available weights are rebalanced and the result
          is provisional. A governance-only result is published as an indicative governance proxy:
          it remains discoverable but is excluded from exact global ranking. Fewer than two available
          pillars otherwise means no headline score.
        </p>
        <p className="meth__p">
          Each published score includes confidence, a near-threshold flag when it is within 0.2 of
          a band boundary, and a bounded ±20% weight-sensitivity range. This is a transparency aid,
          not a second score.
        </p>
      </Section>

      <Section title="Beneficial ownership">
        <p className="meth__p">
          Beneficial ownership is a visible breakout, not an extra headline weight. It combines
          FATF IO5 effectiveness (60%), Recommendation 24 on companies (20%), and Recommendation
          25 on trusts and other arrangements (20%). A public register alone does not prove that
          accurate, current information is available promptly; register access and coverage are
          shown as separate evidence.
        </p>
      </Section>

      <Section title="Regulatory overlays">
        <div className="meth__rows">
          <div className="meth__row"><strong>Sanctions</strong><span>UN, UK, EU and US country-level programmes are shown as legal overlays that trigger screening and transaction review. They do not add points to the underlying score, but broad sanctions can raise a minimum (see below).</span></div>
          <div className="meth__row"><strong>FATF listing</strong><span>Increased monitoring and call-for-action status are shown with the official required treatment. They do not add points where a mutual evaluation exists. For jurisdictions without a mutual evaluation, the FATF public determination is used as a clearly labelled substitute for the two FATF pillars.</span></div>
          <div className="meth__row"><strong>Context</strong><span>CPI, enforcement volume, tax-list status, FIU membership and register availability help users interpret the result but are not silently double-counted.</span></div>
        </div>
      </Section>

      <Section title="When the score has a minimum" id="minimum-scores">
        <p className="meth__p">
          The score measures a country’s own controls and institutions, so on its own it can
          miss a formal warning from abroad. A country on the{" "}
          <a href={EU_HIGH_RISK_SOURCE_URL} target="_blank" rel="noopener noreferrer">EU high-risk list</a>{" "}
          therefore scores at least {EU_HIGH_RISK_MINIMUM.toFixed(1)}. If the US, UK and EU have also
          all put broad sanctions on it, covering whole sectors or the whole economy, it scores at
          least {EU_HIGH_RISK_AND_BROAD_SANCTIONS_MINIMUM.toFixed(1)}. A minimum only ever raises a
          score, and the country page shows the score before and after.
        </p>
        <p className="meth__p">
          Changes the EU has proposed count only once
          they are in force.
        </p>
      </Section>

      <Section title="Crime exposure" id="crime-exposure">
        <p className="meth__p">
          Crime exposure is a separate rating beside the score. It never changes the score.{" "}
          {CRIME_EXPOSURE_RULE} {CRIME_EXPOSURE_LIMITS}
        </p>
        <p className="meth__p">
          Sources: <a href={WCI_SOURCE_URL} target="_blank" rel="noopener noreferrer">World Cybercrime Index</a>{" "}
          (Bruce and others, PLOS ONE 2024, CC BY 4.0) and the{" "}
          <a href={FBI_SOURCE_URL} target="_blank" rel="noopener noreferrer">FBI Internet Crime Report {FBI_YEAR}</a>.
          The High and Medium ratings are ours.
        </p>
      </Section>

      <Section title="Conflict" id="conflict">
        <p className="meth__p">
          Conflict is a separate rating beside the score. It never changes the score.{" "}
          {CONFLICT_RULE} {CONFLICT_LIMITS}
        </p>
        <p className="meth__p">
          Source: <a href={UCDP_SOURCE_URL} target="_blank" rel="noopener noreferrer">{UCDP_CITATION}</a>, CC BY 4.0. The ratings are ours.
        </p>
      </Section>

      <Section title="Sources and freshness">
        <div className="meth__rows">
          {CURRENT_COUNTRY_RISK_SOURCES.map((source) => (
            <div className="meth__row" key={source.id}>
              <div className="meth__name">{source.name}</div>
              <div className="meth__desc">{source.scored ? "Used in the underlying score" : source.id === "fatf-lists" || source.id === "sanctions-regimes" ? "Shown as a legal treatment overlay" : "Shown for context"} · checked {source.cadence}</div>
              <a href={source.sourceUrl} target="_blank" rel="noopener noreferrer">Official source <ExternalLink size={11} /></a>
            </div>
          ))}
        </div>
      </Section>

      <Section title="Historical v2">
        <p className="meth__p">
          The previous sanctions-weighted model remains available for audit and compatibility at{" "}
          <Link to="/countries/methodology/v2">Country Risk Score v2 methodology</Link> and through
          explicit API requests using <code>?methodology=v2</code>. It is not the current public score.
        </p>
      </Section>
    </div>
  );
}

export default CountryMethodology;
