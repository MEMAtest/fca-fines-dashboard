import { bandRiskLabel } from "../../components/risk/riskBands.js";
import { Link } from "react-router-dom";
import { freshnessDates } from "../../data/countryRiskSurface.js";
import { formatDate } from "../../data/countryView.js";
import { getCurrentFatfAssessment } from "../../data/fatfAssessmentV4.js";
import { getGovernanceVintage } from "../../data/governanceV4.js";
import { CalculationTable } from "./CalculationFoot.js";
import { PeersCard } from "./cards.js";
import { ConflictSection } from "./ConflictSection.js";
import { CrimeExposureSection } from "./CrimeExposureSection.js";
import { EnforcementSources } from "./EnforcementSources.js";
import { Frameworks, WhoRegulates } from "./RegulatorySections.js";
import { ordinal } from "./shared.js";
import type { HubModel } from "./model.js";

function Calculation({ m }: { m: HubModel }) {
  const { view, publicExplanation, country } = m;
  const assessment = getCurrentFatfAssessment(country.iso2);
  return (
    <section className="cp-section" id="methodology">
      <h2>How this score was calculated</h2>
      <div className="cx-card cx-meth">
        <p>
          Higher scores mean greater underlying country risk. Missing information is never treated as
          zero risk. FATF status and sanctions are shown separately, except for the labelled FATF listing status used
          where eligible grades are unavailable and the minimum scores for EU-listed jurisdictions and specified financial restrictions.
          {publicExplanation.minimumNote && ` ${publicExplanation.minimumNote}`}
        </p>
        {publicExplanation.calculation ? (
          <CalculationTable className="cp-table" calculation={publicExplanation.calculation} pillars={view.riskV3.pillars} />
        ) : <p className="cp-warn">No headline score is published for this jurisdiction, so there is no calculation to show.</p>}
        {view.riskV3.status !== "complete" && <p className="cp-warn">{publicExplanation.resultKindExplanation}</p>}
        {publicExplanation.missingInformation.map((message) => <p key={message} className="cp-warn">{message}</p>)}
        <p>
          The total is rounded to one decimal place. A technical update does not replace a review of how controls work
          in practice. The rating is not a decision about a customer. Always check applicable restrictions separately.
        </p>
        {(assessment?.assessmentDate || assessment?.ratingsDate) && (
          <p className="cp-note">
            {assessment.assessmentDate && <>FATF effectiveness: {formatDate(assessment.assessmentDate)}. </>}
            {assessment.ratingsDate && <>FATF ratings: {formatDate(assessment.ratingsDate)}.</>}
          </p>
        )}
        <p className="cp-note">
          World Bank {getGovernanceVintage(country.iso2)} · FATF {formatDate(view.lastPlenary)}. Enforcement activity and the Corruption
          Perceptions Index are context only.
        </p>
        <Link className="px-link" to="/countries/methodology">Read how scores are calculated</Link>
      </div>
    </section>
  );
}

function PublicEvidence({ m }: { m: HubModel }) {
  const { publicSurface } = m;
  const action = publicSurface.fatfAction.action.replaceAll("-", " ");
  return (
    <section className="cp-section">
      <h2>Evidence sources</h2>
      <div className="cx-card cx-public-evidence">
        <p><strong>FATF action:</strong> {action.charAt(0).toUpperCase() + action.slice(1)}</p>
        <p className="cp-note">{publicSurface.fatfAction.explanation}</p>
        <dl className="cp-signals">
          {publicSurface.contextualSignals.map((signal) => <div key={signal.id}><dt>{signal.label}</dt><dd>{signal.value}</dd></div>)}
        </dl>
        <details id="evidence-sources">
          <summary>Dates covered by each source</summary>
          <ul>
            {publicSurface.freshness.map((item) => (
              <li key={item.id}>
                <b>{item.label}: </b>
                {item.sourceState === "current" ? "Current" : item.sourceState === "stale" ? "Out of date" : item.sourceState === "review-required" ? "Under review" : "Not available"}
                <span className="cp-note"> {freshnessDates(item).join(" · ")}</span>
              </li>
            ))}
          </ul>
        </details>
        <p className="cp-note">{publicSurface.note}</p>
      </div>
    </section>
  );
}

/** Every figure on the report in one place, for the reader who wants the table. */
export function AllFigures({ m, open }: { m: HubModel; open?: boolean }) {
  const { publishedScore, publishedBand, rank, globalAverage, publicExplanation, governanceEvidenceRows, frameworkSignals, country } = m;
  const rows: Array<[string, string]> = [
    ["Score", publishedScore === null ? "Not scored" : `${publishedScore.toFixed(1)} / 10`],
    ["Band", publishedBand ? bandRiskLabel(publishedBand) : "Not scored"],
    ["Position by risk", rank.rank === null ? "Not ranked" : `${ordinal(rank.rank)} of ${rank.total}`],
    ["Global average", globalAverage.toFixed(1)],
    ...publicExplanation.pillars.map((pillar): [string, string] => [pillar.label, pillar.score === null ? "Not available" : `${pillar.score.toFixed(1)} / 10`]),
    ...governanceEvidenceRows.map((row): [string, string] => [`World Bank: ${row.label}`, `${row.risk.toFixed(1)} / 10 risk (World Bank ${row.percentile.toFixed(1)}/100)`]),
    ...frameworkSignals.map((signal): [string, string] => [signal.label, signal.value]),
  ];
  return (
    <details className="cx-card cp-allfigures" open={open}>
      <summary>All figures for {country.name} in one table</summary>
      <table className="cp-table">
        <thead><tr><th scope="col">Measure</th><th scope="col">Value</th></tr></thead>
        <tbody>{rows.map(([label, value]) => <tr key={label}><th scope="row">{label}</th><td>{value}</td></tr>)}</tbody>
      </table>
    </details>
  );
}

export function EvidencePanel({ m }: { m: HubModel }) {
  const { country } = m;
  return (
    <>
      <EnforcementSources iso2={country.iso2} />
      <Frameworks m={m} />
      <Calculation m={m} />
      <CrimeExposureSection iso2={country.iso2} name={country.name} context={m.countryRiskContext?.factors.find((item) => item.factor === "fraud-cybercrime")} />
      <ConflictSection iso2={country.iso2} name={country.name} />
      <section className="cp-section"><h2>How it compares nearby</h2><PeersCard m={m} /></section>
      <WhoRegulates m={m} />
      <PublicEvidence m={m} />
      <AllFigures m={m} />
    </>
  );
}
