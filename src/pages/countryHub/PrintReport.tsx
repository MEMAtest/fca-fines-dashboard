import type { ReactNode } from "react";
import { bandRiskLabel } from "../../components/risk/riskBands.js";
import { recentChangesForCountry } from "../../data/countryChanges.js";
import { EXPOSURE_HEADING, exposureSummary } from "../../data/countryExposureSummary.js";
import { COUNTRY_SCORE_MEASURES } from "../../data/countryRiskV3Presentation.js";
import { countryBrief } from "../../data/countryBrief.js";
import { egmontCoverState, getEgmontCover } from "../../data/egmontMembership.js";
import { formatDate } from "../../data/countryView.js";
import { unscoredStatusLabel } from "../../data/unscoredStatus.js";
import { countryRules, FIRM_HOMES, homeOf, RULES_CHECKED_AT, RULES_SCOPE, rulesSummary } from "../../data/countryRules.js";
import { useFirmHome } from "../../hooks/useFirmHome.js";
import { LISTS_AND_SCORE } from "../../data/officialLists.js";
import { indicatorsFor } from "./indicators.js";
import { figure, RiskScale } from "./kit.js";
import type { HubModel } from "./model.js";
import { rankLabel } from "./shared.js";
import { SOURCE_USE_LABEL, sourceLibrary } from "./sourceLibrary.js";
import { ACTIVITIES, activityById, checksFor, withDefaults, type ActivityId } from "./treatmentPlan.js";
import type { Checklist } from "./useChecklist.js";
import "../../styles/print-report.css";

function Part({ title, children, className }: { title: string; children: ReactNode; className?: string }) {
  return <section className={className}><h2>{title}</h2>{children}</section>;
}

/** The checks for one activity, with the reader's ticks and notes when they have started. */
function Checks({ m, list, id }: { m: HubModel; list: Checklist; id: ActivityId }) {
  const activity = activityById(id);
  const work = list.workFor(id);
  const answers = withDefaults(activity, work.answers);
  const given = activity.questions.flatMap((question) => {
    const chosen = question.options.find(([key]) => key === answers[question.id]);
    return chosen ? [`${question.label.replace(/\?$/, "")}: ${chosen[1]}`] : [];
  });
  return (
    <div className="pr-checks">
      <h3>{activity.title}</h3>
      <p>{given.join(". ")}.</p>
      <ul>
        {checksFor(id, answers, m.position).map((item) => (
          <li key={item.key}>
            <span aria-hidden="true">{work.done.includes(item.key) ? "☑" : "☐"}</span>
            <div><b>{item.title}</b>{work.done.includes(item.key) ? " (done)" : ""}<small>{item.consider.join(" · ")}</small>{work.notes[item.key] && <small><b>Note:</b> {work.notes[item.key]}</small>}</div>
          </li>
        ))}
      </ul>
    </div>
  );
}

/**
 * The report on paper. The screen spreads this over tabs and windows; paper
 * gets each fact once: the answer, why, what to do, then the figures and sources.
 */
export default function PrintReport({ m, list }: { m: HubModel; list: Checklist }) {
  const [home] = useFirmHome();
  const rules = home && countryRules(home, m.ruleFacts);
  const { country, view, publicExplanation, publishedScore, publishedBand, rank, globalAverage, listNames, officialLists, sanctionsStatement, decision, bandNote, regulatory, egmont } = m;
  const brief = countryBrief(view);
  const exposure = exposureSummary(country.iso2);
  const cover = getEgmontCover(country.iso2);
  const missing = unscoredStatusLabel(country.iso2);
  const changes = recentChangesForCountry(country.iso2, 6);
  const started = ACTIVITIES.map((item) => item.id).filter((id) => {
    const work = list.workFor(id);
    return work.done.length || Object.values(work.notes).some(Boolean) || Object.values(work.points).some((points) => points.length);
  });
  const notes = [
    publishedScore === null && "No score is published. This does not mean the risk is low.",
    m.riskV3.status === "provisional" && (bandNote ?? "Some information is missing. Do not read this as low risk."),
    publicExplanation.minimumNote,
    decision.treatmentNote,
    ...publicExplanation.missingInformation.map((item) => `${item}.`),
  ].filter((item): item is string => Boolean(item));
  return (
    <article className="pr" aria-label={`Country risk report: ${country.name}`}>
      <section className="pr-answer">
        <p className="pr-figure">{publishedScore === null ? <b>Not scored</b> : <><b>{publishedScore.toFixed(1)}</b> out of 10</>}
          <span>{publishedBand ? bandRiskLabel(publishedBand) : missing}</span>
          <small>{rankLabel(rank.rank, rank.total)}. World average {globalAverage.toFixed(1)}.</small></p>
        <RiskScale score={publishedScore} band={publishedBand} missing={missing} />
        <dl>
          <div><dt>Official lists</dt><dd>{listNames.join(", ") || "On none of the six we check"}</dd></div>
          <div><dt>Country sanctions</dt><dd>{brief.renewal ? "EU measures renewed · check scope" : brief.verify ? "Check before relying on this" : sanctionsStatement.headline}</dd></div>
          <div><dt>Recommended treatment</dt><dd>{decision.treatmentHeadline}</dd></div>
          <div><dt>Evidence</dt><dd>{publicExplanation.statusLabel}</dd></div>
          <div className="pr-exposure"><dt>{EXPOSURE_HEADING}</dt><dd>Crime exposure: {exposure.crime}. Conflict: {exposure.conflict}.</dd></div>
        </dl>
        <p className="pr-note pr-small">{COUNTRY_SCORE_MEASURES}</p>
        {brief.renewal && <p className="pr-note">{brief.restriction}</p>}
        {notes.length > 0 && <p className="pr-note">{[...new Set(notes)].join(" ")}</p>}
      </section>

      <Part title="Why this rating">
        <p>{decision.verdictHeadline}. Method {m.riskV3.methodologyVersion}. Each part is scored 0 to 10, where higher means more risk.</p>
        <table>
          <thead><tr><th>Part of the score</th><th>Risk</th><th>Weight</th><th>Adds</th></tr></thead>
          <tbody>{publicExplanation.pillars.map((pillar) => (
            <tr key={pillar.key}><td>{pillar.label}</td><td>{pillar.score === null ? "Not available" : pillar.score.toFixed(1)}</td>
              <td>{pillar.score === null ? "Shared by the others" : `${Math.round(pillar.appliedWeight * 100)}%`}</td><td>{pillar.score === null ? "" : figure(pillar.contribution)}</td></tr>
          ))}</tbody>
        </table>
      </Part>

      <Part title="What this means for a firm">
        <table>
          <thead><tr><th>Activity</th><th>Level</th><th>What to do</th><th>Because</th></tr></thead>
          <tbody>{decision.businessImpact.map((row) => <tr key={row.activity}><td>{row.activity}</td><td><b>{row.level}</b></td><td>{row.implication}</td><td>{row.driver}</td></tr>)}</tbody>
        </table>
      </Part>

      <Part title={started.length ? "Your checklist" : "Checks to make when taking on a customer"}>
        {(started.length ? started : ["onboarding" as const]).map((id) => <Checks key={id} m={m} list={list} id={id} />)}
        <p className="pr-small">General prompts, not legal advice.</p>
      </Part>

      <div className="pr-two">
        <Part title="What to watch">
          {m.watchpointsAll.length ? <ul>{m.watchpointsAll.map((item) => <li key={item}>{item}</li>)}</ul> : <p>No specific watchpoint is recorded.</p>}
          <p>{m.nextPlenaryLabel}.</p>
        </Part>
        <Part title="Recent changes">
          {changes.length ? <ul>{changes.map((event) => <li key={event.date + event.title}><b>{formatDate(event.date)}.</b> {event.title}</li>)}</ul> : <p>No change is on record yet.</p>}
        </Part>
      </div>

      <Part title="The figures behind each part" className="pr-figures">
        <div>
          {publicExplanation.pillars.map((pillar) => {
            const rows = indicatorsFor(country.iso2, pillar.key);
            return rows.length > 0 && (
              <table key={pillar.key}>
                <thead><tr><th>{pillar.label}</th><th>Risk</th></tr></thead>
                <tbody>{rows.map((row) => <tr key={row.label}><td>{row.label}<small>{row.note}</small></td><td>{figure(row.risk)}</td></tr>)}</tbody>
              </table>
            );
          })}
          <table>
            <thead><tr><th>Sector exposure</th><th>Level</th></tr></thead>
            <tbody>{m.sectorExposure.map((row) => <tr key={row.sector}><td>{row.sector}<small>{row.rationale}</small></td><td>{row.level}</td></tr>)}</tbody>
          </table>
        </div>
      </Part>

      <Part title="Official lists">
        <table>
          <thead><tr><th>List</th><th>{country.name}</th><th>List dated</th><th>As at</th></tr></thead>
          <tbody>{officialLists.map((row) => (
            <tr key={row.id}><td>{row.name}<small>{row.publisher}</small></td><td><b>{row.status}</b>{row.note && <small>{row.note}</small>}</td>
              <td>{row.edition ? formatDate(row.edition) : "No date given"}</td><td>{formatDate(row.checkedAt)}</td></tr>
          ))}</tbody>
        </table>
        <p className="pr-small">{LISTS_AND_SCORE}</p>
      </Part>

      <Part title={home ? `Rules that apply to a firm in ${home === "fr" ? "" : "the "}${homeOf(home).short}` : "Rules that apply, by where a firm is based"}>
        <table>
          <tbody>{home ? <><tr><td colSpan={2}><b>{rulesSummary(home, m.ruleFacts.name, rules!)}</b></td></tr>
            {[...rules!.must, ...rules!.business].map((rule) => <tr key={rule.title}><td>{rule.title}<small>{rule.because}</small></td><td>{rule.provision}<small>{rule.who}</small></td></tr>)}</>
            : FIRM_HOMES.map(({ id, label }) => <tr key={id}><td>{label}</td><td>{rulesSummary(id, m.ruleFacts.name, countryRules(id, m.ruleFacts))}</td></tr>)}</tbody>
        </table>
        <p className="pr-small">{RULES_SCOPE} Rules as at {formatDate(RULES_CHECKED_AT)}.</p>
      </Part>

      <Part title="Regulators">
        <p>{m.fatfNetworkLabel}. {egmont ? `Its financial intelligence unit${egmont.fiu ? ` (${egmont.fiu})` : ""} is in the Egmont Group${egmont.suspended ? ", suspended since October 2023" : ""}.` : cover ? `Its reports go to ${cover.fiu}, the unit for ${egmontCoverState(cover.state)}, which is in the Egmont Group.` : "It has no financial intelligence unit in the Egmont Group."}
          {regulatory.regulators.length > 0 && ` We track ${regulatory.regulators.map((item) => `${item.fullName} (${item.code})`).join(", ")}.`}</p>
      </Part>

      <Part title="Sources">
        {brief.renewal && <p className="pr-small">EU decision {brief.renewal.decision} · Effective {formatDate(brief.renewal.effectiveFrom)} · <a href={brief.renewal.sourceUrl}>{brief.renewal.sourceUrl}</a></p>}
        <table className="pr-sources">
          <thead><tr><th>Source</th><th>What it says</th><th>Used for</th><th>Dates</th></tr></thead>
          <tbody>{sourceLibrary(m).map((item) => (
            <tr key={item.id}><td>{item.title}<small>{item.url.replace(/^https?:\/\/(www\.)?/, "")}</small></td><td>{item.finding}</td>
              <td>{item.use === "score" && item.pillars.length === 0 ? "Not used for this country" : SOURCE_USE_LABEL[item.use]}</td><td>{item.dates.map(([label, value]) => <small key={label}>{label}: {value}</small>)}</td></tr>
          ))}</tbody>
        </table>
      </Part>
    </article>
  );
}
