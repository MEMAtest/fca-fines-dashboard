import "../../styles/country-dialogs.css";
import { useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, CalendarDays, ExternalLink, Info, Landmark, ShieldCheck } from "lucide-react";
import { CountryRiskContextPanel } from "../../components/CountryRiskContextPanel.js";
import { InsightDialog } from "../../components/insight/InsightDialog.js";
import { OwnRatingDialog } from "../../components/OwnRatingDialog.js";
import { PageWatchCard } from "../../components/PageWatchCard.js";
import { RiskPill } from "../../components/risk/RiskPill.js";
import { BO_REGISTERS_SOURCE_URL } from "../../data/boRegisters.js";
import { CHANGE_KIND_LABELS, recentChangesForCountry } from "../../data/countryChanges.js";
import { countrySlug } from "../../data/countries.js";
import { contributionShares, COUNTRY_RISK_V3_PILLAR_PLAIN, isEstimatedRating } from "../../data/countryRiskV3Presentation.js";
import { formatDate } from "../../data/countryView.js";
import { unscoredStatusLabel } from "../../data/unscoredStatus.js";
import { AttrCard } from "./cards.js";
import { ConflictSection } from "./ConflictSection.js";
import { CrimeExposureSection } from "./CrimeExposureSection.js";
import type { Detail, OpenDetail, WatchTab } from "./details.js";
import { AllFigures } from "./EvidencePanel.js";
import { indicatorsFor } from "./indicators.js";
import { Art, figure, Level, Meter, RiskScale, SubTabs, TabPanel } from "./kit.js";
import type { HubModel } from "./model.js";
import { OnboardingBrief } from "./OnboardingBrief.js";
import { RulesDialog } from "./RulesDialog.js";
import { Frameworks, WhoRegulates } from "./RegulatorySections.js";
import { CONSIDER_ICON, PILLAR_ICON } from "./shared.js";
import { sourceLibrary, SOURCE_USE_LABEL } from "./sourceLibrary.js";
import { activityById, checksFor, withDefaults, type ActivityId } from "./treatmentPlan.js";
import type { Checklist } from "./useChecklist.js";
import type { Go } from "./useProfileTabs.js";

interface Shared { m: HubModel; open: OpenDetail; close: () => void; go: Go }

const Done = ({ close, children }: { close: () => void; children?: ReactNode }) => (
  <>{children}<button type="button" className="cv-button cv-button--main" onClick={close}>Done</button></>
);

function Calculation({ m, close, go }: Shared) {
  const { publicExplanation, publishedScore, publishedBand, view, country } = m;
  const { calculation, missingInformation } = publicExplanation;
  const rows = (calculation?.rows ?? []).map((row) => {
    const weight = view.riskV3.pillars[row.key as keyof typeof view.riskV3.pillars].appliedWeight;
    return { ...row, adds: row.score * weight };
  });
  const sum = rows.reduce((total, row) => total + row.adds, 0);
  const shares = contributionShares(rows.map(row => row.adds));
  const shade = ["#b5521f", "#3c8a5c", "#0c4a35", "#a8742a"];
  return (
    <InsightDialog className="cv-dialog cv-dialog--wide" title="How the country risk score is calculated" lead={`${country.name} · V${m.riskV3.methodologyVersion}: each part is scored from 0 to 10, weighted and added together.`} onClose={close}
      footer={<Done close={close}><button type="button" className="cv-button" onClick={() => go("evidence")}>View the evidence <ArrowRight size={16} aria-hidden="true" /></button></Done>}>
      <div className="cv-calc__top">
        <p className="cv-calc__score">{publishedScore === null ? <b className="cv-none">Not scored</b> : <><b>{publishedScore.toFixed(1)}</b> / 10</>} <RiskPill band={publishedBand} missing={unscoredStatusLabel(country.iso2)} /></p>
        <RiskScale score={publishedScore} band={publishedBand} missing={unscoredStatusLabel(country.iso2)} />
      </div>
      {rows.length > 0 ? (
        <>
          <ul className="cv-calc__parts">
            {rows.map((row) => {
              const Icon = PILLAR_ICON[row.key];
              return (
                <li key={row.key}>
                  <Icon size={26} strokeWidth={1.5} aria-hidden="true" />
                  <div><h3>{row.label}</h3><p>{row.score.toFixed(1)} × {row.weightPct}%</p></div>
                  <strong>{row.adds.toFixed(3)}<small> points</small></strong>
                </li>
              );
            })}
          </ul>
          <p className="cv-note">Share of the score before any minimum</p>
          <div className="cv-calc__bar" aria-hidden="true">
            {rows.map((row, index) => row.adds > 0 && <span key={row.key} style={{ flexGrow: row.adds, background: shade[index] }}>{shares[index]}%</span>)}
          </div>
          <p className="cv-calc__sum">{rows.map((row) => row.adds.toFixed(3)).join(" + ")} = <b>{sum.toFixed(3)}</b> <ArrowRight size={16} aria-hidden="true" /> <b className="cv-chip">{calculation!.total.toFixed(1)} rounded</b></p>
          {calculation!.minimum && <p className="cv-warn">{publicExplanation.minimumNote}{" "}
            <a href={m.riskV3.minimumScore?.sourceUrl} target="_blank" rel="noopener noreferrer">Official source</a></p>}
        </>
      ) : <p className="cv-warn">No headline score is published for {country.name}, so there is no calculation to show.</p>}
      {m.riskV3.status === "provisional" && <p className="cv-warn">{isEstimatedRating(m.riskV3)
        ? "Provisional rating. The four parts carry their usual weights, but governance and political stability are estimated."
        : "Provisional rating. The calculation uses the previous weights for the evidence available."}</p>}
      {m.riskV3.sensitivity.assessmentAge && <p className="cv-note">Full assessment: {m.riskV3.sensitivity.assessmentAge.fullAssessment}. A later review of laws does not by itself update the effectiveness grades.</p>}
      {country.iso2 === "SL" && <p className="cv-note">The sixth regional follow-up updated two technical grades (R19 and R34) to largely compliant. This affects the rules score, not the assessment of how controls work.</p>}
      {m.riskV3.sensitivity.nearThreshold && <p className="cv-note">Close to a rating boundary. Check the underlying evidence before changing customer checks.</p>}
      {m.bandNote && <p className="cv-warn">{m.bandNote}</p>}
      {missingInformation.length > 0 && <p className="cv-warn">{missingInformation.join(". ")}.{m.riskV3.status === "provisional" && " Missing information is never treated as zero risk."}</p>}
      <div className="cv-calc__notes">
        <div><h3>What affects the score</h3><p>{rows.map((row) => `${row.label} (${row.weightPct}%)`).join(", ")}. The EU high-risk list and certain financial restrictions can set a minimum. Only the highest minimum applies.</p></div>
        <div><h3>What does not</h3><p>A single named designation, enforcement activity and the corruption index do not add points. A FATF listing counts only when eligible assessment grades are missing. The rating is not a decision about a customer.</p></div>
      </div>
    </InsightDialog>
  );
}

function Assessment({ m, pillar: key, close, open }: Shared & { pillar: string }) {
  const { publicExplanation, country } = m;
  const pillar = publicExplanation.pillars.find((item) => item.key === key) ?? publicExplanation.pillars[0];
  const groups = indicatorsFor(country.iso2, pillar.key);
  const [group, setGroup] = useState("all");
  const source = sourceLibrary(m).find((item) => item.id === (key === "governance" || key === "stability" ? "governance" : key === "icrg" ? "fatf-list" : "fatf-assessment"))!;
  const ratings = groups.filter((item) => group === "all" || item.label === group).flatMap((item) => item.ratings);
  return (
    <InsightDialog className="cv-dialog cv-dialog--wide" title={`${pillar.label}: ${pillar.score === null ? "not available" : `${pillar.score.toFixed(1)} out of 10`}`} lead={COUNTRY_RISK_V3_PILLAR_PLAIN[pillar.key]} onClose={close}
      footer={<Done close={close}><button type="button" className="cv-button" onClick={() => open({ kind: "source", id: source.id })}>About this source <ArrowRight size={16} aria-hidden="true" /></button></Done>}>
      {groups.length === 0 ? <p className="cv-warn">{pillar.key === "icrg" ? `Eligible assessment grades are unavailable for ${country.name}, so its public listing is used in place of ratings. Status: ${m.statusHeading}.` : `No ratings are published for ${country.name}. That is a gap, not a sign of low risk.`}</p> : (
        <div className={ratings.length ? "cv-assess" : undefined}>
          <ul className="cv-indicators">
            {groups.map((item) => <li key={item.label}><span>{item.label}<small>{item.note}</small></span><Meter value={item.risk} /><b>{figure(item.risk)}</b></li>)}
          </ul>
          {(ratings.length > 0 || group !== "all") && (
            <div>
              <div className="cv-assess__head">
                <label className="cv-pick"><span>Show ratings for</span>
                  <select value={group} onChange={(event) => setGroup(event.target.value)}><option value="all">Every group</option>{groups.map((item) => <option key={item.label}>{item.label}</option>)}</select>
                </label>
                <span className="cv-ratings-count">{ratings.length} {ratings.length === 1 ? "rating" : "ratings"}{ratings.length > 11 ? " · scroll to view all" : ""}</span>
              </div>
              <ul className="cv-ratings">{ratings.map((item) => <li key={item.code}><b>{item.code}</b><span>{item.label}</span><em data-risk={item.risk === null ? "none" : item.risk > 6 ? "high" : item.risk > 3 ? "some" : "low"}>{item.rating}</em></li>)}</ul>
            </div>
          )}
        </div>
      )}
      <p className="cv-note">Higher figures mean more risk. {pillar.key === "governance" || pillar.key === "stability" ? "Stronger World Bank governance indicators mean lower risk." : pillar.key === "icrg" ? "" : "The figures come from FATF’s published ratings, converted to a 0 to 10 scale."}</p>
    </InsightDialog>
  );
}

type SourceTab = "summary" | "factors" | "history";

function Source({ m, id, close, go }: Shared & { id: string }) {
  const item = sourceLibrary(m).find((entry) => entry.id === id);
  const [tab, setTab] = useState<SourceTab>("summary");
  if (!item) return null;
  const pillars = m.publicExplanation.pillars.filter((pillar) => item.pillars.includes(pillar.key));
  const groups = pillars.flatMap((pillar) => indicatorsFor(m.country.iso2, pillar.key));
  return (
    <InsightDialog className="cv-dialog cv-dialog--wide" eyebrow="Source detail" title={item.title} lead={item.about} onClose={close}
      footer={<Done close={close}>{pillars.length > 0 && <button type="button" className="cv-button" onClick={() => go("drivers")}>View linked risk drivers <ArrowRight size={16} aria-hidden="true" /></button>}</Done>}>
      <SubTabs id="cv-source" label="Source detail" look="small" value={tab} onChange={setTab} items={[{ id: "summary", label: "Summary" }, { id: "factors", label: "Figures" }, { id: "history", label: "Changes" }]} />
      <div className="cv-source">
        <TabPanel id="cv-source" value={tab}>
          {tab === "summary" && (
            <>
              <h3>What it says about {m.country.name}</h3>
              <p className="cv-lead">{item.finding}</p>
              {pillars.length > 0 ? (
                <ul className="cv-linked">{pillars.map((pillar) => {
                  const Icon = PILLAR_ICON[pillar.key];
                  return <li key={pillar.key}><Icon size={24} strokeWidth={1.5} aria-hidden="true" /><div><strong>{pillar.label}</strong><Meter value={pillar.score} /><small>{pillar.score === null ? "Not available" : `${pillar.score.toFixed(1)} out of 10, ${Math.round(pillar.appliedWeight * 100)}% of the score`}</small></div></li>;
                })}</ul>
              ) : <p className="cv-note">{item.use === "context" ? "Background only. It never changes the score." : item.id === "eu-high-risk" ? "It sets a minimum score and calls for closer checks." : item.use === "score" ? `Usually part of the score. ${m.country.name} has no published ratings here, so the other parts carry its weight.` : "It changes the recommended treatment, not the score."}</p>}
              {item.limits && <p className="cv-note">{item.limits}</p>}
            </>
          )}
          {tab === "factors" && (groups.length > 0
            ? <ul className="cv-indicators">{groups.map((entry) => <li key={entry.label}><span>{entry.label}<small>{entry.note}</small></span><Meter value={entry.risk} /><b>{figure(entry.risk)}</b></li>)}</ul>
            : <p>No separate figures are published for {m.country.name} from this source.</p>)}
          {tab === "history" && (item.changes.length > 0
            ? <ul className="cv-timeline">{item.changes.map((event) => <li key={event.date + event.title}><b>{formatDate(event.date)}</b><span><strong>{event.title}</strong>{event.detail}</span></li>)}</ul>
            : <p>We have no change on record for {m.country.name} from this source.</p>)}
        </TabPanel>
        <aside className="cv-record cv-record--rows">
          <h3>Source record</h3>
          <dl className="cv-pairs">
            <div><dt><Landmark size={17} aria-hidden="true" /> Publisher</dt><dd>{item.publisher}</dd></div>
            <div><dt><ShieldCheck size={17} aria-hidden="true" /> Used for</dt><dd>{item.use === "score" && pillars.length === 0 ? "Not used for this country" : SOURCE_USE_LABEL[item.use]}</dd></div>
            <div><dt><Info size={17} aria-hidden="true" /> State</dt><dd>{item.state}</dd></div>
            {item.dates.map(([label, value]) => <div key={label}><dt><CalendarDays size={17} aria-hidden="true" /> {label}</dt><dd>{value}</dd></div>)}
          </dl>
          <a className="cv-button cv-button--main" href={item.url} target="_blank" rel="noopener noreferrer"><ExternalLink size={16} aria-hidden="true" /> Open the original</a>
        </aside>
      </div>
    </InsightDialog>
  );
}

function Watch({ m, tab: first, close, go }: Shared & { tab: WatchTab }) {
  const { country, watchpointsAll, publishedScore, publishedBand, statusHeading } = m;
  const [tab, setTab] = useState<WatchTab>(first);
  const events = recentChangesForCountry(country.iso2, 8);
  return (
    <InsightDialog className="cv-dialog cv-dialog--wide" title="Country watchpoints" lead={`What to keep an eye on for ${country.name}, what has changed and how to hear about it.`} onClose={close}
      footer={<Done close={close}><Link className="cv-button" to="/countries/changes">All country changes</Link></Done>}>
      <SubTabs id="cv-watch" label="Country watchpoints" look="small" value={tab} onChange={setTab} items={[{ id: "watchpoints", label: "Watchpoints" }, { id: "recent", label: "Recent developments" }, { id: "settings", label: "Email alerts" }]} />
      <TabPanel id="cv-watch" value={tab} className="cv-watch">
        {tab === "watchpoints" && (
          <>
            <p className="cv-watch__now"><b>{publishedScore === null ? "Not scored" : `${publishedScore.toFixed(1)} / 10`}</b> <RiskPill band={publishedBand} missing={unscoredStatusLabel(country.iso2)} /> <span>FATF: {statusHeading.toLowerCase()}</span></p>
            {watchpointsAll.length > 0 ? <ul className="cv-points">{watchpointsAll.map((item) => <li key={item}>{item}</li>)}</ul> : <p>No specific watchpoint is recorded for {country.name}.</p>}
            <button type="button" className="cv-link" onClick={() => go("evidence")}>Review the evidence <ArrowRight size={16} aria-hidden="true" /></button>
          </>
        )}
        {tab === "recent" && (events.length > 0
          ? <ul className="cv-timeline">{events.map((event) => <li key={event.date + event.title}><b>{formatDate(event.date)}</b><span><strong>{event.title}</strong>{event.detail} <small>{CHANGE_KIND_LABELS[event.kind]}</small></span></li>)}</ul>
          : <p>No change is on record for {country.name} yet.</p>)}
        {tab === "settings" && <PageWatchCard path={`/countries/${countrySlug(country)}`} />}
      </TabPanel>
    </InsightDialog>
  );
}

function CheckDetail({ m, activity: id, check, close, list }: Shared & { activity: ActivityId; check: string; list: Checklist }) {
  const activity = activityById(id);
  const work = list.workFor(id);
  const answers = withDefaults(activity, work.answers);
  const item = checksFor(id, answers, m.position).find((entry) => entry.id === check);
  const key = item?.key ?? "";
  const [points, setPoints] = useState<number[]>(work.points[key] ?? []);
  const [note, setNote] = useState(work.notes[key] ?? "");
  if (!item) return null;
  const add = () => {
    list.update(id, (current) => ({
      points: { ...current.points, [key]: points },
      notes: { ...current.notes, [key]: note.trim() },
      // Taking a point back also takes back the tick, so a finished check always has every point covered.
      done: points.length === item.consider.length ? [...new Set([...current.done, key])]
        : (work.points[key]?.length ?? 0) > points.length ? current.done.filter((entry) => entry !== key) : current.done,
    }));
    close();
  };
  const first = activity.questions[0];
  const choice = first.options.find(([key]) => key === answers[first.id])?.[1];
  return (
    <InsightDialog className="cv-dialog cv-dialog--wide" eyebrow={`${m.country.name} · ${activity.title}${choice ? ` · ${choice}` : ""}`} title={item.title} lead={item.summary} onClose={close}
      footer={(
        <>
          <label className="cv-note-field"><span>Your notes</span><input type="text" maxLength={500} value={note} onChange={(event) => setNote(event.target.value)} placeholder="Leave out customer names." /></label>
          <button type="button" className="cv-button" onClick={close}>Cancel</button>
          <button type="button" className="cv-button cv-button--main" onClick={add}>Add to checklist</button>
        </>
      )}>
      <div className="cv-check">
        <div className="cv-check__art">
          {check === "ownership" ? (
            <div className="cv-tree" aria-hidden="true"><Art name="owners" /><i /><div><span><Art name="corporate" /></span><span><Art name="corporate" /></span></div><i /><span><Art name="firm" /></span></div>
          ) : <Art name={item.art} />}
        </div>
        <div>
          <h3>What to consider</h3>
          <ul className="cv-ticks">
            {item.consider.map((point, index) => (
              <li key={point}><label><input type="checkbox" checked={points.includes(index)} onChange={() => setPoints((current) => (current.includes(index) ? current.filter((entry) => entry !== index) : [...current, index]))} /> {point}</label></li>
            ))}
          </ul>
          <h3>Evidence that could help</h3>
          <ul className="cv-tags">{item.evidence.map((entry) => <li key={entry}>{entry}</li>)}</ul>
          <p className="cv-warn">{item.caution}</p>
          <p className="cv-note">General prompt, not legal advice. Some of these points are legal duties for regulated firms.</p>
        </div>
      </div>
    </InsightDialog>
  );
}

function Guidance({ m, part, close, open }: Shared & { part: "controls" | "triggers" | "why" }) {
  const { decision, tiles, sanctionsStatement } = m;
  const title = { controls: "Recommended controls", triggers: "When to do enhanced checks", why: "Why this treatment?" }[part];
  return (
    <InsightDialog className="cv-dialog cv-dialog--wide" title={title} lead={part === "why" ? decision.treatment : `${m.country.name}: ${decision.treatmentHeadline}.`} onClose={close}
      footer={<Done close={close}><span className="cv-note">General guidance, not legal advice.</span></Done>}>
      {decision.treatmentNote && <p className="cv-note">{decision.treatmentNote}</p>}
      {part === "controls" && (
        <div className="cv-assess">
          <ul className="cv-controls">{tiles.map((tile) => <li key={tile.name}><strong>{tile.name}</strong> <Level level={tile.priority} /><p>{tile.blurb}</p></li>)}</ul>
          <div><h3>For {m.country.name}</h3><ul className="cv-points">{decision.treatmentChecklist.map((item) => <li key={item}>{item}</li>)}</ul></div>
        </div>
      )}
      {part === "triggers" && <><p>Any one of these is a reason to go beyond standard checks.</p><ul className="cv-tags cv-tags--large">{decision.eddTriggers.map((item) => <li key={item}>{item}</li>)}</ul></>}
      {part === "why" && (
        <>
          <ul className="cv-consider">
            {decision.considerations.map((row) => {
              const Icon = CONSIDER_ICON[row.key] ?? ShieldCheck;
              return <li key={row.key}><h3><Icon size={20} strokeWidth={1.6} aria-hidden="true" /> {row.factor}</h3><p>{row.why}</p><ul>{row.mitigants.map((item) => <li key={item}>{item}</li>)}</ul></li>;
            })}
          </ul>
          <p className="cv-note">{sanctionsStatement.screening} Only a sanctions programme we hold can set “Restricted”. A lower country score does not reduce the checks.</p>
          <button type="button" className="cv-link" onClick={() => open({ kind: "calculation" })}>See how the score is worked out <ArrowRight size={16} aria-hidden="true" /></button>
        </>
      )}
    </InsightDialog>
  );
}

function Ownership({ m, close, open }: Shared) {
  const { country, riskV3, boRegisterAccess, boReg } = m;
  const evidence = riskV3.beneficialOwnership;
  const rows: Array<[string, string, number | null]> = [
    ["How well the rules work", "FATF outcome 5", evidence.effectiveness],
    ["Rules for companies", "FATF recommendation 24", evidence.companies],
    ["Rules for trusts", "FATF recommendation 25", evidence.trustsAndArrangements],
  ];
  return (
    <InsightDialog className="cv-dialog cv-dialog--wide" title="Company ownership" lead={`How easy it is to find out who really owns a company in ${country.name}.`} onClose={close}
      footer={<Done close={close}><a className="cv-button" href={BO_REGISTERS_SOURCE_URL} target="_blank" rel="noopener noreferrer">Register source <ExternalLink size={15} aria-hidden="true" /></a></Done>}>
      <div className="cv-source">
        <div>
          <h3>{evidence.score === null ? "No ownership score is available" : `Risk ${evidence.score.toFixed(1)} out of 10`}</h3>
          <ul className="cv-indicators">
            {rows.map(([label, note, risk]) => <li key={label}><span>{label}<small>{note}</small></span><Meter value={risk} /><b>{figure(risk)}</b></li>)}
          </ul>
          <p className="cv-note">Higher means more risk. These ratings already sit inside the country score, so this figure is not added again.</p>
        </div>
        <aside className="cv-record">
          <h3>Ownership register</h3>
          <dl className="cv-pairs">
            <div><dt>Who can use it</dt><dd>{boRegisterAccess.label}</dd></div>
            {boReg?.since && <div><dt>Live since</dt><dd>{boReg.since}</dd></div>}
            {boRegisterAccess.registers.length > 1 && <div><dt>Registers</dt><dd>{boRegisterAccess.registers.length}</dd></div>}
            {boRegisterAccess.registers.length > 0 && !boRegisterAccess.fullEconomy && <div><dt>Coverage</dt><dd>Some sectors only</dd></div>}
          </dl>
          <p className="cv-note">A register existing does not prove that its records are right. <button type="button" className="cv-link" onClick={() => open({ kind: "source", id: "beneficial-ownership-register" })}>About this source</button></p>
        </aside>
      </div>
    </InsightDialog>
  );
}

type PlainKind = "indicators" | "onboarding" | "figures" | "regulators" | "crime" | "conflict" | "research";

function Plain({ m, close, kind }: Shared & { kind: PlainKind }) {
  const { country, countryRiskContext } = m;
  const titles: Record<PlainKind, string> = {
    indicators: `${country.name}: sanctions and institutions`, onboarding: `Taking on a customer linked to ${country.name}`, figures: `All figures for ${country.name}`,
    regulators: `${country.name}: regulators and legal framework`, crime: `Crime exposure: ${country.name}`, conflict: `Conflict: ${country.name}`, research: `Reports and notices: ${country.name}`,
  };
  return (
    <InsightDialog className={`cv-dialog cv-dialog--wide cv-dialog--plain cv-dialog--${kind}`} title={titles[kind]} onClose={close} footer={<Done close={close} />}>
      {kind === "onboarding" && <OnboardingBrief view={m.view} />}
      {kind === "indicators" && <AttrCard m={m} />}
      {kind === "figures" && <AllFigures m={m} open />}
      {kind === "regulators" && <><Frameworks m={m} /><WhoRegulates m={m} /></>}
      {kind === "crime" && <CrimeExposureSection iso2={country.iso2} name={country.name} context={countryRiskContext?.factors.find((item) => item.factor === "fraud-cybercrime")} />}
      {kind === "conflict" && <ConflictSection iso2={country.iso2} name={country.name} />}
      {kind === "research" && countryRiskContext && <CountryRiskContextPanel context={countryRiskContext} open />}
    </InsightDialog>
  );
}

/** The one dialog that is open, if any. */
export default function CountryDialogs({ detail, list, ...shared }: Shared & { detail: Detail; list: Checklist }) {
  switch (detail.kind) {
    case "calculation": return <Calculation {...shared} />;
    case "assessment": return <Assessment key={detail.pillar} {...shared} pillar={detail.pillar} />;
    case "source": return <Source key={detail.id} {...shared} id={detail.id} />;
    case "watch": return <Watch key={detail.tab} {...shared} tab={detail.tab} />;
    case "check": return <CheckDetail key={detail.id} {...shared} activity={detail.activity} check={detail.id} list={list} />;
    case "guidance": return <Guidance {...shared} part={detail.part} />;
    case "rules": return <RulesDialog m={shared.m} close={shared.close} />;
    case "own": return <OwnRatingDialog country={shared.m.country} onClose={shared.close} />;
    case "ownership": return <Ownership {...shared} />;
    default: return <Plain {...shared} kind={detail.kind} />;
  }
}
