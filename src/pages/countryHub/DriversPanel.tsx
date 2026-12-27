import { Info, Scale } from "lucide-react";
import { BO_REGISTERS_REVIEWED, BO_REGISTERS_SOURCE_URL } from "../../data/boRegisters.js";
import { COUNTRY_RISK_V3_PILLAR_PLAIN } from "../../data/countryRiskV3Presentation.js";
import { scoreRuleChangeFor } from "../../data/countryRiskMethodology.js";
import { GOVERNANCE_VINTAGE } from "../../data/governanceData.js";
import { CountryRiskContextPanel } from "../../components/CountryRiskContextPanel.js";
import { CountryRiskEvidencePopover } from "../../components/CountryRiskEvidencePopover.js";
import { CountryRiskTrend } from "../../components/CountryRiskTrend.js";
import { CountryRiskV3Panel, countryRiskV3PanelPayload } from "../../components/CountryRiskV3Panel.js";
import { BAND_COLOUR } from "../../components/risk/riskBands.js";
import { bandFor } from "../../data/countryRiskScore.js";
import { AttrCard, SectCard } from "./cards.js";
import { PILLAR_ICON } from "./shared.js";
import type { HubModel } from "./model.js";

export function DriversPanel({ m, go }: { m: HubModel; go: (anchor: string) => void }) {
  const { view, publicExplanation, governanceEvidenceRows, scoreAvailable, publishedScore, trendSource, effectiveScoreHistory, riskV3, boReg, boRegisterAccess, countryRiskContext, decision, country } = m;
  const registerValue = [
    // Whether a regulated firm can read the register matters most, then how much it covers.
    boRegisterAccess.label,
    boReg?.since ? `live since ${boReg.since}` : null,
    boRegisterAccess.registers.length > 1 ? `${boRegisterAccess.registers.length} registers` : null,
    boRegisterAccess.registers.length > 0 && !boRegisterAccess.fullEconomy ? "sectoral coverage only" : null,
  ].filter(Boolean).join(" · ");

  return (
    <>
      <section className="cp-section" id="cx-sec-score">
        <h2>How the score is calculated</h2>
        <div className="cx-card">
          <ul className="cp-parts">
            {publicExplanation.pillars.map((pillar) => {
              const Icon = PILLAR_ICON[pillar.key] ?? Scale;
              const governance = pillar.key === "governance";
              return (
                <li key={pillar.key} className={pillar.score === null ? "cp-parts__none" : undefined}>
                  <Icon size={24} aria-hidden="true" />
                  <h3>
                    {pillar.label}{" "}
                    <CountryRiskEvidencePopover
                      compact
                      label={pillar.label}
                      description={pillar.explanation}
                      value={pillar.score === null ? null : `${pillar.score.toFixed(1)} / 10`}
                      weight={pillar.score === null ? null : `${Math.round(pillar.appliedWeight * 100)}%`}
                      contribution={pillar.contribution === null ? null : `${pillar.contribution.toFixed(1)} / 10`}
                      source={{
                        name: governance ? "World Bank Worldwide Governance Indicators (WGI)" : "FATF mutual-evaluation evidence",
                        url: governance ? "https://www.worldbank.org/en/publication/worldwide-governance-indicators" : "https://www.fatf-gafi.org/en/publications/Mutualevaluations/Fatf-methodology.html",
                        effectiveAt: governance ? GOVERNANCE_VINTAGE : view.lastPlenary,
                        confidence: riskV3.confidence,
                        note: governance ? "Higher published percentile means stronger governance; the score inverts it into risk direction." : pillar.explanation,
                      }}
                    />
                  </h3>
                  <p className="cp-parts__figure">{pillar.score === null ? "Not available" : <><b>{pillar.score.toFixed(1)}</b> / 10</>}</p>
                  <span className="cp-bar" aria-hidden="true">
                    {pillar.score !== null && <span style={{ width: `${pillar.score * 10}%`, background: BAND_COLOUR[bandFor(pillar.score)] }} />}
                  </span>
                  <p className="cp-parts__share">
                    {pillar.score === null ? "Not available, so the other weights are rebalanced" : `${Math.round(pillar.appliedWeight * 100)}% of the score${pillar.contribution === null ? "" : ` · adds ${pillar.contribution.toFixed(1)} points`}`}
                  </p>
                  <p>{COUNTRY_RISK_V3_PILLAR_PLAIN[pillar.key]}</p>
                </li>
              );
            })}
          </ul>
          <p className="cp-note">
            <Info size={14} aria-hidden="true" /> This score combines published external assessments with RegActions
            analysis. Missing information is never treated as low risk. Sanctions and FATF status are shown separately.
            They count in two cases only: a country on the EU high-risk list has a minimum score, which is higher if it is
            also under broad US, UK and EU sanctions; and the FATF listing is used where FATF has never evaluated the
            country.
          </p>
          <button type="button" className="px-link" onClick={() => go("methodology")}>Show the exact calculation</button>
        </div>
      </section>

      <section className="cp-section" id="cx-sec-drivers">
        <h2>Score detail and treatment overlays</h2>
        <div className="cp-split">
          <div className="cx-card">
            <h3>Supporting World Bank governance evidence</h3>
            {publicExplanation.missingInformation.map((message) => <p key={message} className="cp-warn">{message}</p>)}
            {governanceEvidenceRows.length > 0 ? (
              <>
                <ul className="cp-meters" aria-label="Supporting World Bank governance evidence">
                  {governanceEvidenceRows.map((row) => (
                    <li key={row.key}>
                      <span>{row.label}</span>
                      <span className="cp-bar" aria-hidden="true"><span style={{ width: `${row.risk * 10}%`, background: BAND_COLOUR[bandFor(row.risk)] }} /></span>
                      <span className="cp-meters__value">
                        <strong>{row.risk.toFixed(1)}/10 risk</strong>
                        <CountryRiskEvidencePopover
                          compact
                          label={row.label}
                          description="This supporting World Bank indicator is inverted from a governance percentile to the 0-10 risk direction used by RegActions. It contributes only through the 35% governance pillar and is not an additional score or treatment overlay."
                          value={`${row.risk.toFixed(1)} / 10 risk`}
                          source={{
                            name: "World Bank Worldwide Governance Indicators (WGI)",
                            url: row.source,
                            effectiveAt: row.vintage,
                            checkedAt: row.checkedAt,
                            confidence: riskV3.confidence,
                            note: `Published percentile ${row.percentile}/100; higher percentile means stronger governance.`,
                          }}
                        />
                      </span>
                    </li>
                  ))}
                </ul>
                <p className="cp-note">These six measures support the governance part of the score. They are not weighted a second time.</p>
              </>
            ) : <p className="cp-note">No World Bank governance evidence is held for this jurisdiction.</p>}
            <h3>Treatment overlays, not score inputs</h3>
            <ul>{decision.treatmentOverlays.map((overlay) => <li key={overlay}>{overlay}</li>)}</ul>
          </div>
          <CountryRiskV3Panel
            showHeadline={false}
            showPillars={false}
            payload={countryRiskV3PanelPayload(riskV3, {
              label: "Register status",
              value: registerValue,
              source: {
                name: "Open Ownership register map",
                url: BO_REGISTERS_SOURCE_URL,
                checkedAt: BO_REGISTERS_REVIEWED,
                note: "Register availability is context only and does not establish the accuracy or completeness of ownership information.",
              },
            })}
          />
        </div>
      </section>

      <section className="cp-section" id="cx-sec-decision">
        <h2>Has the score changed?</h2>
        <div className="cp-split">
          <CountryRiskTrend
            scoreAvailable={scoreAvailable}
            history={effectiveScoreHistory}
            source={trendSource}
            publishedScore={publishedScore}
            statusExplanation={publicExplanation.statusExplanation}
            ruleChange={scoreRuleChangeFor(country.iso2)}
          />
          <AttrCard m={m} />
        </div>
      </section>

      <section className="cp-section" id="cx-sec-sector">
        <h2>Sector exposure</h2>
        <SectCard m={m} />
      </section>

      {countryRiskContext && <CountryRiskContextPanel context={countryRiskContext} />}
    </>
  );
}
