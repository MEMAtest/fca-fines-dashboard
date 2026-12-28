import { useState } from "react";
import { Check, ExternalLink, FileSearch, ShoppingBasket, Target } from "lucide-react";
import { Link } from "react-router-dom";
import type { FineRecord } from "../../types.js";
import type { EvidenceCase } from "../../utils/evidenceCase.js";
import { displayFirmName } from "../../utils/firmName.js";
import { formatRecordDate } from "../../utils/recordDate.js";
import { caseStudyFor } from "../../data/articleTemplates.js";
import { CaseSummary } from "../CaseSummary.js";
import { CountryFlag } from "../CountryFlag.js";
import { sourceStatusCopy } from "../EvidenceModalProvider.js";
import { IconTile } from "../premium/Layout.js";
import { RegulatorMark } from "../RegulatorMark.js";
import { WatchFirmButton } from "../WatchFirmButton.js";
import { actionTags, amountConfidence, controlChecks, fallbackHeadline, inSentence, splitSummary, subjectTags } from "./caseFacts.js";
import { RegulatorRecord } from "./RegulatorRecord.js";

interface Props {
  record: FineRecord;
  evidence: EvidenceCase;
  inPack: boolean;
  onTogglePack: () => void;
  onOpenFull: () => void;
}

const LONG = 420;

export function CaseOverview({ record, evidence, inPack, onTogglePack, onOpenFull }: Props) {
  const [expanded, setExpanded] = useState(false);
  const name = displayFirmName(record.firm_individual);
  const { headline, rest } = splitSummary(record.summary ?? "");
  const subjects = subjectTags(record);
  const actions = actionTags(record);
  const checks = controlChecks(record);
  const amount = amountConfidence(record);
  const source = sourceStatusCopy(evidence);
  const link = evidence.directSourceUrl ?? evidence.listingSourceUrl;
  const linkLabel = evidence.sourceStatus === "listing_only"
    ? "Open regulator list"
    : evidence.sourceStatus === "official_unverified" ? "Open regulator page" : "Open official notice";
  const similar = subjects[0];
  const study = caseStudyFor(record);

  return (
    <aside className="case-overview" aria-label="Case overview">
      <header className="case-overview__head">
        <RegulatorMark regulator={record.regulator} label={record.regulator_full_name ?? record.regulator} />
        <div>
          <h2>{name}</h2>
          <p>
            {record.country_code ? <CountryFlag iso2={record.country_code} size="sm" /> : null}
            <span>{record.regulator_full_name || record.regulator}</span>
            <span>{formatRecordDate(record.date_issued)}</span>
          </p>
        </div>
      </header>
      <div className="case-overview__actions">
        <button type="button" className={`px-button px-button--small${inPack ? "" : " px-button--primary"}`} onClick={onTogglePack}>
          {inPack ? <Check size={16} aria-hidden="true" /> : <ShoppingBasket size={16} aria-hidden="true" />}
          {inPack ? "In board pack" : "Add to board pack"}
        </button>
        <button type="button" className="px-button px-button--small" onClick={onOpenFull}><FileSearch size={16} aria-hidden="true" /> Case details</button>
        {link ? <a className="px-button px-button--small" href={link} target="_blank" rel="noopener noreferrer">{linkLabel} <ExternalLink size={15} aria-hidden="true" /></a> : null}
      </div>

      <div className="case-overview__headline">
        <IconTile icon={Target} />
        <p>{headline ?? fallbackHeadline(record)}</p>
      </div>

      {study ? <p className="case-overview__study"><Link className="px-link" to={`/blog/${study}`}>Read our case study: what happened and what to check</Link></p> : null}

      <dl className="case-overview__amount">
        <dt>Amount</dt>
        <dd className={amount.disclosed ? "" : "is-words"}>{amount.value}</dd>
        <dd className="case-overview__sure">{amount.note}</dd>
      </dl>

      {rest ? (
        <section className="case-overview__block">
          <h3>What happened</h3>
          <div className={`case-overview__story${!expanded && rest.length > LONG ? " is-clipped" : ""}`}>
            <CaseSummary regulator={record.regulator} text={rest} />
          </div>
          {rest.length > LONG ? <button type="button" className="px-link" aria-expanded={expanded} onClick={() => setExpanded((value) => !value)}>{expanded ? "Show less" : "Show all"}</button> : null}
        </section>
      ) : null}

      {subjects.length > 0 || actions.length > 0 ? (
        <section className="case-overview__block">
          <h3>{subjects.length ? "What went wrong" : "What the regulator did"}</h3>
          {subjects.length > 0 ? <ul className="case-overview__bullets">{subjects.slice(0, 5).map((tag) => <li key={tag.label}>{tag.label}</li>)}</ul> : null}
          {actions.length > 0 ? <p className="case-overview__did">{subjects.length ? "Action taken: " : ""}{actions.join(", ")}</p> : null}
        </section>
      ) : null}

      {checks.length > 0 ? (
        <section className="case-overview__block case-overview__checks">
          <h3>What to check in your firm</h3>
          <ul className="case-overview__bullets">
            {checks.map((check) => <li key={check.code}><b>{check.label}.</b> {check.description}</li>)}
          </ul>
          <p className="px-note">Picked because the case text names these controls.</p>
        </section>
      ) : null}

      <section className="case-overview__block">
        <h3>Where this comes from</h3>
        <p><b>{source.label}.</b> {evidence.sourceWindowNote || source.detail}</p>
      </section>

      <RegulatorRecord regulator={record.regulator} />

      <div className="case-overview__more">
        {similar ? <Link className="px-link" to={`/search?regulator=${encodeURIComponent(record.regulator)}&theme=${encodeURIComponent(similar.code)}`}>More {inSentence(similar.label)} cases from {record.regulator}</Link> : null}
        <Link className="px-link" to={`/search?q=${encodeURIComponent(name)}`}>Search for this name</Link>
        <WatchFirmButton firmName={name} variant="text" source="search_result" />
      </div>
    </aside>
  );
}
