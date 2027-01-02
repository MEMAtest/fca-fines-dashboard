import { useEffect, type ReactNode } from "react";
import { Link, useLocation } from "react-router-dom";
import { ArrowLeft, ExternalLink } from "lucide-react";
import { useSEO } from "../hooks/useSEO.js";
import { COUNTRY_METHOD_WHAT_CHANGED } from "../data/countryRiskMethodology.js";
import { COUNTRY_RISK_V3_METHODOLOGY_VERSION } from "../data/countryRiskV3.js";
import { COUNTRY_BAND_RULE, COUNTRY_CHECKS_RULE, COUNTRY_METHOD_LABEL, COUNTRY_SCORE_AND_EXPOSURE, COUNTRY_RISK_V3_PILLAR_LABELS, COUNTRY_WEIGHT_PCT } from "../data/countryRiskV3Presentation.js";
import { CONFLICT_LIMITS, CONFLICT_RULE, UCDP_CITATION, UCDP_SOURCE_URL } from "../data/conflictExposure.js";
import { CRIME_EXPOSURE_LIMITS, CRIME_EXPOSURE_RULE, FBI_SOURCE_URL, FBI_YEAR, WCI_SOURCE_URL } from "../data/crimeExposure.js";
import { EU_HIGH_RISK_AND_BROAD_SANCTIONS_MINIMUM, EU_HIGH_RISK_MINIMUM } from "../data/countryRiskMinimumScore.js";
import { EU_HIGH_RISK_SOURCE_URL } from "../data/euHighRiskList.js";
import { countryRiskSourcesForMethodology } from "../data/countryRiskSources.js";
import "../styles/premium.css";
import "../styles/methodology.css";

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
    title: `Country Risk Score v${COUNTRY_RISK_V3_METHODOLOGY_VERSION} Methodology | RegActions`,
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
        <p>{COUNTRY_SCORE_AND_EXPOSURE}</p>
        <p className="meth__version">{COUNTRY_METHOD_LABEL}</p>
      </header>

      <section className="meth__summary">
        <h2>What the score considers</h2>
        <div className="meth__rows">
          {(Object.keys(COUNTRY_RISK_V3_PILLAR_LABELS) as Array<keyof typeof COUNTRY_RISK_V3_PILLAR_LABELS>).map((key) => (
            <div className="meth__row" key={key}>
              <div className="meth__name">{key === "icrg"
                ? "When eligible assessment grades are missing"
                : `${COUNTRY_RISK_V3_PILLAR_LABELS[key]} · ${COUNTRY_WEIGHT_PCT(key)}`}</div>
              <div className="meth__desc">
                {key === "effectiveness" && "FATF evidence of how effectively the national system prevents money laundering and terrorist financing across the 11 Immediate Outcomes."}
                {key === "safeguards" && "FATF technical compliance across Recommendations 1–40, excluding recommendations explicitly marked not applicable."}
                {key === "governance" && "World Bank indicators for corruption control, rule of law, regulatory quality, government effectiveness, and voice and accountability."}
                {key === "stability" && "The World Bank measure of political stability and absence of violence. We count this once, separately from governance."}
                {key === "icrg" && "Where eligible assessment grades are unavailable, a FATF listing can stand in for the missing grades. This is a provisional rating, not an extra penalty."}
              </div>
            </div>
          ))}
        </div>
      </section>

      <Section title="How the parts are combined">
        <p className="meth__p">
          We round each part to one decimal place before applying the weights, then round the total to one decimal place.
          We convert the World Bank figures to risk by subtracting each score from 100 and dividing by ten.
          We average the available governance indicators (at least four of five) before rounding. Neither geography nor income adds points.
        </p>
        <p className="meth__p">{COUNTRY_BAND_RULE}</p>
        <p className="meth__p">
          We give each of the eleven effectiveness outcomes equal weight. High, substantial, moderate and low effectiveness
          correspond to 0, 3.33, 6.67 and 10 risk points. All eleven grades are required. A maximum here does not mean every
          customer poses the highest risk. These points are our interpretation, not FATF risk scores.
        </p>
        <p className="meth__p">
          For full assessments at least five years old we test whether moving effectiveness risk one point either way,
          within 0–10, would change the band after minimums. A follow-up on laws alone does not reset the full assessment date.
          We flag sensitivity without changing the score.
        </p>
        <p className="meth__p">
          Where the evidence is incomplete, the rating is provisional and cannot be lower than Moderate. We redistribute
          the weights of missing parts across those available. A FATF listing can substitute for both assessment parts
          at 65% alongside 35% governance. Where only governance is available, the rating is indicative and excluded from
          exact global ranking. If no evidence is available, we show no score.
        </p>
        <p className="meth__p">
          A rating close to a band boundary can change if the assumptions change. Where meaningful we vary each
          weight by 20% in either direction. We never reduce the result below an applicable minimum.
        </p>
      </Section>

      <Section title="Territories without World Bank figures" id="estimated-governance">
        <p className="meth__p">
          The World Bank publishes no governance figures for some territories, such as the Isle of Man. Where such a
          territory has its own FATF grades, we estimate governance and political stability. We use the weakest figure
          among the parent country and its territories that have one. The rating uses the usual four weights, is marked
          provisional and estimated, and cannot be lower than Moderate.
        </p>
        <p className="meth__p">
          Eighteen jurisdictions outside our main World Bank review now use the World Bank's 2025 figures. Their
          ratings stay provisional.
        </p>
      </Section>

      <Section title="How country risk affects customer checks">
        <p className="meth__p">{COUNTRY_CHECKS_RULE}</p>
        <p className="meth__p">
          The method changed on 1 January 2027. Changes in the weights and the Lower range can change a rating
          without any change in the country. We compare scores only within the same method.
        </p>
        <p className="meth__p">
          On 1 January 2027 we released six territories from an older minimum set of checks: Sint Maarten, Curaçao,
          Turks and Caicos Islands, Gibraltar, Isle of Man and Montserrat. That minimum came from a calculation with
          no governance figures.
        </p>
      </Section>

      <Section title="Beneficial ownership">
        <p className="meth__p">
          Beneficial ownership does not add points to the headline score. We combine effectiveness (60%), company
          rules (20%) and trust rules (20%). When register information is also available, that FATF result contributes
          80% and register access 20%. If only one source is available, we use it alone. A public register does not
          guarantee that information is accurate or up to date.
        </p>
      </Section>

      <Section title="What changed in 4.3.0" id="what-changed">
        <p className="meth__p">{COUNTRY_METHOD_WHAT_CHANGED.summary}</p>
      </Section>

      <Section title="Regulatory overlays">
        <div className="meth__rows">
          <div className="meth__row"><strong>Sanctions</strong><span>UN, UK, EU and US country-level programmes are shown as legal overlays that trigger screening and transaction review. They do not add points to the underlying score, but broad sanctions can raise a minimum (see below).</span></div>
          <div className="meth__row"><strong>FATF listing</strong><span>Increased monitoring and call-for-action status are shown with the official required treatment. They do not add points where eligible assessment grades are available, but each list sets a minimum rating (see below). For jurisdictions without eligible assessment grades, the FATF public determination is used as a clearly labelled substitute for the two FATF pillars. It is not used where it would lower the rating.</span></div>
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
          least {EU_HIGH_RISK_AND_BROAD_SANCTIONS_MINIMUM.toFixed(1)}. These are our rating rules, not legal thresholds.
        </p>
        <p className="meth__p">
          The FATF lists also set minimums. A country under increased monitoring scores at least 5.0. A country subject
          to a call for action scores at least 8.0. Where several rules apply, only the highest counts. A FATF listing
          can raise a rating but never lower it.
        </p>
        <p className="meth__p">
          For complete ratings, reviewed territorial transfer restrictions can set a minimum of 5.0.
          Restrictions on managing central bank reserves or on specified banks set a minimum of 7.0 when at least
          two legal systems restrict the same activity. If each of those two activities meets that test, the minimum is 8.0. Only the highest minimum applies. A listing of one person does not
          raise a whole country’s score. Proposed changes do not count until they take effect. If the end date in our
          record for one of these measures passes before the official source shows a renewal or an end, the measure
          still counts and the country’s page says so.
        </p>
        <p className="meth__p">
          Our 29 December 2026 review covers selected US, UK and EU financial measures. Cuba’s minimum reflects
          US exposure. It is not a general UK or EU prohibition. Check the parties, ownership, applicable law,
          currency, exceptions and licences for each transaction.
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
