import { lazy, Suspense } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, BookOpen, ChevronRight, ChevronDown, Flag, Layers, Repeat, Search, ShieldCheck, Users, Zap } from "lucide-react";
import { InfoTip } from "../../components/premium/Layout.js";
import { RiskGauge } from "../../components/risk/RiskGauge.js";
import { RiskPill } from "../../components/risk/RiskPill.js";
import { RiskSpectrum } from "../../components/risk/RiskSpectrum.js";
import { BAND_COLOUR, BANDS_ASCENDING, RISK_BANDS } from "../../components/risk/riskBands.js";
import { bandFor } from "../../data/countryRiskScore.js";
import { countryRiskV3BandLabel } from "../../data/countryRiskV3Presentation.js";
import { formatDate } from "../../data/countryView.js";
import { unscoredStatusLabel } from "../../data/unscoredStatus.js";
import { OnboardingBrief } from "./OnboardingBrief.js";
import { RecentDevCard } from "./cards.js";
import { ordinal } from "./shared.js";
import type { HubModel } from "./model.js";

// Loaded on demand so first paint does not wait for the map code.
const CountryRegionalMap = lazy(() =>
  import("../../components/CountryRegionalMap.js").then((mod) => ({ default: mod.CountryRegionalMap })),
);

const ACTIVITIES = [
  { activity: "Customer onboarding", title: "Customer onboarding", icon: Users },
  { activity: "Payments and transactions", title: "Payments & transfers", icon: Repeat },
  { activity: "Ongoing monitoring", title: "Ongoing monitoring", icon: Search },
];

export const activityAnchor = (activity: string) => `activity-${activity.toLowerCase().replace(/[^a-z]+/g, "-")}`;

export function OverviewPanel({ m, go }: { m: HubModel; go: (anchor: string) => void }) {
  const { country, view, rank, publicExplanation, publishedScore, publishedBand, nextPlenaryLabel, globalAverage, decision, sanctionsStatement, statusHeading, watchpointsAll, sources, riskV3 } = m;
  const missing = unscoredStatusLabel(country.iso2);
  return (
    <>
      <OnboardingBrief view={view} />

      <div className="cp-top">
        <section className="cp-answer" aria-label="Risk score and context">
          <div className="cp-card cp-score">
            <div className="cp-title"><h2>Risk score</h2><InfoTip label="How to read the score">0 is lower risk and 10 is very high risk. The score covers financial crime and country risk, not individual customers.</InfoTip></div>
            <div className="cp-score__row">
              {publishedScore === null
                ? <b className="cp-score__none">Not scored</b>
                : <p><b>{publishedScore.toFixed(1)}</b> / 10</p>}
              <RiskPill band={publishedBand} missing={missing} size="lg" />
            </div>
            <RiskSpectrum variant="slim" score={publishedScore} band={publishedBand} name={country.name} missing={missing} />
            {publishedScore === null && <p className="cp-warn">No score is published. This does not mean the risk is low.</p>}
            {riskV3.status === "provisional" && <p className="cp-warn">Some information is missing. Do not read this as low risk.</p>}
            {publicExplanation.minimumNote && <p className="cp-note" data-testid="minimum-score-note">{publicExplanation.minimumNote}</p>}
          </div>
          <div className="cp-card cp-card--tint cp-context">
            <h2><Layers size={20} aria-hidden="true" /> Rating context</h2>
            <dl>
              <div>
                <dt>FATF listing</dt>
                <dd><strong>{statusHeading}</strong> <span>As of the {formatDate(view.lastPlenary)} plenary.</span></dd>
              </div>
              <div>
                <dt>Recommended treatment</dt>
                <dd><strong>{decision.treatmentHeadline}</strong> <span>{decision.treatment}</span></dd>
              </div>
              <div>
                <dt>Sanctions</dt>
                <dd>
                  <strong>{sanctionsStatement.headline}</strong>
                  {sanctionsStatement.domestic && <span data-testid="domestic-sanctions">{sanctionsStatement.domestic}</span>}
                  <span>{sanctionsStatement.screening}</span>
                </dd>
              </div>
            </dl>
          </div>
        </section>

        <div className="cp-middle">
          <div className="cp-card">
            <div className="cp-title"><h2>Country risk score</h2><InfoTip label="How the score is made">Three parts make the score: how well money laundering controls work, how closely the rules are followed, and how strong the country’s institutions are.</InfoTip></div>
            <div className="cp-gaugerow">
              <RiskGauge score={publishedScore} band={publishedBand} missing={missing} />
              <ul className="cp-legend" aria-label="Risk bands">
                {BANDS_ASCENDING.map((band) => (
                  <li key={band} className={band === publishedBand ? `is-current cp-legend--${band}` : undefined} aria-current={band === publishedBand ? "true" : undefined}>
                    <i className={`cp-dot cp-dot--${band}`} aria-hidden="true" />
                    <span><b>{RISK_BANDS[band].label} risk</b>{RISK_BANDS[band].range}</span>
                  </li>
                ))}
              </ul>
            </div>
            <p className="cp-note cp-rank">
              {rank.rank === null ? "Not ranked" : <><b>{ordinal(rank.rank)}</b> highest of {rank.total} ranked</>}
              {" · "}Global average {globalAverage.toFixed(1)}
            </p>
          </div>
          <div className="cp-card cp-card--tint cp-quality">
            <ShieldCheck size={24} aria-hidden="true" />
            <div>
              <div className="cp-title"><h2>Evidence quality</h2><InfoTip label="What evidence quality means">This says how complete and recent our sources are. It does not change the score.</InfoTip></div>
              <p><b>{publicExplanation.statusLabel}</b> · {publicExplanation.confidenceLabel}</p>
              <p>{nextPlenaryLabel}.</p>
            </div>
          </div>
        </div>

        <section className="cp-card cp-firm" aria-labelledby="cp-firm-title">
          <h2 id="cp-firm-title"><Zap size={20} aria-hidden="true" /> What this means for your firm</h2>
          <p className="cp-note">Set from the evidence for {country.name}. Generic guidance, not legal advice.</p>
          {ACTIVITIES.map(({ activity, title, icon: Icon }) => {
            const row = decision.businessImpact.find((item) => item.activity === activity);
            if (!row) return null;
            return (
              <button key={activity} type="button" className="cp-row" onClick={() => go(activityAnchor(activity))}>
                <span className="cp-row__icon" aria-hidden="true"><Icon size={22} /></span>
                <span className="cp-row__text">
                  <strong>{title}</strong>
                  <span className={`cp-level cp-level--${row.level.toLowerCase()}`}>{row.level}</span>
                  <span className="cp-row__copy">{row.implication}</span>
                </span>
                <ChevronRight size={18} aria-hidden="true" />
              </button>
            );
          })}
          <button type="button" className="px-link cp-firm__more" onClick={() => go("cx-sec-treatment")}>All activities and controls</button>
        </section>
      </div>

      <div className="cp-why">
        <details className="cp-card cp-fold" open>
          <summary><h2>Why it has this rating</h2><ChevronDown size={20} aria-hidden="true" /></summary>
          <p className="cp-verdict">{decision.verdictHeadline}.</p>
          <ul className="cp-pillars">
            {publicExplanation.pillars.map((pillar) => (
              <li key={pillar.key}>
                <span className="cp-pillars__name">{pillar.label}</span>
                <span className="cp-pillars__figure">
                  {pillar.score === null ? "Not available" : <><b>{pillar.score.toFixed(1)}</b> / 10</>}
                </span>
                <span className="cp-bar" aria-hidden="true">
                  {pillar.score !== null && <span style={{ width: `${pillar.score * 10}%`, background: BAND_COLOUR[bandFor(pillar.score)] }} />}
                </span>
                <span className="cp-pillars__share">
                  {pillar.score === null
                    ? "Left out; the other parts carry its weight"
                    : `${Math.round(pillar.appliedWeight * 100)}% of the score${pillar.contribution === null ? "" : `, adds ${pillar.contribution.toFixed(1)} points`}`}
                </span>
              </li>
            ))}
          </ul>
          <p className="cp-note">Each part is scored 0 to 10, where higher means more risk.</p>
          <button type="button" className="px-link" onClick={() => go("cx-sec-score")}>What each part measures <ArrowRight size={14} aria-hidden="true" /></button>
        </details>

        <details className="cp-card cp-fold cx-srcs" open>
          <summary><h2><BookOpen size={19} aria-hidden="true" /> Evidence sources</h2><ChevronDown size={20} aria-hidden="true" /></summary>
          <ul className="cx-srcs__list">
            {sources.map((source) => <li key={source}>{source}</li>)}
          </ul>
          <p className="cp-note">
            {publishedBand
              ? `These sources give ${country.name} a ${countryRiskV3BandLabel(publishedBand).toLowerCase()}-risk rating. Enforcement activity and corruption perception are context only.`
              : "Missing information is never treated as low risk."}
          </p>
          <button type="button" className="px-link" onClick={() => go("methodology")}>See the calculation</button>
          <Link className="px-link" to="/countries/methodology">View all sources and methodology</Link>
        </details>
      </div>

      <div className="cp-watch">
        <div className="cp-card cx-watchpoints">
          <h2><Flag size={19} aria-hidden="true" /> Watchpoints</h2>
          {watchpointsAll.length > 0 ? (
            <ul>{watchpointsAll.slice(0, 3).map((item) => <li key={item}>{item}</li>)}</ul>
          ) : (
            <p className="cp-note">No specific watchpoint is recorded for this jurisdiction.</p>
          )}
          {watchpointsAll.length > 3 && (
            <details>
              <summary>View all watchpoints</summary>
              <ul>{watchpointsAll.slice(3).map((item) => <li key={item}>{item}</li>)}</ul>
            </details>
          )}
        </div>
        <RecentDevCard m={m} />
        <div className="cp-card cp-mapcard">
          <h2>Where it is</h2>
          <Suspense fallback={<div style={{ height: 170 }} />}>
            <CountryRegionalMap iso2={country.iso2} region={country.region} />
          </Suspense>
          <Link className="px-link" to="/countries?tab=map">View the full map</Link>
        </div>
      </div>
    </>
  );
}
