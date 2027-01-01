import { useState } from "react";
import { ArrowRight, ChartColumn, Info, Layers, Shapes, TrendingUp } from "lucide-react";
import { RiskDial } from "../../components/risk/RiskDial.js";
import { formatDate } from "../../data/countryView.js";
import { COUNTRY_RISK_V3_PILLAR_PLAIN } from "../../data/countryRiskV3Presentation.js";
import { scoreRuleChangeFor } from "../../data/countryRiskMethodology.js";
import { unscoredStatusLabel } from "../../data/unscoredStatus.js";
import type { OpenDetail } from "./details.js";
import { assessedNote } from "./pillarReasons.js";
import { indicatorsFor } from "./indicators.js";
import { figure, Level, Meter, SubTabs, TabPanel, type TabItem } from "./kit.js";
import type { HubModel } from "./model.js";
import { PILLAR_ICON } from "./shared.js";
import { sourceLibrary } from "./sourceLibrary.js";
import type { Go } from "./useProfileTabs.js";

type View = "inputs" | "overlays" | "trend" | "sectors";
const VIEWS: Array<TabItem<View>> = [
  { id: "inputs", label: "Score inputs", icon: ChartColumn },
  { id: "overlays", label: "Treatment overlays", icon: Layers },
  { id: "trend", label: "Risk trend", icon: TrendingUp },
  { id: "sectors", label: "Sector exposure", icon: Shapes },
];

export function DriversView({ m, view: asked, go, open }: { m: HubModel; view: string | null; go: Go; open: OpenDetail }) {
  const { publicExplanation, publishedScore, publishedBand, country } = m;
  const pillars = publicExplanation.pillars;
  const view = VIEWS.find((item) => item.id === asked)?.id ?? "inputs";
  const [chosen, choose] = useState<string>("");
  const strongest = [...pillars].sort((a, b) => (b.contribution ?? -1) - (a.contribution ?? -1))[0];
  const pillar = pillars.find((item) => item.key === chosen) ?? strongest;
  const Icon = PILLAR_ICON[pillar.key];
  const assessed = assessedNote(country.iso2, pillar);
  const indicators = indicatorsFor(country.iso2, pillar.key).sort((a, b) => (b.risk ?? -1) - (a.risk ?? -1));
  const weights = pillars.filter((item) => item.score !== null).map((item) => `${item.label} (${Math.round(item.appliedWeight * 100)}%)`).join(", ");
  return (
    <>
      <section className="cv-drive" aria-labelledby="cv-drive">
        <div>
          <h2 id="cv-drive" className="cv-title">What drives the rating?</h2>
          <p className="cv-lead">{publicExplanation.minimumNote ?? (publishedScore === null
            ? "No score is published. This does not mean the risk is low."
            : `${strongest.label} adds the most: ${figure(strongest.contribution)} of the ${publishedScore.toFixed(1)} points.`)}</p>
          {publicExplanation.missingInformation.length > 0 && <p className="cv-warn">{publicExplanation.missingInformation.join(". ")}.</p>}
        </div>
        <RiskDial score={publishedScore} band={publishedBand} missing={unscoredStatusLabel(country.iso2)} />
        <div>
          <h3>Each part and its weight</h3>
          <ul className="cv-weights">
            {pillars.map((item) => {
              const PillarIcon = PILLAR_ICON[item.key];
              return (
                <li key={item.key}>
                  <PillarIcon size={22} strokeWidth={1.6} aria-hidden="true" /><span>{item.label}</span><Meter value={item.score} />
                  <span className="cv-num">{item.score === null ? "Not available" : <><b>{item.score.toFixed(1)}</b>/10 ({Math.round(item.appliedWeight * 100)}%)</>}</span>
                </li>
              );
            })}
          </ul>
        </div>
      </section>

      <section className="cv-part" aria-label="Parts of the score">
        <div>
          <SubTabs id="cv-pillar" label="Choose a part of the score" look="small" value={pillar.key} onChange={choose}
            items={pillars.map((item) => ({ id: item.key as string, label: item.label, icon: PILLAR_ICON[item.key] }))} />
          <TabPanel id="cv-pillar" value={pillar.key} className="cv-part__about">
            <Icon size={54} strokeWidth={1.1} aria-hidden="true" />
            <div>
              <h3>{pillar.label}: {pillar.score === null ? "not available" : `${pillar.score.toFixed(1)} out of 10`}{assessed && <small className="cv-assessed">{assessed}</small>}</h3>
              <p>{COUNTRY_RISK_V3_PILLAR_PLAIN[pillar.key]}{pillar.score === null ? " The other parts carry its weight." : ""}</p>
              <button type="button" className="cv-link" onClick={() => open({ kind: "assessment", pillar: pillar.key })}>View the underlying assessment <ArrowRight size={16} aria-hidden="true" /></button>
            </div>
          </TabPanel>
        </div>
        <div>
          <h3>Supporting indicators <small>highest risk first</small></h3>
          {indicators.length === 0 ? (
            <p className="cv-note">{pillar.key === "icrg" ? "Eligible assessment grades are unavailable for this calculation, so its public listing is used instead." : "No ratings are published for this part. That is a gap, not a sign of low risk."}</p>
          ) : (
            <ul className="cv-indicators">
              {indicators.slice(0, 4).map((item) => (
                <li key={item.label}><span>{item.label}</span><Meter value={item.risk} /><b>{figure(item.risk)}</b></li>
              ))}
            </ul>
          )}
          {indicators.length > 4 && <button type="button" className="cv-link" onClick={() => open({ kind: "assessment", pillar: pillar.key })}>All {indicators.length} indicators <ArrowRight size={16} aria-hidden="true" /></button>}
        </div>
      </section>

      <section aria-label="More about the score">
        <SubTabs id="cv-more" label="More about the score" items={VIEWS} value={view} onChange={(next) => go("drivers", next === "inputs" ? undefined : next)} />
        <TabPanel id="cv-more" value={view} className="cv-more">
          {view === "inputs" && <Inputs m={m} open={open} />}
          {view === "overlays" && <Overlays m={m} open={open} />}
          {view === "trend" && <Trend m={m} />}
          {view === "sectors" && (
            <ul className="cv-sectors">
              {m.sectorExposure.map((row) => <li key={row.sector}><strong>{row.sector}</strong> <Level level={row.level} /><p>{row.rationale}.</p></li>)}
            </ul>
          )}
        </TabPanel>
      </section>

      <div className="cv-strip">
        <p><Info size={20} aria-hidden="true" /><span><b>How the score is calculated: </b>{weights || "no part has enough evidence"}.</span></p>
        <button type="button" className="cv-link" onClick={() => open({ kind: "calculation" })}>See the calculation <ArrowRight size={16} aria-hidden="true" /></button>
      </div>
    </>
  );
}

function Inputs({ m, open }: { m: HubModel; open: OpenDetail }) {
  return (
    <ul className="cv-inputs">
      {sourceLibrary(m).filter((item) => item.use === "score").map((item) => (
        <li key={item.id}>
          <button type="button" onClick={() => open({ kind: "source", id: item.id })}>
            <span><strong>{item.title}</strong><small>{item.finding} {item.dates.slice(0, 1).map(([label, value]) => `${label}: ${value}.`)}</small></span>
            <ArrowRight size={17} aria-hidden="true" />
          </button>
        </li>
      ))}
    </ul>
  );
}

function Overlays({ m, open }: { m: HubModel; open: OpenDetail }) {
  const ownership = m.riskV3.beneficialOwnership;
  return (
    <div className="cv-overlays">
      <div><strong>FATF listing</strong><p>{m.statusHeading}. {m.nextPlenaryLabel}.</p></div>
      <div><strong>EU lists</strong><p>{[m.euHighRisk && "On the EU high-risk list, which sets a minimum score", m.euTaxListed && "On the EU tax blacklist (Annex I)"].filter(Boolean).join(". ") || "Not on the EU high-risk list or tax blacklist"}.</p>{(m.euHighRisk || m.euTaxListed) && <button type="button" className="cv-link" onClick={() => open({ kind: "source", id: m.euHighRisk ? "eu-high-risk" : "eu-tax-list" })}>About this list <ArrowRight size={15} aria-hidden="true" /></button>}</div>
      <div><strong>Sanctions</strong><p>{m.sanctionsStatement.headline}</p><button type="button" className="cv-link" onClick={() => open({ kind: "indicators" })}>Who imposes what <ArrowRight size={15} aria-hidden="true" /></button></div>
      <div><strong>Company ownership</strong><p>{ownership.score === null ? "No ownership score is available" : `Transparency risk ${ownership.score.toFixed(1)}/10`}. Register: {m.boRegisterAccess.label.toLowerCase().replace(/^register /, "")}.</p><button type="button" className="cv-link" onClick={() => open({ kind: "ownership" })}>Ownership detail <ArrowRight size={15} aria-hidden="true" /></button></div>
    </div>
  );
}

function Trend({ m }: { m: HubModel }) {
  const { effectiveScoreHistory: history, scoreAvailable, publicExplanation, country } = m;
  const change = scoreRuleChangeFor(country.iso2);
  const first = history[0];
  const last = history[history.length - 1];
  if (!scoreAvailable || history.length < 2) {
    return <p className="cv-note">{scoreAvailable ? "We have one score on record so far, so there is no trend to draw yet." : "A trend will appear when there is enough information to publish a score."}</p>;
  }
  const start = Date.parse(first.date);
  const length = Date.parse(last.date) - start || 1;
  const points = history.map((item) => [((Date.parse(item.date) - start) / length) * 600, 70 - item.score * 7]);
  const moved = Math.round((last.score - first.score) * 10) / 10;
  return (
    <div className="cv-trend">
      <div>
        <strong>{moved === 0 ? "No change" : `${moved > 0 ? "Up" : "Down"} ${Math.abs(moved).toFixed(1)}`} since {formatDate(first.date)}</strong>
        <p>{first.score.toFixed(1)} then, {last.score.toFixed(1)} on {formatDate(last.date)}. {history.length} readings.</p>
        {change && <p data-testid="trend-rule-change">Our own rule changed on {formatDate(change.date)} and moved this score from {change.before.toFixed(1)} to {change.after.toFixed(1)}. The country did not change that day.</p>}
        {!change && <p>{publicExplanation.statusExplanation}</p>}
      </div>
      <figure>
        <svg viewBox="-6 -6 612 82" preserveAspectRatio="none" role="img" aria-label={`Score from ${first.score.toFixed(1)} on ${formatDate(first.date)} to ${last.score.toFixed(1)} on ${formatDate(last.date)}, on a scale of 0 to 10.`}>
          {[0, 35, 70].map((y) => <path key={y} d={`M0 ${y}H600`} className="cv-trend__grid" />)}
          <polyline points={points.map((point) => point.join(",")).join(" ")} className="cv-trend__line" vectorEffect="non-scaling-stroke" />
        </svg>
        <figcaption><span>{formatDate(first.date)}</span><span>Scale 0 to 10</span><span>{formatDate(last.date)}</span></figcaption>
      </figure>
    </div>
  );
}
