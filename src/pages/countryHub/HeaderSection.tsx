import { lazy, Suspense, useRef } from "react";
import { Link } from "react-router-dom";
import { Briefcase, CheckCircle2, Globe2, Scale, ShieldCheck, X, ArrowUpRight, TriangleAlert, Shield } from "lucide-react";
import { countryRiskV3BandLabel } from "../../data/countryRiskV3Presentation.js";
import { countrySlug } from "../../data/countries.js";
import { formatDate } from "../../data/countryView.js";
import { countryBrief } from "../../data/countryBrief.js";
import { getFatfAssessment } from "../../data/fatfAssessmentData.js";
import { GOVERNANCE_VINTAGE } from "../../data/governanceData.js";
import { PageWatchButton } from "../../components/PageWatchCard.js";
import { CONSIDER_ICON } from "./shared.js";
import { CalculationTable } from "./CalculationFoot.js";
import { ConflictSection } from "./ConflictSection.js";
import { CrimeExposureSection } from "./CrimeExposureSection.js";
import type { HubModel } from "./model.js";

const CountryRegionalMap = lazy(() => import("../../components/CountryRegionalMap.js")
  .then((m) => ({ default: m.CountryRegionalMap })));

export function HeaderSection({ m }: { m: HubModel }) {
  const { country, view, publicExplanation, publishedScore, publishedBand } = m;
  const brief = countryBrief(view);
  const dialog = useRef<HTMLDialogElement>(null);
  const assessment = getFatfAssessment(country.iso2);
  const priority = brief.broad || brief.verify || brief.action || brief.route === "targeted-programme-review";
  const Icon = priority ? TriangleAlert : Shield;
  return (
    <>
      <header className="cx-title">
        <span className="cx-ident__flag" aria-hidden="true">{view.flag}</span>
        <div>
          <h1 className="cx-ident__name">{country.name}</h1>
          <p className="cx-ident__sub">{country.subregion} · {country.region}</p>
        </div>
        <span className="cx-title__watch"><PageWatchButton path={`/countries/${countrySlug(country)}`} /></span>
      </header>
      <section className="cx-card cb-brief" aria-label="Key answer">
        <h2>What matters for onboarding</h2>
        <p>{brief.context}</p>
        <p><strong>What to check. </strong>{brief.checks}</p>
        <div className="cb-check" data-priority={priority}>
          <Icon size={18} aria-hidden="true" />
          <div>
            <strong>{brief.verify ? "Verify sanctions" : "Sanctions"}</strong>
            <div>{brief.restriction}</div>
          </div>
        </div>
        <div className="cb-links">
          <button type="button" className="cx-btn" aria-haspopup="dialog" onClick={() => dialog.current?.showModal()}>
            <Scale size={16} aria-hidden="true" /> View risk rating
          </button>
          <span>FATF lists · {formatDate(view.lastPlenary)}</span>
        </div>
      </section>
      <nav className="cb-sources" aria-label="Sources for this summary">
        {brief.sources.map(({label, url}) => <a key={label} href={url} target="_blank" rel="noopener noreferrer">{label}<ArrowUpRight size={13} aria-hidden="true" /></a>)}
      </nav>
      {view.enforcement?.regulators.length ? (
        <nav className="cb-sources" aria-label="Enforcement records">
          <strong>Enforcement records</strong>
          {view.enforcement.regulators.map(reg => <Link key={reg.code} to={reg.overviewPath} title={reg.fullName}>{reg.code} →</Link>)}
        </nav>
      ) : null}
      <dialog ref={dialog} className="cb-rating" aria-labelledby="cb-title" id="cx-sec-score">
        <div className="cb-heading">
          <h2 id="cb-title">{country.name} · Risk rating</h2>
          <button className="cx-btn" type="button" aria-label="Close risk rating" onClick={() => dialog.current?.close()}><X size={18} /></button>
        </div>
        <div className="cb-body">
          <strong className="cb-number">{publishedScore === null ? "Not scored" : publishedScore.toFixed(1) + " / 10"}</strong>
          {publishedBand && <strong> · {countryRiskV3BandLabel(publishedBand)} risk</strong>}
          {view.riskV3.status !== "complete" && <p>{publicExplanation.resultKindExplanation}</p>}
          {publicExplanation.minimumNote && <p data-testid="minimum-score-note">{publicExplanation.minimumNote}</p>}
          {publicExplanation.missingInformation.map(message => <p key={message}>{message}</p>)}
          <p>The rating is not a decision about a customer. Always check applicable restrictions separately.</p>
          <p>{assessment?.assessmentDate && <>Effectiveness: {formatDate(assessment.assessmentDate)}. </>}
            {assessment?.ratingsDate && <>Ratings: {formatDate(assessment.ratingsDate)}. </>}
            {view.riskV3.pillars.governance.score !== null && <>Governance: {GOVERNANCE_VINTAGE}.</>}
          </p>
          <h3 className="cx-open__title">How the score is calculated</h3>
            {publicExplanation.calculation && (
              <div className="cx-howscore__calc">
                <CalculationTable calculation={publicExplanation.calculation} pillars={view.riskV3.pillars} />
              </div>
            )}
          <p>The total is rounded to one decimal place. A technical update does not replace a review of how controls work in practice.</p>
          <Link className="cx-card__link" to="/countries/methodology">Read the methodology →</Link>
        </div>
      </dialog>
    </>
  );
}

export function GuidanceSection({ m }: { m: HubModel }) {
  const { country, decision, publishedBand, sanctionsStatement } = m;
  return (
    <>
      {sanctionsStatement.domestic && <p data-testid="domestic-sanctions">{sanctionsStatement.domestic}</p>}
            <div className="cx-card cx-mapw">
              <span className="cx-card__eyebrow">
                <Globe2 size={12} /> Country map
              </span>
              <Suspense fallback={<div className="cx-rmap__ph" style={{ height: 170 }} />}>
                <CountryRegionalMap iso2={country.iso2} region={country.region} />
              </Suspense>
              <Link to="/countries" className="cx-card__link cx-mapw__link">
                View full map →
              </Link>
            </div>

          <CrimeExposureSection iso2={country.iso2} name={country.name}
            context={m.countryRiskContext?.factors.find(item=>item.factor==="fraud-cybercrime")} />

          <ConflictSection iso2={country.iso2} name={country.name} />

          {/* ── What firms should consider ── */}
          <section className="cx-open" id="cx-sec-consider">
          <h2 className="cx-open__title">What firms should consider</h2>
          <div className="cx-card cx-consider">
            <table className="cx-consider__table">
              <thead>
                <tr>
                  <th scope="col">Risk factor</th>
                  <th scope="col">Why it matters</th>
                  <th scope="col">Mitigants</th>
                </tr>
              </thead>
              <tbody>
                {decision.considerations.map((row) => {
                  const RowIcon = CONSIDER_ICON[row.key] ?? ShieldCheck;
                  return (
                    <tr key={row.key}>
                      <th scope="row">
                        <span className="cx-consider__factor">
                          <RowIcon size={15} aria-hidden="true" /> <span>{row.factor}</span>
                        </span>
                      </th>
                      <td>{row.why}</td>
                      <td>
                        <ul>{row.mitigants.map((item) => <li key={item}>{item}</li>)}</ul>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          </section>

          {/* ── Recommended treatment ── */}
          <section className="cx-open" id="cx-sec-treatment">
          <h2 className="cx-open__title">Recommended treatment and what it means for each activity</h2>
          <div className="cx-card cx-treatment">
            <div className="cx-treatment__head">
              <div className={`cx-treatment__mark cx-treatment__mark--${publishedBand ?? "insufficient"}`} aria-hidden="true">
                <ShieldCheck size={26} />
              </div>
              <div className="cx-treatment__lead">
                <h3>{decision.treatmentHeadline}</h3>
                <p>{decision.treatment}</p>
              </div>
              <div className="cx-treatment__controls">
                <span className="cx-card__eyebrow">Key controls</span>
                <ul>
                  {decision.treatmentChecklist.slice(0, 4).map((item) => (
                    <li key={item}><CheckCircle2 size={13} aria-hidden="true" /> {item}</li>
                  ))}
                </ul>
              </div>
            </div>
            <div className="cx-treatment__impact">
              <span className="cx-card__eyebrow"><Briefcase size={12} /> What this means for each activity</span>
              <ul className="cx-impact__rows">
                {decision.businessImpact.map((row) => (
                  <li key={row.activity}>
                    <div className="cx-impact__head">
                      <span className="cx-impact__activity">{row.activity}</span>
                      <span className={`cx-impact__level cx-impact__level--${row.level.toLowerCase()}`}>{row.level}</span>
                    </div>
                    <p className="cx-impact__implication">{row.implication}</p>
                    <p className="cx-impact__driver">{row.driver}</p>
                  </li>
                ))}
              </ul>
              <p className="cx-card__note">
                Each level is set from the evidence named beneath it. Only a sanctions programme we
                hold can set &ldquo;Restricted&rdquo;; the rest follow the assessed risk. Generic
                guidance, not legal advice.
              </p>
            </div>
          </div>
          </section>


    </>
  );
}
