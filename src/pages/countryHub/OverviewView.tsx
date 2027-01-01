import { lazy, Suspense } from "react";
import { ArrowRight, Binoculars, BookOpen, ChevronRight, Info, Layers, Landmark, Newspaper, Repeat, Scale, Search, ShieldCheck, Users } from "lucide-react";
import { RiskPill } from "../../components/risk/RiskPill.js";
import { recentChangesForCountry } from "../../data/countryChanges.js";
import { EXPOSURE_HEADING, exposureSummary } from "../../data/countryExposureSummary.js";
import { countryBrief } from "../../data/countryBrief.js";
import { formatDate } from "../../data/countryView.js";
import { COUNTRY_SCORE_MEASURES, isEstimatedRating } from "../../data/countryRiskV3Presentation.js";
import { getGovernanceVintage } from "../../data/governanceV4.js";
import { unscoredStatusLabel } from "../../data/unscoredStatus.js";
import type { OpenDetail } from "./details.js";
import { Fact, figure, Level, Meter, RiskScale } from "./kit.js";
import type { HubModel } from "./model.js";
import { assessedNote, buildPillarReason } from "./pillarReasons.js";
import { rankLabel } from "./shared.js";
import type { Go } from "./useProfileTabs.js";

const CountrySketch = lazy(() => import("./CountrySketch.js"));

const ROWS = [
  { view: "onboarding", source: "Customer onboarding", title: "Customer onboarding", icon: Users },
  { view: "payments", source: "Payments and transactions", title: "Payments & transfers", icon: Repeat },
  { view: "monitoring", source: "Ongoing monitoring", title: "Ongoing monitoring", icon: Search },
];

/** Where the country stands, why, what it means for a firm and what has changed, on one screen. */
export function OverviewView({ m, go, open }: { m: HubModel; go: Go; open: OpenDetail }) {
  const { country, view, rank, publicExplanation, publishedScore, publishedBand, globalAverage, decision, sanctionsStatement, watchpointsAll, riskV3, listNames, bandNote } = m;
  const missing = unscoredStatusLabel(country.iso2);
  const estimatedFrom = riskV3.pillars.governance.estimatedFrom;
  const brief = countryBrief(view);
  const restricted = sanctionsStatement.state !== "none" || sanctionsStatement.regional || brief.verify;
  const recent = recentChangesForCountry(country.iso2, 1)[0];
  const exposure = exposureSummary(country.iso2);
  const estimatedNote = isEstimatedRating(riskV3) ? "Governance and political stability are estimated because the World Bank publishes no figures here." : null;
  const warnings = [
    publishedScore === null && "No score is published. This does not mean the risk is low.",
    riskV3.status === "provisional" && `Provisional rating. ${[estimatedNote, bandNote].filter(Boolean).join(" ") || "Some evidence is missing, so the rating uses only the parts we can score."}`,
  ].filter(Boolean);
  return (
    <>
      <section className="cv-score" aria-label="Key answer">
        <h2>Country risk score
          <button type="button" className="cv-info" aria-label="How the score is calculated" onClick={() => open({ kind: "calculation" })}><Info size={18} aria-hidden="true" /></button>
        </h2>
        <div className="cv-score__figure">
          <p>{publishedScore === null ? <b className="cv-none">Not scored</b> : <><b>{publishedScore.toFixed(1)}</b> / 10</>}</p>
          <div>
            <RiskPill band={publishedBand} missing={missing} size="lg" />
            <span>{rankLabel(rank.rank, rank.total)} · average {globalAverage.toFixed(1)}</span>
          </div>
        </div>
        <RiskScale score={publishedScore} band={publishedBand} missing={missing} />
        <Suspense fallback={<span className="cv-sketch" />}><CountrySketch iso2={country.iso2} /></Suspense>
        <p className="cv-measures">{COUNTRY_SCORE_MEASURES}</p>
        {warnings.length > 0 && <p className="cv-warn">{warnings.join(" ")}</p>}
        {publicExplanation.minimumNote && <p className="cv-warn" data-testid="minimum-score-note">{publicExplanation.minimumNote}</p>}
      </section>

      <dl className="cv-facts">
        <Fact icon={Layers} label="Official lists" tone={listNames.length ? "alert" : undefined}>
          <button type="button" className="ol-open" onClick={() => go("evidence", "lists")}>{listNames.join(", ") || "On none of the six we check"}</button>
        </Fact>
        <Fact icon={Scale} label="Country sanctions" tone={restricted ? "alert" : undefined}>
          {brief.renewal ? "EU measures renewed · check scope" : sanctionsStatement.state === "none" && !sanctionsStatement.regional && !sanctionsStatement.oldClaimsOnly && !brief.verify ? "None from the UN, UK, EU or US" : brief.verify ? "Check before relying on this" : sanctionsStatement.short}
        </Fact>
        <Fact icon={ShieldCheck} label="Recommended treatment">{decision.treatmentHeadline}</Fact>
        <Fact icon={BookOpen} label="Evidence">{publicExplanation.statusLabel}</Fact>
      </dl>
      <div className="cv-exposure" role="group" aria-label={EXPOSURE_HEADING}>
        <span>{EXPOSURE_HEADING}</span>
        <button type="button" className="cv-link" onClick={() => open({ kind: "crime" })}>Crime exposure: {exposure.crime}</button>
        <button type="button" className="cv-link" onClick={() => open({ kind: "conflict" })}>Conflict: {exposure.conflict}</button>
      </div>
      {decision.treatmentNote && <p className="cv-note">{decision.treatmentNote}</p>}

      <div className="cv-two">
        <section aria-labelledby="cv-why">
          <div className="cv-heading">
            <h2 id="cv-why">Why this rating?</h2>
            <button type="button" className="cv-link" onClick={() => go("drivers")}>View risk drivers <ArrowRight size={16} aria-hidden="true" /></button>
          </div>
          <p className="cv-lead">{decision.verdictHeadline}.</p>
          <ul className="cv-pillars">
            {publicExplanation.pillars.map((pillar) => {
              const reason = buildPillarReason(m, pillar);
              const assessed = assessedNote(country.iso2, pillar);
              return (
                <li key={pillar.key} className="cv-pillar-item">
                  <details className="cv-pillar-details" data-pillar={pillar.key}>
                    <summary className="cv-pillar-summary">
                      <span className="cv-pillar-label">
                        <ChevronRight className="cv-pillar-chevron" size={16} strokeWidth={2} aria-hidden="true" />
                        <span>{pillar.label}{assessed && <small className="cv-assessed">{assessed}</small>}</span>
                      </span>
                      <span className="cv-num">{pillar.score === null ? "Not available" : <><b>{figure(pillar.score)}</b> / 10</>}</span>
                      <Meter value={pillar.score} />
                    </summary>
                    <div className="cv-pillar-panel">
                      <p className="cv-pillar-panel__summary">{reason.summary}</p>
                      <p className="cv-pillar-panel__meaning">
                        <strong>What this means: </strong>
                        {reason.meaning}
                      </p>
                      {reason.items.length > 0 && (
                        <>
                          {reason.itemsHeading && <p className="cv-pillar-panel__heading">{reason.itemsHeading}</p>}
                          <ul className="cv-pillar-panel__list">
                            {reason.items.map((item) => (
                              <li key={item.label}>
                                <div>
                                  <span className="cv-pillar-panel__item-label">{item.label}</span>
                                  {item.note && <small>{item.note}</small>}
                                </div>
                                <span className="cv-pillar-panel__val" data-tone={item.tone}>{item.value}</span>
                              </li>
                            ))}
                          </ul>
                        </>
                      )}
                      {reason.extraNote && <p className="cv-pillar-panel__note">{reason.extraNote}</p>}
                      <div className="cv-pillar-panel__foot">
                        <span>{reason.meta}</span>
                        <button
                          type="button"
                          className="cv-link"
                          aria-label={`${reason.actionLabel} for ${pillar.label}`}
                          onClick={() => open({ kind: "assessment", pillar: pillar.key })}
                        >
                          {reason.actionLabel} <ArrowRight size={14} aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  </details>
                </li>
              );
            })}
          </ul>
        </section>
        <section aria-labelledby="cv-firm">
          <div className="cv-heading">
            <h2 id="cv-firm">What this means for your firm</h2>
            <button type="button" className="cv-link" onClick={() => open({ kind: "onboarding" })}>What matters for onboarding <ArrowRight size={16} aria-hidden="true" /></button>
          </div>
          {ROWS.map(({ view: target, source, title, icon: Icon }) => {
            const row = decision.businessImpact.find((item) => item.activity === source);
            return row && (
              <button key={target} type="button" className="cv-row" onClick={() => go("treatment", target)}>
                <Icon size={26} strokeWidth={1.6} aria-hidden="true" />
                <span><strong>{title}</strong> <Level level={row.level} /><small>{row.implication}</small></span>
                <ArrowRight size={18} aria-hidden="true" />
              </button>
            );
          })}
          <button type="button" className="cv-row" onClick={() => open({ kind: "rules" })}>
            <Landmark size={26} strokeWidth={1.6} aria-hidden="true" />
            <span><strong>Which rules apply to you?</strong><small>What the law in the UK, EU, France or US asks because of {m.ruleFacts.name}.</small></span>
            <ArrowRight size={18} aria-hidden="true" />
          </button>
        </section>
      </div>

      <div className="cv-three">
        <section>
          <Binoculars size={28} strokeWidth={1.5} aria-hidden="true" />
          <div>
            <h2>Watchpoints</h2>
            <p>{watchpointsAll[0] ?? "No specific watchpoint is recorded for this country."}</p>
            <button type="button" className="cv-link" onClick={() => open({ kind: "watch", tab: "watchpoints" })}>{watchpointsAll.length > 1 ? `View all ${watchpointsAll.length} watchpoints` : "View watchpoints"} <ArrowRight size={16} aria-hidden="true" /></button>
          </div>
        </section>
        <section data-testid="country-changes">
          <Newspaper size={28} strokeWidth={1.5} aria-hidden="true" />
          <div>
            <h2>Recent developments</h2>
            <p>{recent ? <><b>{formatDate(recent.date)}.</b> {recent.title}</> : "No change is on record for this country yet."}</p>
            <button type="button" className="cv-link" onClick={() => open({ kind: "watch", tab: "recent" })}>View recent developments <ArrowRight size={16} aria-hidden="true" /></button>
          </div>
        </section>
        <section>
          <Layers size={28} strokeWidth={1.5} aria-hidden="true" />
          <div>
            <h2>Evidence sources</h2>
            <p>FATF ({formatDate(view.lastPlenary)} plenary), World Bank ({estimatedFrom ? `${getGovernanceVintage(estimatedFrom.iso2)}, ${estimatedFrom.name} figures as an estimate` : getGovernanceVintage(country.iso2)}) and UN, UK, EU and US sanctions.</p>
            <button type="button" className="cv-link" onClick={() => go("evidence")}>View evidence sources <ArrowRight size={16} aria-hidden="true" /></button>
          </div>
        </section>
      </div>
    </>
  );
}
