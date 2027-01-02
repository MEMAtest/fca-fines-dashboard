import { useState } from "react";
import { ArrowRight, Bookmark, BookOpen, Check as Tick, ChevronRight, ClipboardCopy, Info, Layers, Scale, Settings2, TriangleAlert, Zap } from "lucide-react";
import { RiskDial } from "../../components/risk/RiskDial.js";
import { bandRiskLabel } from "../../components/risk/riskBands.js";
import { formatDate } from "../../data/countryView.js";
import { unscoredStatusLabel } from "../../data/unscoredStatus.js";
import { countryRules, FIRM_HOMES, isFirmHome, rulesSummary } from "../../data/countryRules.js";
import { useFirmHome } from "../../hooks/useFirmHome.js";
import type { OpenDetail } from "./details.js";
import { Art, Choice, Fact, Level, Pick, SubTabs, TabPanel } from "./kit.js";
import type { HubModel } from "./model.js";
import { ACTIVITIES, activityById, checksFor, withDefaults, type ActivityId, type Answers, type Art as ArtName } from "./treatmentPlan.js";
import { checklistText, type Checklist } from "./useChecklist.js";
import type { Go } from "./useProfileTabs.js";

/** The picture above the checks: the payment's path, or the steps of a review. */
function Flow({ activity, answers, country }: { activity: ActivityId; answers: Answers; country: string }) {
  const there = answers.party === "bank" ? `Bank in ${country}` : answers.direction === "incoming" ? `Sender in ${country}` : `Recipient in ${country}`;
  const steps: Array<[ArtName, string]> | null = activity === "payments"
    ? answers.direction === "outgoing" ? [["firm", "Your firm"], ["globe", "Banks in between"], ["lighthouse", there]]
      : answers.direction === "incoming" ? [["lighthouse", there], ["globe", "Banks in between"], ["firm", "Your firm"]]
        : [["globe", "Sender’s bank"], ["firm", "Your firm"], ["lighthouse", there]]
    : activity === "monitoring" ? [["monitoring", "Identify the change"], ["review", "Reassess the risk"], ["checklist", "Record the outcome"]] : null;
  if (!steps) return null;
  return (
    <ol className="cv-flow" aria-label={activity === "payments" ? "The path of the payment" : "How a review runs"}>
      {steps.map(([art, label]) => <li key={label}><Art name={art} /><span>{label}</span></li>)}
    </ol>
  );
}

export function TreatmentView({ m, view, go, open, list }: { m: HubModel; view: string | null; go: Go; open: OpenDetail; list: Checklist }) {
  const { country, decision, publishedScore, publishedBand, sanctionsStatement, statusHeading, publicExplanation, lists } = m;
  const activity = activityById(view);
  const row = decision.businessImpact.find((item) => item.activity === activity.source);
  const work = list.workFor(activity.id);
  const answers = withDefaults(activity, work.answers);
  const checks = checksFor(activity.id, answers, m.position);
  const [home, chooseHome] = useFirmHome();
  const [copied, setCopied] = useState<"" | "yes" | "no">("");
  const done = checks.filter((item) => work.done.includes(item.key)).length;
  const started = work.done.length > 0 || Object.values(work.points).some((ticked) => ticked.length > 0) || Object.values(work.notes).some(Boolean);
  const answer = (id: string, value: string) => list.update(activity.id, (current) => ({ answers: { ...current.answers, [id]: value } }));
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(checklistText({
        country: country.name, activity, sanctions: sanctionsStatement.headline, level: row?.level ?? "Not set", date: formatDate(new Date().toISOString().slice(0, 10)), checks, work,
        treatmentNote: decision.treatmentNote,
        rating: publishedScore === null || !publishedBand ? "No score published" : `${publishedScore.toFixed(1)} out of 10, ${bandRiskLabel(publishedBand).toLowerCase()}`,
      }));
      setCopied("yes");
    } catch {
      setCopied("no");
    }
    window.setTimeout(() => setCopied(""), 3000);
  };

  return (
    <>
      <section className="cv-treat" aria-labelledby="cv-treat">
        <div>
          <h2 id="cv-treat" className="cv-title">What firms should consider</h2>
          <p><span className="cv-chip">{decision.treatmentHeadline}</span> <em>General prompts, not legal advice</em></p>
          {decision.treatmentNote && <p className="cv-note">{decision.treatmentNote}</p>}
        </div>
        <RiskDial score={publishedScore} band={publishedBand} missing={unscoredStatusLabel(country.iso2)} />
        <dl className="cv-facts">
          <Fact icon={Layers} label="FATF and EU lists" tone={lists.length ? "alert" : undefined}>{lists.join(", ") || statusHeading}</Fact>
          <Fact icon={Scale} label="Sanctions" tone={sanctionsStatement.state === "none" && !sanctionsStatement.regional ? undefined : "alert"}>
            {sanctionsStatement.regional || sanctionsStatement.oldClaimsOnly ? sanctionsStatement.short : sanctionsStatement.state === "none" ? "No country sanctions" : sanctionsStatement.state === "incomplete" ? "Check not complete" : sanctionsStatement.armsEmbargoOnly ? "Arms embargo" : `${sanctionsStatement.state.charAt(0).toUpperCase()}${sanctionsStatement.state.slice(1)}`}
          </Fact>
          <Fact icon={BookOpen} label="Evidence">{publicExplanation.statusLabel}</Fact>
        </dl>
      </section>

      <SubTabs id="cv-activity" label="Choose an activity" look="art" value={activity.id}
        items={ACTIVITIES.map((item) => ({ id: item.id, label: item.title, art: item.art }))}
        onChange={(next) => go("treatment", next === "onboarding" ? undefined : next)} />

      <TabPanel id="cv-activity" value={activity.id} className="cv-work">
        <div>
          {row && (
            <p className={row.level === "Restricted" ? "cv-reason cv-reason--stop" : "cv-reason"}>
              {row.level === "Restricted" && <TriangleAlert size={18} aria-hidden="true" />}
              <span><Level level={row.level} /> {row.implication} <span>{row.driver}</span></span>
            </p>
          )}
          <div className="cv-questions">
            {activity.questions.map((question) => question.options.length <= 3 || activity.id === "monitoring"
              ? <Choice key={question.id} label={question.label} options={question.options} value={answers[question.id]} onChange={(value) => answer(question.id, value)} />
              : <Pick key={question.id} label={question.label} options={question.options} value={answers[question.id]} onChange={(value) => answer(question.id, value)} empty={question.optional ? "Any type" : undefined} />)}
          </div>
          <Flow activity={activity.id} answers={answers} country={country.name} />
          <ul className="cv-checks" aria-label={`Checks for ${activity.title.toLowerCase()}`}>
            {checks.map((item) => {
              const ticked = work.points[item.key]?.length ?? 0;
              const complete = work.done.includes(item.key);
              return (
                <li key={item.id} className={complete ? "is-done" : undefined}>
                  <input type="checkbox" checked={complete} aria-label={`${item.title}: done`}
                    onChange={() => list.update(activity.id, (current) => ({ done: complete ? current.done.filter((key) => key !== item.key) : [...current.done, item.key] }))} />
                  <button type="button" onClick={() => open({ kind: "check", activity: activity.id, id: item.id })}>
                    <strong>{item.title}</strong>
                    <small>{ticked ? `${ticked} of ${item.consider.length} points covered` : item.summary}{work.notes[item.key] ? " · note added" : ""}</small>
                    <ChevronRight size={18} aria-hidden="true" />
                  </button>
                </li>
              );
            })}
          </ul>
          {started && <button type="button" className="cv-link cv-clear" onClick={() => list.clear(activity.id)}>Start again for another customer</button>}
        </div>
        <aside aria-labelledby="cv-prompts">
          <h3 id="cv-prompts">When to look further</h3>
          <ul className="cv-prompts">
            {activity.prompts.map((prompt) => <li key={prompt.title}><strong>{prompt.title}</strong><p>{prompt.text}</p></li>)}
          </ul>
          <div className="cv-place">
            <h3>Which rules apply to you?</h3>
            <Pick label="Your firm is in" options={FIRM_HOMES.map(({ id, label }) => [id, label] as const)} value={home ?? ""} onChange={(next) => isFirmHome(next) && chooseHome(next)} empty={home ? undefined : "Choose a place"} />
            <p aria-live="polite">{home ? rulesSummary(home, m.ruleFacts.name, countryRules(home, m.ruleFacts)) : `See what the law there asks because of ${m.ruleFacts.name}.`}</p>
            <button type="button" className="cv-link" onClick={() => open({ kind: "rules" })}>See the rules <ArrowRight size={16} aria-hidden="true" /></button>
          </div>
          <button type="button" className="cv-link" onClick={() => go("evidence")}>Review the country evidence <ArrowRight size={16} aria-hidden="true" /></button>
        </aside>
      </TabPanel>

      <div className="cv-strip cv-strip--actions">
        <button type="button" onClick={() => open({ kind: "guidance", part: "controls" })}><Settings2 size={20} aria-hidden="true" /> Recommended controls</button>
        <button type="button" onClick={() => open({ kind: "guidance", part: "triggers" })}><Zap size={20} aria-hidden="true" /> When to do enhanced checks</button>
        <button type="button" onClick={() => open({ kind: "guidance", part: "why" })}><Info size={20} aria-hidden="true" /> Why this treatment?</button>
        <span className="cv-save">
          <span role="status">
            {copied === "yes" ? "Copied" : copied === "no" ? "Your browser blocked copying" : list.state === "failed" ? "Your browser would not save this"
              : list.state === "saving" ? "Saving…" : list.state === "changed" ? `${done} of ${checks.length} done, not saved`
                : !list.savedAt ? "" : list.savedIn === "account" ? "Saved to your account" : list.signedIn && list.empty ? "Cleared on this device only. Save again to clear your account." : list.signedIn ? "Saved on this device only. Save again to try your account." : "Saved on this device"}
          </span>
          {list.state === "clean" && list.savedAt && list.savedIn === "device" && !list.signedIn && (
            <button type="button" className="cv-link" onClick={() => void list.keepEverywhere()}>Keep it on every device</button>
          )}
          <button type="button" className="cv-button" onClick={copy}><ClipboardCopy size={17} aria-hidden="true" /> Copy</button>
          <button type="button" className="cv-button cv-button--main" onClick={() => void list.save()} disabled={list.state === "saving"}>{list.savedAt && list.state === "clean" ? <Tick size={17} aria-hidden="true" /> : <Bookmark size={17} aria-hidden="true" />} Save checklist</button>
        </span>
      </div>
    </>
  );
}
