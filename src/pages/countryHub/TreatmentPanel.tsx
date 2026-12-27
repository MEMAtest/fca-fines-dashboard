import { CheckCircle2, ShieldCheck } from "lucide-react";
import { activityAnchor } from "./OverviewPanel.js";
import { CONSIDER_ICON } from "./shared.js";
import type { HubModel } from "./model.js";

export function TreatmentPanel({ m }: { m: HubModel }) {
  const { decision, tiles, sanctionsStatement } = m;
  return (
    <>
      <section className="cp-section" id="cx-sec-treatment">
        <h2>Recommended treatment and what it means for each activity</h2>
        <div className="cp-split cp-split--wide">
          <div className="cx-card cp-treatment">
            <h3>{decision.treatmentHeadline}</h3>
            <p>{decision.treatment}</p>
            <p className="cp-note">{sanctionsStatement.screening}</p>
          </div>
          <div className="cx-card">
            <h3>Checklist</h3>
            <ul className="cp-checks">
              {decision.treatmentChecklist.map((item) => <li key={item}><CheckCircle2 size={17} aria-hidden="true" /> {item}</li>)}
            </ul>
          </div>
        </div>
        <ul className="cp-activities">
          {decision.businessImpact.map((row) => (
            <li key={row.activity} id={activityAnchor(row.activity)} className="cx-card">
              <h3>{row.activity} <span className={`cp-level cp-level--${row.level.toLowerCase()}`}>{row.level}</span></h3>
              <p>{row.implication}</p>
              <p className="cp-note">{row.driver}</p>
            </li>
          ))}
        </ul>
        <p className="cp-note">
          Each level is set from the evidence named beneath it. Only a sanctions programme we hold can set
          &ldquo;Restricted&rdquo;; the rest follow the assessed risk. Generic guidance, not legal advice.
        </p>
      </section>

      <section className="cp-section" id="cx-sec-consider">
        <h2>What firms should consider</h2>
        <div className="cx-card">
          <ul className="cp-consider">
            {decision.considerations.map((row) => {
              const Icon = CONSIDER_ICON[row.key] ?? ShieldCheck;
              return (
                <li key={row.key}>
                  <h3><Icon size={19} aria-hidden="true" /> {row.factor}</h3>
                  <p><b>Why it matters. </b>{row.why}</p>
                  <ul aria-label={`What reduces the risk: ${row.factor}`}>{row.mitigants.map((item) => <li key={item}>{item}</li>)}</ul>
                </li>
              );
            })}
          </ul>
        </div>
      </section>

      <div className="cp-split cp-split--wide">
        <section className="cp-section" id="controls">
          <h2>Recommended controls</h2>
          <ul className="cx-card cp-controls">
            {tiles.map((tile) => (
              <li key={tile.name}>
                <strong>{tile.name}</strong>
                <span className={`cp-level cp-level--${tile.priority.toLowerCase()}`}>{tile.priority} priority</span>
                <p>{tile.blurb}</p>
              </li>
            ))}
          </ul>
        </section>
        <section className="cp-section" id="edd-triggers">
          <h2>Enhanced due diligence triggers</h2>
          <ul className="cx-card cp-checks">
            {decision.eddTriggers.map((item) => <li key={item}><CheckCircle2 size={17} aria-hidden="true" /> {item}</li>)}
          </ul>
        </section>
      </div>
    </>
  );
}
